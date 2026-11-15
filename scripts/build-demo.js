/** Bundle the userscript into a single self-contained demo page. */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const script = fs
  .readFileSync(path.join(root, 'release/Arena-Ultimate.user.js'), 'utf8')
  .replace(/<\/script>/g, '<\\/script>');
const tpl = fs.readFileSync(path.join(root, 'demo/template.html'), 'utf8');
const out = tpl.replace('__SCRIPT__', script);

fs.writeFileSync(path.join(root, 'demo/Arena-Ultimate-Demo.html'), out);
console.log('✔ demo/Arena-Ultimate-Demo.html (' + Math.round(out.length / 1024) + ' KB)');
