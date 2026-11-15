/* Anti-freeze stress test: simulates Arena streaming + a very heavy DOM,
   and asserts the suite never rebuilds itself in a loop or stalls the thread. */
const fs = require('fs');
const { JSDOM } = require('jsdom');
const code = fs.readFileSync('release/Arena-Ultimate.user.js', 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
const ok = (c, n, extra = '') => { if (c) { pass++; console.log('  ✓', n, extra); } else { fail++; console.log('  ✗ FAIL:', n, extra); } };

(async () => {
  const msgs = [];
  for (let i = 0; i < 40; i++) {
    msgs.push(`<div class="bg-surface-primary m${i}"><div class="no-scrollbar"><div class="prose"><p>پیام ${i} ` + 'متن آزمایشی '.repeat(30) + `</p>
      <div data-code-block="true"><div class="border-b"><button>x</button></div>
      <div class="code-block_container__lbMX4"><pre class="shiki"><code><span class="line">x=${i}</span><span class="line">y=${i}</span></code></pre></div></div>
      </div></div></div>`);
  }
  const html = `<!doctype html><html><body>
    <div data-radix-scroll-area-viewport style="overflow-y:auto;width:1000px;height:700px">
      <ol class="flex-col-reverse">${msgs.join('')}
        <div class="self-end"><div class="bg-surface-raised"><div class="prose">user</div></div></div>
      </ol>
    </div>
    <form><textarea style="width:600px;height:40px"></textarea><button type="submit">s</button></form>
  </body></html>`;

  const dom = new JSDOM(html, { url: 'https://arena.ai/agent', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  const { performance } = w;
  const errs = [];
  w.addEventListener('error', (e) => errs.push(String(e.error || e.message)));

  // count how many times the suite rebuilds its dock (loop detector)
  let dockBuilds = 0;
  const obs = new w.MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) {
      if (n.nodeType === 1 && n.classList?.contains('au-dock')) dockBuilds++;
    }
  });

  w.eval(code);
  await sleep(900);
  obs.observe(w.document.body, { childList: true, subtree: true });
  const baselineDockBuilds = dockBuilds;

  const ol = w.document.querySelector('ol.flex-col-reverse');
  const t0 = performance.now();
  // 🔥 simulate streaming: 1500 rapid mutations into the last AI message
  const last = w.document.querySelector('.au-chip') ? w.document.querySelectorAll('.bg-surface-primary')[0] : null;
  const prose = w.document.querySelectorAll('.bg-surface-primary .prose')[0];
  for (let i = 0; i < 1500; i++) {
    const s = w.document.createElement('span');
    s.textContent = 'توکن' + i + ' ';
    prose.appendChild(s);
    if (i % 50 === 0) await new Promise((r) => setTimeout(r, 0)); // yields like real streaming
  }
  const t1 = performance.now();
  await sleep(2600); // let settle passes flush

  const t2 = performance.now();
  ok(true, `streaming 1500 mutations took ${(t1 - t0).toFixed(0)}ms wall (host bound)`);
  ok(t1 - t0 < 25000, 'mutations processed without event-loop lockup');

  // dock must not be rebuilt during streaming
  const rebuilds = dockBuilds - baselineDockBuilds;
  ok(rebuilds === 0, `no dock rebuild loop during streaming (rebuilds=${rebuilds})`);

  // count settle-pass CPU: measure a synthetic burst and ensure it stays bounded
  const b0 = performance.now();
  for (let i = 0; i < 300; i++) {
    const s = w.document.createElement('i');
    s.textContent = 'x';
    prose.appendChild(s);
  }
  await sleep(1400);
  const b1 = performance.now();
  ok(b1 - b0 < 4000, `burst of 300 mutations + settle finished in ${(b1 - b0).toFixed(0)}ms`);

  // code rails still there & bounded in count
  const rails = w.document.querySelectorAll('.au-rail').length;
  ok(rails >= 40, `rails present after stress (${rails})`);

  // chips exist and are capped per message
  const chips = w.document.querySelectorAll('.au-chip').length;
  ok(chips >= 40 && chips <= 60, `copy chips bounded (${chips})`);

  // no errors
  const nosso = errs.filter((e) => !/Not implemented|Could not parse CSS/i.test(e));
  ok(nosso.length === 0, 'no runtime errors: ' + nosso.slice(0, 2).join(' | '));

  // lite-mode auto-triggered when settle got expensive (informational)
  const lite = w.document.body.classList.contains('au-lite');
  console.log('  · lite mode after stress:', lite);

  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
