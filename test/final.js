/* Final gate: boot the actual shipped file (workspace root copy) */
const fs = require('fs');
const { JSDOM } = require('jsdom');
const code = fs.readFileSync(require('path').join(__dirname, '../release/Arena-Ultimate.user.js'), 'utf8');
const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>',
  { url: 'https://arena.ai/agent', runScripts: 'outside-only', pretendToBeVisual: true });
dom.window.eval(code);
setTimeout(() => {
  const d = dom.window.document;
  const marker = d.documentElement.getAttribute('data-au');
  const ok = !!d.querySelector('.au-dock') && marker === dom.window.ArenaUltimate.version;
  console.log(ok
    ? `FINAL GATE ✓ dock present with zero composer · marker ${marker} OK`
    : `FINAL GATE ✗ dock=${!!d.querySelector('.au-dock')} marker=${marker}`);
  process.exit(ok ? 0 : 1);
}, 900);
