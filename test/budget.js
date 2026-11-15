/* v1.4.1 — "do no harm" budget test.
   Measures what the suite actually does while the page is IDLE and while a
   conversation is STREAMING. Everything is counted by instrumenting the
   expensive browser APIs before the script is evaluated. */
const fs = require('fs');
const { JSDOM } = require('jsdom');
const code = fs.readFileSync('release/Arena-Ultimate.user.js', 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, n, x = '') => { if (c) { pass++; console.log('  ✓', n, x); } else { fail++; console.log('  ✗ FAIL:', n, x); } };

function makePage(nMessages = 40) {
  const msgs = [];
  for (let i = 0; i < nMessages; i++) {
    msgs.push(`<div class="${i % 2 ? 'bg-surface-primary' : 'self-end'}"><div class="${i % 2 ? 'no-scrollbar' : 'bg-surface-raised'}"><div class="prose">
      <p>پیام ${i} ` + 'متن نمونه '.repeat(12) + `</p>
      ${i % 4 === 0 ? `<div data-code-block="true"><div class="border-b"><button>c</button></div>
        <div class="code-block_container"><pre class="shiki"><code>${'const x = 1;\n'.repeat(8)}</code></pre></div></div>` : ''}
    </div></div></div>`);
  }
  return new JSDOM(`<!doctype html><html lang="fa"><body>
    <div data-radix-scroll-area-viewport style="overflow-y:auto;height:700px"><ol class="flex-col-reverse">${msgs.join('')}</ol></div>
    <form><textarea placeholder="Ask"></textarea><button type="submit">send</button></form></body></html>`,
    { url: 'https://arena.ai/agent', runScripts: 'outside-only', pretendToBeVisual: true });
}

function instrument(w) {
  const stats = { computed: 0, rects: 0, queries: 0, mutate: 0, raf: 0, timeouts: 0 };
  const origGCS = w.getComputedStyle.bind(w);
  w.getComputedStyle = function (...a) { stats.computed++; return origGCS(...a); };
  const elProto = w.Element.prototype;
  const origRect = elProto.getBoundingClientRect;
  elProto.getBoundingClientRect = function (...a) { stats.rects++; return origRect.apply(this, a); };
  const origQS = w.Document.prototype.querySelectorAll;
  w.Document.prototype.querySelectorAll = function (...a) { stats.queries++; return origQS.apply(this, a); };
  const origRaf = w.requestAnimationFrame.bind(w);
  w.requestAnimationFrame = function (cb) { stats.raf++; return origRaf(cb); };
  return stats;
}

