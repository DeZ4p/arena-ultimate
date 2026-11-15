/** Run every suite and print one summary table. `npm test` */
const { execFileSync } = require('child_process');
const path = require('path');

const SUITES = [
  ['smoke', 'boots the shipped file, core widgets'],
  ['boot-edge', 'late/absent composer, weird pages'],
  ['pro', 'zen, search, draft, quote, governor'],
  ['stress', 'mutation storms, huge chats'],
  ['safety', 'early badge, CSP lanes, rescue, sanitizer'],
  ['docstart', 'document-start crash regression'],
  ['freeze', 'menus & settings must never stall'],
  ['features', 'the ten v1.4 tools + both big bugs'],
  ['budget', 'idle / streaming / hidden-tab cost'],
];

let failed = 0;
const rows = [];

for (const [name, what] of SUITES) {
  const file = path.join(__dirname, name + '.js');
  let out = '';
  let okRun = true;
  try {
    out = execFileSync(process.execPath, [file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    okRun = false;
    out = String(e.stdout || '') + String(e.stderr || '');
  }
  const m = out.match(/RESULT: (\d+) passed, (\d+) failed/);
  const passed = m ? +m[1] : 0;
  const fails = m ? +m[2] : 1;
  if (!m || fails || !okRun) failed++;
  rows.push({ name, what, passed, fails, ok: !!m && !fails });
  if (!m) {
    console.log(`\n── ${name} crashed ──`);
    console.log(out.split('\n').slice(-12).join('\n'));
  }
}

const pad = (s, n) => String(s).padEnd(n);
console.log('\n  SUITE       PASS   FAIL   WHAT');
console.log('  ' + '─'.repeat(72));
let total = 0;
for (const r of rows) {
  total += r.passed;
  console.log(`  ${pad(r.name, 11)} ${pad(r.passed, 6)} ${pad(r.fails, 6)} ${r.what}`);
}
console.log('  ' + '─'.repeat(72));
console.log(`  ${pad('TOTAL', 11)} ${pad(total, 6)} ${pad(rows.reduce((n, r) => n + r.fails, 0), 6)} ${rows.length} suites\n`);

if (failed) { console.error('✗ ' + failed + ' suite(s) failed'); process.exit(1); }
console.log('✓ all suites green');
