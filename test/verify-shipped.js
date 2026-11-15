/* Final acceptance: simulate the EXACT failure the user reported
   (document-start, body=null) using the FILE THEY WILL INSTALL. */
const fs = require('fs');
const { JSDOM } = require('jsdom');
const code = fs.readFileSync(require('path').join(__dirname, '../release/Arena-Ultimate.user.js'), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const dom = new JSDOM('<!doctype html><html><head></head><body><form><textarea></textarea><button type="submit">s</button></form></body></html>',
    { url: 'https://arena.ai/agent', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  const body = d.body;
  Object.defineProperty(d, 'body', { configurable: true, get: () => null });
  body.remove();
  let threw = null;
  try { w.eval(code); } catch (e) { threw = e; }
  const apiAfterEval = typeof w.ArenaUltimate !== 'undefined' && w.ArenaUltimate.loaded === true;
  delete d.body;
  d.documentElement.appendChild(body);
  await sleep(900);
  const dock = !!d.querySelector('.au-dock');
  const h = w.ArenaUltimate.health();
  console.log('─'.repeat(62));
  console.log('evals without crash     :', threw === null);
  console.log('API reaches last line   :', apiAfterEval);
  console.log('dock after <body> mount :', dock);
  console.log('health()                :', JSON.stringify({ dock: h.dock, modules: h.modules, styles: h.styles.lane, errors: h.errors.length }));
  console.log('─'.repeat(62));
  process.exit(threw === null && apiAfterEval && dock ? 0 : 1);
})();
