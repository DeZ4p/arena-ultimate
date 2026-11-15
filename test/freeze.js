/* v1.3.0 regression: opening menus & changing settings must NEVER stall.
   Measures wall-clock cost per interaction on a heavy chat page. */
const fs = require('fs');
const { JSDOM } = require('jsdom');
const code = fs.readFileSync('release/Arena-Ultimate.user.js', 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, n, x = '') => { if (c) { pass++; console.log('  ✓', n, x); } else { fail++; console.log('  ✗ FAIL:', n, x); } };

(async () => {
  // heavy page: 60 messages × code blocks (≈ thousands of nodes)
  const msgs = [];
  for (let i = 0; i < 60; i++) {
    msgs.push(`<div class="bg-surface-primary"><div class="no-scrollbar"><div class="prose"><p>پیام ${i} ` + 'متن '.repeat(40) + `</p>
      <div data-code-block="true"><div class="border-b"><button>x</button></div>
      <div class="code-block_container__lbMX4"><pre class="shiki"><code>` +
      Array.from({ length: 12 }, (_, k) => `<span class="line">line ${k} = ${i};</span>`).join('') +
      `</code></pre></div></div></div></div></div>`);
  }
  const dom = new JSDOM(`<!doctype html><html><body>
    <div data-radix-scroll-area-viewport style="overflow-y:auto;height:700px"><ol class="flex-col-reverse">${msgs.join('')}
      <div class="self-end"><div class="bg-surface-raised"><div class="prose">u</div></div></div></ol></div>
    <form><textarea></textarea><button type="submit">s</button></form></body></html>`,
    { url: 'https://arena.ai/agent', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, d = w.document, { performance } = w;
  const errs = [];
  w.addEventListener('error', (e) => errs.push(String(e.error?.stack || e.error || e.message)));

  w.eval(code);
  await sleep(1200);
  const API = w.ArenaUltimate;
  ok(!!d.querySelector('.au-dock'), 'booted on heavy page (' + d.getElementsByTagName('*').length + ' nodes)');

  // ── count style-element rewrites (the v1.2.x freeze cause) ──
  const styleWrites = new Map();
  const mo = new w.MutationObserver((muts) => {
    for (const m of muts) {
      const t = m.target;
      if (m.type === 'characterData' && t.parentElement?.tagName === 'STYLE') {
        const id = t.parentElement.id || '(anon)';
        styleWrites.set(id, (styleWrites.get(id) || 0) + 1);
      }
    }
  });
  mo.observe(d.documentElement, { characterData: true, subtree: true });
  const faceBefore = styleWrites.get('au-face') || 0;

  // warm-up (first menu creation includes one-time style/layout work)
  d.querySelector('[data-widget="scroll"]')?.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
  await sleep(60);
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(60);

  const T = (label, t0) => console.log('   ⏱ ', label, (performance.now() - t0).toFixed(0) + 'ms');
  let _t = performance.now();

  // ── 1) open every widget menu, measure cost ──
  let worst = 0;
  for (const id of ['collapse', 'copy', 'scroll', 'perf', 'font', 'prompt', 'outline', 'tools', 'labs', 'export', 'settings']) {
    const btn = d.querySelector(`[data-widget="${id}"]`);
    if (!btn) continue;
    const t0 = performance.now();
    btn.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
    const dt = performance.now() - t0;      // ← blocking time only
    worst = Math.max(worst, dt);
    console.log('      ·', id, dt.toFixed(0) + 'ms');
    await sleep(30);
    d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(30);
  }
  ok(worst < 400, `11 menus opened, worst interaction ${worst.toFixed(0)}ms`);
  T('menus', _t); _t = performance.now();

  // ── 2) change 12 settings in a burst, measure ──
  const t0 = performance.now();
  const keys = [
    ['autoCollapse', true], ['autoCollapse', false],
    ['copyUser', false], ['copyUser', true],
    ['scrollNearPx', 120], ['scrollNearPx', 90],
    ['fontFaScale', 110], ['fontFaScale', 100],
    ['hud', true], ['mini', false], ['opacity', 0.95], ['snap', true],
  ];
  for (const [k, v] of keys) API.set(k, v);
  const burst = performance.now() - t0;    // sync cost of 12 writes
  ok(burst < 800, `12 setting changes finished in ${burst.toFixed(0)}ms`);
  T('settings burst', _t); _t = performance.now();
  ok(!!d.querySelector('.au-dock'), 'UI alive after settings burst');

  // ── 3) the @font-face must NOT be rewritten for unrelated changes ──
  const faceAfter = styleWrites.get('au-face') || 0;
  const faceWrites = faceAfter - faceBefore;
  ok(faceWrites <= 2, `@font-face rewrites during burst = ${faceWrites} (1.2.x would be ~15+)`);

  // ── 4) opening settings sheet repeatedly must not restyle the page ──
  for (let i = 0; i < 5; i++) {
    API.openSettings('appearance');
    await sleep(120);
    d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(80);
  }
  const faceFinal = styleWrites.get('au-face') || 0;
  ok(faceFinal - faceAfter <= 1, 'opening/closing settings never re-writes fonts');

  // ── 5) scroll bubble must not appear spuriously ──
  const vp = d.querySelector('[data-radix-scroll-area-viewport]');
  for (let i = 0; i < 5; i++) { vp.scrollTop = vp.scrollHeight; vp.dispatchEvent(new w.Event('scroll', { bubbles: true })); await sleep(40); }
  const bubble = d.querySelector('.au-pausebub');
  ok(!bubble || !bubble.isConnected || bubble.classList.contains('au-hidden'), 'no false "scroll paused" bubble on downward scrolling');

  // ── 6) settle storm protection ──
  const prose = d.querySelector('.prose');
  const s0 = performance.now();
  for (let i = 0; i < 400; i++) { const sp = d.createElement('span'); sp.textContent = i; prose.appendChild(sp); }
  await sleep(1500);
  ok(performance.now() - s0 < 6000, 'mutation storm absorbed in ' + (performance.now() - s0).toFixed(0) + 'ms');

  // ── 7) SETTINGS SHEET: must be fully torn out of the render tree on close ──
  // (the v1.3.0 bug: a mounted backdrop-filter kept re-blurring the whole page)
  API.openSettings('appearance');
  await sleep(400);
  const sheet = d.querySelector('.au-sheet');
  ok(!!sheet && !sheet.hidden, 'settings sheet opens');
  const sheetBg = d.querySelector('.au-sheet-bg');
  const blurStyle = w.getComputedStyle(sheet).backdropFilter || w.getComputedStyle(sheet).webkitBackdropFilter;
  ok(!blurStyle || blurStyle === 'none', 'sheet has no backdrop-filter (got: ' + (blurStyle || 'none') + ')');

  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  sheet.querySelector('.au-sheet-close')?.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  await sleep(420);
  ok(sheet.hidden === true, 'closed sheet is hidden from rendering');
  ok(!!sheetBg?.hidden, 'closed backdrop is hidden from rendering');

  // any AU element with a live backdrop-filter covering the viewport while closed?
  const leaky = [...d.querySelectorAll('#au-root *, .au-toasts')].filter((el) => {
    const st = w.getComputedStyle(el);
    const bf = st.backdropFilter || st.webkitBackdropFilter;
    if (!bf || bf === 'none') return false;
    if (st.display === 'none' || st.visibility === 'hidden') return false;
    const r = el.getBoundingClientRect();
    return r.width * r.height > 0.25 * (w.innerWidth * w.innerHeight);
  });
  ok(leaky.length === 0, 'no viewport-sized blur layer left alive: ' + leaky.map((e) => e.className).join(','));

  // ── 8) 8 open/close cycles must stay cheap and leave no residue ──
  let cyc = 0;
  for (let i = 0; i < 8; i++) {
    const c0 = performance.now();
    API.openSettings(['appearance', 'code', 'scroll', 'font'][i % 4]);
    d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    if (API._debug?.sheetClose) API._debug.sheetClose();
    cyc += performance.now() - c0;          // sync cost per cycle
    await sleep(70);
  }
  ok(cyc < 3000, `8 settings open/close cycles = ${cyc.toFixed(0)}ms`);
  T('sheet cycles', _t);
  ok(d.querySelectorAll('.au-sheet').length === 1, 'no duplicate sheets leaked');
  ok(!!d.querySelector('.au-dock'), 'toolbar alive after cycles');

  const nosso = errs.filter((e) => !/Not implemented|Could not parse CSS/i.test(e));
  ok(nosso.length === 0, 'no runtime errors: ' + nosso.slice(0, 2).join(' | '));

  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
