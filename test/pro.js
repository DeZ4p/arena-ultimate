/* Tests for the 5 new professional tools + drag-to-anywhere. */
const fs = require('fs');
const { JSDOM } = require('jsdom');
const code = fs.readFileSync('release/Arena-Ultimate.user.js', 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
const ok = (c, n, x = '') => { if (c) { pass++; console.log('  ✓', n, x); } else { fail++; console.log('  ✗ FAIL:', n, x); } };

(async () => {
  const html = `<!doctype html><html><body>
    <aside id="sidebar">side</aside>
    <div data-radix-scroll-area-viewport style="overflow-y:auto;height:600px">
      <ol class="flex-col-reverse">
        <div class="bg-surface-primary"><div class="no-scrollbar"><div class="prose">
          <p id="p1">این جمله شامل کلمه‌ی کلیدی «بهینه‌سازی» است و یک بار دیگر بهینه‌سازی تکرار شده.</p>
        </div></div></div>
        <div class="self-end"><div class="bg-surface-raised"><div class="prose"><p>کاربر: بهینه‌سازی کوئری</p></div></div></div>
      </ol>
    </div>
    <form><textarea id="ta" style="width:600px;height:40px"></textarea><button type="submit">s</button></form>
  </body></html>`;
  const dom = new JSDOM(html, { url: 'https://arena.ai/agent', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  const errs = [];
  w.addEventListener('error', (e) => errs.push(String(e.error || e.message)));
  w.eval(code);
  await sleep(1000);
  const API = w.ArenaUltimate;

  // ── A) ZEN ──
  w.eval(`document.querySelector('[data-widget="zen"]').click()`);
  await sleep(150);
  ok(d.documentElement.classList.contains('au-zen'), 'A) Zen mode toggles html.au-zen');
  d.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'z', altKey: true, bubbles: true }));
  await sleep(120);
  ok(!d.documentElement.classList.contains('au-zen'), 'A) Alt+Z toggles Zen off');

  // ── B) SEARCH ──
  d.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'f', ctrlKey: true, bubbles: true }));
  await sleep(200);
  const bar = d.querySelector('.au-search.au-on');
  ok(!!bar, 'B) Ctrl+F opens in-chat search bar');
  const input = bar.querySelector('input');
  input.value = 'بهینه‌سازی';
  input.dispatchEvent(new w.Event('input', { bubbles: true }));
  await sleep(350);
  const marks = d.querySelectorAll('.au-mark').length;
  const count = bar.querySelector('.au-scount').textContent;
  ok(marks >= 2, `B) matches highlighted (${marks} marks, counter=${count})`);
  input.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await sleep(120);
  ok(d.querySelector('.au-mark.au-current') != null, 'B) Enter jumps to current match');
  input.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(200);
  ok(d.querySelectorAll('.au-mark').length === 0, 'B) closing search removes highlights');

  // ── C) DRAFTS ──
  const ta = d.getElementById('ta');
  ta.value = 'متن پیش‌نویس آزمایشی';
  ta.dispatchEvent(new w.Event('input', { bubbles: true }));
  await sleep(600);
  const drafts = API._debug().modules.draft;
  ok(drafts.actions.has(), 'C) draft auto-saved from composer input');
  ta.value = '';                       // simulate an empty composer after reload (no input event → draft kept)
  await sleep(200);
  drafts.actions.restore();
  await sleep(150);
  ok(ta.value.includes('متن پیش‌نویس آزمایشی'), 'C) draft restores into composer');
  drafts.actions.clear();
  ta.value = '';

  // ── D) QUOTE REPLY ──
  const p1 = d.getElementById('p1');
  const range = d.createRange();
  range.selectNodeContents(p1);
  const sel = w.getSelection();
  sel.removeAllRanges(); sel.addRange(range);
  d.dispatchEvent(new w.MouseEvent('mouseup', { bubbles: true }));
  await sleep(350);
  const quoteChip = d.querySelector('.au-quote.au-on');
  ok(!!quoteChip, 'D) quote chip appears for a selection inside chat');
  if (!quoteChip) { console.log('RESULT: aborted'); process.exit(1); }
  quoteChip.click();
  await sleep(200);
  ok(ta.value.includes('> ') && ta.value.includes('بهینه‌سازی'), 'D) quote inserted as markdown blockquote: ' + ta.value.slice(0, 24).replace(/\n/g, '⏎'));

  // ── E) GOVERNOR ──
  const gov = API._debug().modules.governor;
  ok(!!gov && typeof gov.actions.auto === 'function', 'E) governor exposes auto-lite control');
  gov.actions.auto(true, 'test');
  ok(d.body.classList.contains('au-lite'), 'E) lite mode applies body.au-lite');
  gov.actions.auto(false, 'test');

  // ── F) DRAG TO ANYWHERE ──
  const dock = d.querySelector('.au-dock');
  const brand = d.querySelector('.au-brand');
  const fire = (type, x, y) => brand.dispatchEvent(new w.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }));
  fire('pointerdown', 10, 10);
  brand.dispatchEvent(new w.MouseEvent('pointermove', { bubbles: true, clientX: 320, clientY: 220 }));
  await sleep(60);
  ok(dock.classList.contains('au-dragging'), 'F) dock enters dragging state on grip drag');
  brand.dispatchEvent(new w.MouseEvent('pointerup', { bubbles: true, clientX: 320, clientY: 220 }));
  await sleep(200);
  const s2 = API.settings;
  ok(s2.pos != null || s2.edge, 'F) position persisted after drag (' + JSON.stringify(s2.pos || s2.edge) + ')');

  // lock mode blocks accidental drag
  API.set('locked', true);
  fire('pointerdown', 5, 5);
  ok(!dock.classList.contains('au-dragging'), 'F) lock mode prevents accidental drag');
  API.set('locked', false);

  // ── G) no errors ──
  const nosso = errs.filter((e) => !/Not implemented|Could not parse CSS/i.test(e));
  ok(nosso.length === 0, 'no runtime errors: ' + nosso.slice(0, 2).join(' | '));

  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
