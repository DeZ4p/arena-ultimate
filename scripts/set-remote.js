/**
 * Point the userscript at YOUR GitHub repo.
 *
 *   node scripts/set-remote.js --owner=myusername [--repo=arena-ultimate]
 *
 * Why: @updateURL / @downloadURL / @homepageURL must contain a real GitHub
 * path, otherwise Tampermonkey cannot auto-update the script for your users.
 * Run this once after you create the repository, then rebuild + commit.
 */
const fs = require('fs');
const path = require('path');

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, '').split('=');
    return [k, v.join('=')];
  })
);

const owner = (args.owner || '').trim();
const repo = (args.repo || 'arena-ultimate').trim();

if (!owner) {
  console.error('✗ missing --owner=YOUR_GITHUB_USERNAME');
  console.error('  usage: node scripts/set-remote.js --owner=myusername --repo=arena-ultimate');
  process.exit(1);
}
if (!/^[A-Za-z0-9-]+$/.test(owner) || !/^[A-Za-z0-9._-]+$/.test(repo)) {
  console.error('✗ invalid owner/repo (letters, numbers, dashes only)');
  process.exit(1);
}

const root = path.join(__dirname, '..');
const files = ['src/01-header.js', 'README.md', 'README.fa.md', 'package.json'];
let touched = 0;

for (const rel of files) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) continue;
  const before = fs.readFileSync(file, 'utf8');
  const after = before
    .replace(/__OWNER__/g, owner)
    .replace(/__REPO__/g, repo);
  if (after !== before) {
    fs.writeFileSync(file, after);
    touched++;
    console.log('  ✔ ' + rel);
  }
}

console.log(`\n✓ owner="${owner}" repo="${repo}" → ${touched} file(s) updated`);
console.log('  next:  npm run build && git add -A && git commit -m "chore: set repo urls" ');
