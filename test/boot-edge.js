/* Edge-case boot tests: the exact failure the user reported (toolbar never appears). */
const fs = require('fs');
const { JSDOM } = require('jsdom');
const code = fs.readFileSync('release/Arena-Ultimate.user.js', 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log('  ✓', n); } else { fail++; console.log('  ✗ FAIL:', n); } };

(async () => {
  // ── TEST A: page WITHOUT any composer (user's symptom) ──────────────────
  {
    console.log('\nA) page with NO composer at all');
    const dom = new JSDOM('<!doctype html><html><body><div id="app">loading…</div></body></html>',
      { url: 'https://arena.ai/', runScripts: 'outside-only', pretendToBeVisual: true });
    const w = dom.window;
    const errs = [];
    w.addEventListener('error', (e) => errs.push(String(e.error || e.message)));
    w.eval(code);
    await sleep(700);
    ok(!!w.document.querySelector('.au-dock'), 'dock appears even with no composer');
    ok(!!w.ArenaUltimate, 'API available');
    ok(w.document.documentElement.getAttribute('data-au') != null, '<html data-au> marker set');
    ok(errs.length === 0, 'no errors: ' + errs.slice(0, 2).join('|'));
    dom.window.close();
  }

  // ── TEST B: document-start style (body may not exist yet), app hydration later ──
  {
    console.log('\nB) document-start + app rendered later');
    const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>',
      { url: 'https://arena.ai/agent', runScripts: 'outside-only', pretendToBeVisual: true });
    const w = dom.window;
    // body present but empty in jsdom; simulates "app not hydrated yet"
    w.eval(code);
    await sleep(500);
    ok(!!w.document.querySelector('.au-dock'), 'dock exists before app hydration');
    // now the app hydrates: composer + chat appear
    const fake = w.document.createElement('div');
    fake.innerHTML = `<div data-radix-scroll-area-viewport style="overflow:auto"><ol class="flex-col-reverse">
        <div data-code-block="true"><div class="border-b"><button>x</button></div>
        <div class="code-block_container__lbMX4"><pre class="shiki"><code><span class="line">a</span></code></pre></div></div>
        <div class="self-end"><div class="bg-surface-raised"><div class="prose">salam</div></div></div>
      </ol></div>
      <form><textarea></textarea><button type="submit">s</button></form>`;
    w.document.body.appendChild(fake);
    await sleep(900);
    ok(!!w.document.querySelector('.au-rail'), 'code rail attaches after hydration');
    ok(w.document.querySelectorAll('.au-chip').length >= 1, 'copy chip attaches after hydration');
    dom.window.close();
  }

  // ── TEST C: site wipes our root → watchdog rebuilds ────────────────────
  {
    console.log('\nC) site deletes #au-root → self-heal');
    const dom = new JSDOM('<!doctype html><html><body><div id="app"></div><form><textarea></textarea></form></body></html>',
      { url: 'https://arena.ai/', runScripts: 'outside-only', pretendToBeVisual: true });
    const w = dom.window;
    w.eval(code);
    await sleep(600);
    ok(!!w.document.querySelector('.au-dock'), 'dock initial');
    w.document.getElementById('au-root').remove();
    await sleep(2400);
    ok(!!w.document.querySelector('.au-dock'), 'watchdog rebuilds dock after deletion');
    dom.window.close();
  }

  // ── TEST D: manual rescue API ──────────────────────────────────────────
  {
    console.log('\nD) manual rescue');
    const dom = new JSDOM('<!doctype html><html><body><form><textarea></textarea></form></body></html>',
      { url: 'https://arena.ai/', runScripts: 'outside-only', pretendToBeVisual: true });
    const w = dom.window;
    w.eval(code);
    await sleep(400);
    w.document.getElementById('au-root')?.remove();
    const r = w.ArenaUltimate.boot();
    await sleep(400);
    ok(r === 'booted' && !!w.document.querySelector('.au-dock'), 'ArenaUltimate.boot() rescues the UI');
    dom.window.close();
  }

  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
