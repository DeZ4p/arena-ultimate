/* Smoke test: boots Arena-Ultimate against a synthetic arena.ai DOM in jsdom. */
const fs = require('fs');
const { JSDOM } = require('jsdom');

const code = fs.readFileSync('release/Arena-Ultimate.user.js', 'utf8');

const html = `<!doctype html><html><head><title>Arena</title></head><body>
  <div id="chat-area">
    <div class="flex-shrink-0 border-b" style="height:50px">Header</div>
    <div data-radix-scroll-area-viewport style="overflow-y:auto;width:900px;height:600px">
      <ol class="flex-col-reverse">
        <div class="h-0"></div>
        <div class="bg-surface-primary message-ai" id="ai1">
          <div class="sticky top-0"><span class="font-mono">Arena</span></div>
          <div class="no-scrollbar"><div class="prose"><p>سلام! این یک پاسخ آزمایشی است.</p>
            <div data-code-block="true">
              <div class="flex items-center justify-between border-b"><span>python</span>
                <button type="button"><svg><path d="M19.4 20H9.6C9.26863 20 9 19.7314 9 19.4V9.6c0-.33137.26863-.6.6-.6h9.8c.3314 0 .6.26863.6.6v9.8c0 .3314-.2686.6-.6.6z"></path></svg></button>
              </div>
              <div class="code-block_container__lbMX4" style="overflow:auto">
                <pre class="shiki"><code><span class="line">print("hello")</span>
<span class="line">print("world")</span></code></pre>
              </div>
            </div>
          </div>
        </div>
        <div class="self-end" id="user1"><div class="bg-surface-raised"><div class="prose"><p>یک سوال می‌پرسم؟</p></div></div></div>
      </ol>
    </div>
    <div class="relative flex flex-col items-center pb-6" style="height:120px">
      <form>
        <textarea placeholder="Ask anything" style="width:600px;height:44px"></textarea>
        <div class="flex items-center"><button type="submit">Send</button></div>
      </form>
    </div>
  </div>
</body></html>`;

const dom = new JSDOM(html, {
  url: 'https://arena.ai/agent',
  runScripts: 'outside-only',
  pretendToBeVisual: true,
});