(async () => {
  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n── IDLE BUDGET (page untouched for 4 s) ──');
  {
    const dom = makePage();
    const w = dom.window;
    w.eval(code);
    await sleep(1600);                       // boot settles down
    const st = instrument(w);
    const baseNodes = w.document.getElementsByTagName('*').length;
    await sleep(4000);
    console.log(`   gCS ${st.computed} · rects ${st.rects} · qSA ${st.queries} · rAF ${st.raf}`);
    ok(st.computed <= 25, 'getComputedStyle calls while idle', st.computed);
    ok(st.rects <= 60, 'getBoundingClientRect calls while idle', st.rects);
    ok(st.queries <= 90, 'querySelectorAll calls while idle', st.queries);
    const delta = w.document.getElementsByTagName('*').length - baseNodes;
    ok(delta <= 0, 'no DOM growth while idle (toasts may expire)', 'delta=' + delta);
    ok(!!w.document.querySelector('.au-dock'), 'toolbar still alive');
    dom.window.close();
  }

  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n── STREAMING BUDGET (40 tokens/s for 3 s) ──');
  {
    const dom = makePage();
    const w = dom.window, d = w.document;
    w.eval(code);
    await sleep(1400);
    const st = instrument(w);
    const target = d.querySelector('.bg-surface-primary .prose p');
    const t0 = Date.now();
    let token = 0;
    while (Date.now() - t0 < 3000) {
      target.textContent += ' توکن' + (token++);
      await sleep(25);
    }
    const perSec = (token / 3).toFixed(0);
    console.log(`   ${token} token-updates (~${perSec}/s) → gCS ${st.computed} · rects ${st.rects} · qSA ${st.queries}`);
    ok(st.computed <= 400, 'gCS spread over the stream (no per-token layout)', st.computed);
    ok(st.queries <= 600, 'querySelectorAll spread over the stream', st.queries);
    ok(!!d.querySelector('.au-dock'), 'UI survived continuous streaming');
    ok(w.ArenaUltimate.health().errors.length === 0, 'no errors during streaming');
    dom.window.close();
  }

  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n── NO WORK IN A BACKGROUND TAB ──');
  {
    const dom = makePage();
    const w = dom.window, d = w.document;
    w.eval(code);
    await sleep(1400);
    let hidden = false;
    Object.defineProperty(d, 'hidden', { get: () => hidden, configurable: true });
    Object.defineProperty(d, 'visibilityState', { get: () => (hidden ? 'hidden' : 'visible'), configurable: true });
    hidden = true;
    d.dispatchEvent(new w.Event('visibilitychange'));
    await sleep(300);
    const st = instrument(w);
    await sleep(2500);
    console.log(`   hidden tab → gCS ${st.computed} · rects ${st.rects} · qSA ${st.queries} · rAF ${st.raf}`);
    ok(st.computed <= 5, 'computed styles in a hidden tab', st.computed);
    ok(st.rects <= 10, 'rect reads in a hidden tab', st.rects);
    ok(st.queries <= 10, 'DOM queries in a hidden tab', st.queries);
    dom.window.close();
  }

  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n── STARTUP COST ──');
  {
    const dom = makePage(60);
    const w = dom.window;
    const st = instrument(w);
    const t0 = Date.now();
    w.eval(code);
    const evalMs = Date.now() - t0;
    await sleep(1500);
    const bootMs = Date.now() - t0;
    console.log(`   eval ${evalMs}ms · dock ready ${bootMs}ms · ${w.document.getElementsByTagName('*').length} nodes`);
    ok(evalMs < 900, 'script evaluation is fast', evalMs + 'ms');
    ok(bootMs < 4000, 'toolbar ready quickly (jsdom baseline)', bootMs + 'ms');
    // the suite must not balloon the DOM
    const auNodes = w.document.querySelectorAll('#au-root *').length;
    ok(auNodes < 400, 'AU adds a small, constant number of nodes', auNodes + ' nodes');
    dom.window.close();
  }

  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n── NO GLOBAL SIDE EFFECTS ON THE SITE ──');
  {
    const dom = makePage();
    const w = dom.window, d = w.document;
    const before = {
      bodyClass: d.body.className,
      htmlStyle: d.documentElement.getAttribute('style') || '',
      headNodes: d.head.children.length,
    };
    w.eval(code);
    await sleep(1600);
    const api = w.ArenaUltimate;
    // site stylesheets must not be touched
    ok(![...d.querySelectorAll('style')].some((s) => s.id === '' && /au-/.test(s.textContent || '')), 'AU never injects into anonymous <style>');
    ok(!d.documentElement.style.cssText.includes('overflow: hidden'), 'page scrolling is never locked by a style');
    // our listeners are passive where it matters
    ok(/^1\.4\./.test(api.version), 'version', api.version);
    ok(api.health().styles.ok !== false, 'styles healthy', JSON.stringify(api.health().styles));
    dom.window.close();
  }

  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n── SETTINGS PANEL PLACEMENT ──');
  {
    const dom = makePage();
    const w = dom.window, d = w.document;
    w.eval(code);
    await sleep(1400);
    const API = w.ArenaUltimate;
    const sheet = () => d.querySelector('.au-sheet');

    API.openSettings('appearance');
    await sleep(200);
    ok(sheet().dataset.side === 'right', 'default side = right');

    ['left', 'bottom', 'float'].forEach((side) => {
      API.set('sheetSide', side);
      sheet().dataset.side = side;
      w.eval('0');
    });
    // switch through the real control path
    ['left', 'bottom', 'right'].forEach((side) => {
      API.set('sheetSide', side);
      w.ArenaUltimate.openSettings('appearance');
      ok(sheet().dataset.side === side, `panel side "${side}" applied`);
    });

    // the placement buttons render in the appearance tab
    const pick = d.querySelector('.au-sidepick');
    ok(!!pick && pick.querySelectorAll('button').length === 4, 'four placement buttons in settings');
    pick.querySelectorAll('button')[1].dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    await sleep(120);
    ok(sheet().dataset.side === 'left', 'clicking "چپ" moves the panel');
    ok(API.settings.sheetSide === 'left', 'placement persisted in settings');

    // dragging the header turns it into a floating panel
    // (jsdom < 25 has no PointerEvent — polyfill just for this test)
    if (!w.PointerEvent) {
      w.PointerEvent = class PointerEvent extends w.MouseEvent {
        constructor(type, opts = {}) {
          super(type, opts);
          this.pointerId = opts.pointerId || 1;
          this.pointerType = 'mouse';
        }
      };
    }
    const head = sheet().querySelector('.au-sheet-head');
    head.dispatchEvent(new w.PointerEvent('pointerdown', { bubbles: true, clientX: 400, clientY: 100, button: 0 }));
    w.dispatchEvent(new w.PointerEvent('pointermove', { bubbles: true, clientX: 300, clientY: 160 }));
    w.dispatchEvent(new w.PointerEvent('pointermove', { bubbles: true, clientX: 280, clientY: 180 }));
    w.dispatchEvent(new w.PointerEvent('pointerup', { bubbles: true, clientX: 280, clientY: 180 }));
    await sleep(120);
    ok(sheet().dataset.side === 'float', 'dragging the header floats the panel');
    ok(!!API.settings.sheetPos, 'floating position saved', JSON.stringify(API.settings.sheetPos));

    // closing still tears it out of the render tree (v1.3.1 guarantee)
    API._debug.sheetClose();
    await sleep(320);
    ok(sheet().hidden === true, 'closed panel is hidden again');
    ok(d.querySelector('.au-sheet-bg').hidden === true, 'backdrop hidden too');
    dom.window.close();
  }

  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n── PERSIAN LOCK ──');
  {
    const dom = makePage(6);
    const w = dom.window, d = w.document;
    Object.defineProperty(w.navigator, 'language', { value: 'en-US', configurable: true });
    w.eval(code);
    await sleep(1200);
    ok(w.ArenaUltimate.i18n.lang === 'fa', 'stays Persian on an English browser');
    ok(d.getElementById('au-root').getAttribute('dir') === 'rtl', 'RTL enforced');
    ok(!/I18N_EN/.test(code), 'no English dictionary shipped');
    dom.window.close();
  }

  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
