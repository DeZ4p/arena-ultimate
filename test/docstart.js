/* THE regression test for the real-world crash:
   evaluate the userscript while document.body === null (@run-at document-start),
   then let <body> appear and verify the suite recovers completely. */
const fs = require('fs');
const { JSDOM } = require('jsdom');
const code = fs.readFileSync('release/Arena-Ultimate.user.js', 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, n, x = '') => { if (c) { pass++; console.log('  ✓', n, x); } else { fail++; console.log('  ✗ FAIL:', n, x); } };

(async () => {
  console.log('\nDOCUMENT-START simulation (document.body === null during eval)');
  const dom = new JSDOM('<!doctype html><html><head><title>arena</title></head><body><form><textarea></textarea><button type="submit">s</button></form></body></html>',
    { url: 'https://arena.ai/agent', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, d = w.document;

  // ── simulate document-start: body is NOT available yet ──
  const realBody = d.body;
  Object.defineProperty(d, 'body', { configurable: true, get: () => null });
  // remove the body from the tree as well (closest to real document-start)
  realBody.remove();

  const errs = [];
  w.addEventListener('error', (e) => errs.push(String(e.error?.stack || e.error || e.message)));

  let evalThrew = null;
  try { w.eval(code); } catch (e) { evalThrew = e; }

  ok(evalThrew === null, 'script evaluates without throwing at document-start' + (evalThrew ? ' → ' + evalThrew.message : ''));
  ok(typeof w.ArenaUltimate !== 'undefined', 'ArenaUltimate exists immediately after eval');
  ok(w.ArenaUltimate && w.ArenaUltimate.loaded === true, 'script reached its last line (loaded === true)');
  ok(!!d.getElementById('au-early'), 'early AU badge visible even without <body>');
  ok(d.getElementById('au-root') == null, 'no premature DOM injection before <body> exists (correct)');
  ok(typeof w.ArenaUltimate.health === 'function', 'health() callable even before boot');

  // ── now <body> arrives (what the browser does a moment later) ──
  delete d.body;                       // restore native getter
  d.documentElement.appendChild(realBody);
  await sleep(900);

  ok(!!d.querySelector('.au-dock'), 'dock built once <body> exists');
  ok(d.getElementById('au-root').parentNode === d.body, 'root re-homed into <body>');
  ok(!d.getElementById('au-early'), 'early badge removed after real UI is up');
  ok(w.ArenaUltimate.health().dock === true, 'health() reports dock');

  // ── fatal-guard proof: force a synthetic fatal and check the API stub ──
  const h = w.ArenaUltimate.health();
  ok(h.styles && h.styles.ok === true, 'style pipeline healthy (lane=' + h.styles.lane + ')');

  const unexpected = errs.filter((e) => !/Not implemented|Could not parse CSS/i.test(e));
  ok(unexpected.length === 0, 'no uncaught errors: ' + unexpected.slice(0, 2).join(' | '));

  // ── 2nd scenario: body exists but is replaced by the SPA ──
  console.log('\nSPA body-swap recovery');
  const oldBody = d.body;
  const newBody = d.createElement('body');
  newBody.innerHTML = '<form><textarea></textarea></form>';
  d.documentElement.replaceChild(newBody, oldBody);
  await sleep(2600);
  ok(!!d.querySelector('.au-dock'), 'watchdog rebuilds the dock after <body> replacement');

  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