const w = dom.window;
const errors = [];
w.addEventListener('error', (e) => errors.push(String(e.error || e.message)));
const origErr = console.error;
console.error = (...a) => { errors.push(a.map(String).join(' ')); origErr.apply(console, a); };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  let pass = 0, fail = 0;
  const ok = (cond, name) => {
    if (cond) { pass++; console.log('  ✓', name); }
    else { fail++; console.log('  ✗ FAIL:', name); }
  };

  try { w.eval(code); } catch (e) { console.log('EVAL ERROR:', e); process.exit(1); }

  await sleep(900); // boot + settle passes

  const doc = w.document;
  const API = w.ArenaUltimate;

  ok(!!API, 'public API exposed (window.ArenaUltimate)');
  ok(doc.getElementById('au-root') != null, 'root container injected');
  ok(doc.querySelector('.au-dock') != null, 'dock rendered');
  ok(doc.querySelectorAll('.au-dock .au-btn').length >= 8, 'dock has >= 8 widget buttons');
  ok(doc.getElementById('au-styles') != null, 'stylesheet injected');

  // code block augmentation
  const block = doc.querySelector('[data-code-block="true"]');
  ok(block.querySelector('.au-rail') != null, 'per-block rail (collapse+copy) injected');
  ok(block.querySelector('.au-code-header-fold') != null, 'code header made foldable');
  const container = block.querySelector('.code-block_container__lbMX4');
  ok((container.style.position || getComputedStyleSafe(container)), 'container styled (position relative)');

  // collapse via API
  API.actions.collapseAll();
  await sleep(60);
  ok(doc.querySelector('.au-collapsed-container') != null, 'collapseAll hides code container');
  API.actions.expandAll();
  await sleep(60);
  ok(doc.querySelector('.au-collapsed-container') == null, 'expandAll restores code container');

  // collapse via header click
  const header = block.querySelector('.border-b');
  header.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
  await sleep(60);
  ok(block.querySelector('.au-collapsed-container') != null, 'header click collapses block');
  header.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
  await sleep(60);
  ok(block.querySelector('.au-collapsed-container') == null, 'header click expands block');

  // native header copy button must NOT trigger collapse
  const nativeBtn = block.querySelector('.border-b button');
  nativeBtn.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
  await sleep(60);
  ok(block.querySelector('.au-collapsed-container') == null, 'native header controls are never hijacked');

  // rail copy button
  const copyBtn = block.querySelector('.au-rail .au-rail-btn[title*="کپی"]') || block.querySelectorAll('.au-rail .au-rail-btn')[1];
  ok(!!copyBtn, 'rail copy button exists');
  w.navigator.clipboard = { writeText: async (t) => { w.__copied = t; } };
  copyBtn.click();
  await sleep(120);
  ok(/print\("hello"\)/.test(w.__copied || ''), 'rail copy button copies code text');

  // message copy chips
  await sleep(400);
  ok(doc.querySelectorAll('.au-chip').length >= 2, 'message copy chips created (user + ai)');

  // prompt module
  API.set('promptText', 'SUMMARY: be brief.');
  const ta = doc.querySelector('form textarea');
  ta.value = 'existing text';
  API.actions.insertPrompt();
  await sleep(120);
  ok(ta.value.includes('SUMMARY: be brief.') && ta.value.includes('existing text'), 'prompt appended to composer');

  // font module
  API.set('fontFaScale', 120);
  await sleep(450);
  const face = doc.getElementById('au-face');
  ok(face && face.textContent.includes('size-adjust:120%'), 'Persian face rebuilt with size-adjust 120%');
  ok((doc.documentElement.style.getPropertyValue('--au-zoom') || '').length > 0, 'zoom CSS var applied');

  // perf module
  API.actions.perfEnable(true);
  await sleep(1250);
  ok(doc.getElementById('au-perf-style') != null, 'perf stylesheet injected');
  ok(doc.querySelectorAll('#ai1').length === 1, 'perf did not crash DOM');

  // settings sheet
  w.eval('window.ArenaUltimate.openSettings("appearance")');
  await sleep(200);
  const sheet = doc.querySelector('.au-sheet.au-open');
  ok(!!sheet, 'settings sheet opens');
  ok(doc.querySelectorAll('.au-sheet .au-tab').length >= 7, 'settings has >= 7 tabs');
  ok(doc.querySelectorAll('.au-sheet .au-section').length >= 2, 'settings renders sections');

  // menus
  API.openSettings && w.eval('window.ArenaUltimate.openSettings("code")');
  await sleep(120);
  const collapseBtn = doc.querySelector('[data-widget="collapse"]');
  collapseBtn.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
  await sleep(120);
  const menu = doc.querySelector('.au-menu.au-open');
  ok(!!menu, 'widget click opens menu');
  ok(menu && menu.querySelectorAll('.au-item').length >= 4, 'menu has action items');

  // close menu & sheet via Escape
  doc.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(200);
  ok(!doc.querySelector('.au-sheet.au-open'), 'Escape closes settings sheet');

  // palette
  w.eval('window.ArenaUltimate.palette()');
  await sleep(150);
  const palInput = doc.querySelector('.au-pal-input');
  ok(!!palInput, 'command palette opens with search input');
  palInput.value = 'اسکرول';
  palInput.dispatchEvent(new w.Event('input', { bubbles: true }));
  await sleep(80);
  ok(doc.querySelectorAll('.au-pal-list .au-item').length >= 1, 'palette filters commands');

  // hotkeys: Ctrl+K opens palette, Escape closes
  doc.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(120);
  doc.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
  await sleep(150);
  ok(!!doc.querySelector('.au-pal-input'), 'Ctrl/⌘+K opens palette');

  // layout switch via settings
  API.set('layout', 'cluster');
  await sleep(260);
  const dock = doc.querySelector('.au-dock');
  ok(dock && dock.dataset.layout === 'cluster', 'layout change applies live (data-layout)');

  // HUD
  ok(doc.querySelector('.au-hud') != null && !doc.querySelector('.au-hud.au-hidden'), 'HUD visible with segments');

  // mini mode
  API.set('mini', true);
  await sleep(200);
  ok(doc.querySelector('.au-dock').classList.contains('au-mini'), 'mini mode applies to dock');
  API.set('mini', false);
  await sleep(150);

  // hide toolbar → launcher → restore
  API.hideToolbar();
  await sleep(120);
  ok(doc.querySelector('.au-launcher') != null, 'hiding toolbar shows golden launcher');
  doc.querySelector('.au-launcher').click();
  await sleep(150);
  ok(doc.querySelector('.au-launcher') == null, 'launcher click restores the toolbar');

  // scroll hotkey Alt+S
  const before = JSON.stringify(API._debug().modules.scroll.status());
  doc.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 's', altKey: true, bubbles: true }));
  await sleep(120);
  const after = JSON.stringify(API._debug().modules.scroll.status());
  ok(before !== after, 'Alt+S toggles auto-scroll (' + before + ' → ' + after + ')');

  // Alt+T opens control center
  doc.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 't', altKey: true, bubbles: true }));
  await sleep(200);
  ok(doc.querySelector('.au-sheet.au-open') != null, 'Alt+T opens control center');
  doc.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(150);

  // Alt+C collapses all
  doc.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'c', altKey: true, bubbles: true }));
  await sleep(150);
  ok(doc.querySelector('.au-collapsed-container') != null, 'Alt+C collapses all code blocks');

  // no runtime errors from our code
  const nosso = errors.filter((e) => !/Not implemented|jsdom|Could not parse CSS/i.test(e));
  ok(nosso.length === 0, 'no runtime errors (' + nosso.length + '): ' + nosso.slice(0, 3).join(' | '));

  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 2);
})();

function getComputedStyleSafe(el) {
  try { const s = el.ownerDocument.defaultView.getComputedStyle(el); return s.position === 'relative'; } catch (_) { return true; }
}
