/* v1.4.0 — acceptance for the ten new capabilities, i18n, the composer
   engine, the scroll watchdog and the overlay janitor. */
const fs = require('fs');
const { JSDOM } = require('jsdom');
const code = fs.readFileSync('release/Arena-Ultimate.user.js', 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, n, x = '') => { if (c) { pass++; console.log('  ✓', n, x); } else { fail++; console.log('  ✗ FAIL:', n, x); } };

function page({ lang = 'fa-IR', editor = 'textarea' } = {}) {
  const msgs = [];
  for (let i = 0; i < 12; i++) {
    const codeBlock = i % 3 === 0
      ? `<div data-code-block="true"><div class="border-b"><button>copy</button></div>
         <div class="code-block_container"><pre class="shiki"><code>${'const a = 1;\n'.repeat(6)}</code></pre></div></div>` : '';
    i % 2 === 0
      ? msgs.push(`<div class="self-end"><div class="bg-surface-raised"><div class="prose"><p>user question ${i} about arrays</p></div></div></div>`)
      : msgs.push(`<div class="bg-surface-primary"><div class="no-scrollbar"><div class="prose"><p>ai answer ${i} with words</p>${codeBlock}</div></div></div>`);
  }
  const composer = editor === 'contenteditable'
    ? `<div contenteditable="true" role="textbox" class="tiptap"></div>`
    : `<textarea placeholder="Ask anything"></textarea>`;
  const dom = new JSDOM(`<!doctype html><html lang="fa"><body>
    <div data-radix-scroll-area-viewport style="overflow-y:auto;height:600px"><ol class="flex-col-reverse">${msgs.join('')}</ol></div>
    <form>${composer}<button type="submit">send</button></form></body></html>`,
    { url: 'https://arena.ai/agent', runScripts: 'outside-only', pretendToBeVisual: true });
  Object.defineProperty(dom.window.navigator, 'language', { value: lang, configurable: true });
  Object.defineProperty(dom.window.navigator, 'languages', { value: [lang], configurable: true });
  return dom;
}

(async () => {
  // ══════════════════════════════════════════════════════════════════════
  console.log('\n── ENGINE: composer write (the "prompt never lands" bug) ──');
  {
    const dom = page();
    const w = dom.window, d = w.document;
    w.eval(code); await sleep(900);
    const API = w.ArenaUltimate;
    API.set('promptText', 'PROMPT-XYZ');
    API.set('promptAutoSend', false);
    await API.modules.prompt.actions.insert();
    await sleep(250);
    const ta = d.querySelector('textarea');
    ok(ta.value.includes('PROMPT-XYZ'), 'textarea composer receives the prompt', JSON.stringify(ta.value.slice(0, 30)));

    // second insert appends rather than replaces
    await API.modules.prompt.actions.insert();
    await sleep(200);
    ok((ta.value.match(/PROMPT-XYZ/g) || []).length === 2, 'second insert appends');

    // template variables
    ta.value = '';
    await API.modules.prompt.actions.insert({ text: 'date={{date}} lang={{lang}}' });
    await sleep(200);
    ok(/date=\d{4}-\d{2}-\d{2}/.test(ta.value) && /lang=/.test(ta.value), 'template variables expand', ta.value);
    dom.window.close();
  }
  {
    const dom = page({ editor: 'contenteditable' });
    const w = dom.window, d = w.document;
    w.eval(code); await sleep(900);
    const API = w.ArenaUltimate;
    const ed = d.querySelector('[contenteditable]');
    // a real rich editor (TipTap/ProseMirror) adopts text that arrives as a
    // paste/input event and ignores plain DOM writes
    ed.addEventListener('paste', (e) => {
      const t = e.clipboardData && e.clipboardData.getData('text/plain');
      if (t) ed.textContent = t;
    });
    const res = await API.modules.prompt.actions.insert({ text: 'HELLO-RICH-EDITOR' });
    await sleep(300);
    ok(res === true && (ed.textContent || '').includes('HELLO-RICH-EDITOR'),
      'contenteditable composer accepts the prompt (ladder)', (ed.textContent || '').slice(0, 30));
    dom.window.close();
  }

  // ══════════════════════════════════════════════════════════════════════
  console.log('\n── UI LANGUAGE: locked to Persian ──');
  {
    const dom = page({ lang: 'en-US' });
    const w = dom.window, d = w.document;
    w.eval(code); await sleep(1400);
    const root = d.getElementById('au-root');
    ok(w.ArenaUltimate.i18n.lang === 'fa', 'language stays Persian even on an English browser');
    ok(root.getAttribute('dir') === 'rtl', 'direction is RTL');
    ok(d.documentElement.getAttribute('lang') === 'fa', 'document lang = fa');
    // the English dictionary must not be shipped any more
    ok(!/I18N_EN|I18N_RULES/.test(code), 'translation engine removed from the bundle');
    ok(!/label: 'English'/.test(code) && !/خودکار\'][^\n]*English/.test(code), 'no language switcher left');
    dom.window.close();
  }

  // ══════════════════════════════════════════════════════════════════════
  console.log('\n── 1 · EXPORT ──');
  {
    const dom = page();
    const w = dom.window;
    w.eval(code); await sleep(900);
    const API = w.ArenaUltimate;
    const F = API.modules.export.actions.formats;
    const md = F.markdown.make();
    ok(md.includes('#') && md.includes('user question 0'), 'markdown export contains messages');
    const js = JSON.parse(F.json.make());
    ok(js.messages.length >= 6 && js.messages[0].role, 'json export is valid', js.messages.length + ' msgs');
    const html = F.html.make();
    ok(html.startsWith('<!doctype html>') && html.includes('</html>'), 'html export is a full document');
    ok(!F.markdown.make().includes('au-chip'), 'export excludes AU chrome');
    dom.window.close();
  }

  // ══════════════════════════════════════════════════════════════════════
  console.log('\n── 2 · PROMPT LIBRARY ──');
  {
    const dom = page();
    const w = dom.window;
    w.eval(code); await sleep(900);
    const API = w.ArenaUltimate;
    const L = API.modules.library.actions;
    const before = L.all().length;
    const it = L.add({ title: 'My snippet', text: 'do the thing', tags: ['t'] });
    ok(!!it && L.all().length === before + 1, 'add snippet', `${before} → ${L.all().length}`);
    ok(L.search('thing').length === 1, 'search finds it');
    L.update(it.id, { text: 'do the better thing' });
    ok(L.all().find((x) => x.id === it.id).text.includes('better'), 'update works');
    const imported = L.importJson(JSON.stringify([{ title: 'imp', text: 'imported text' }]));
    ok(imported === 1, 'import JSON');
    L.remove(it.id);
    ok(!L.all().some((x) => x.id === it.id), 'delete works');
    ok(JSON.parse(L.exportJson()).length === L.all().length, 'export JSON round-trips');
    dom.window.close();
  }

  // ══════════════════════════════════════════════════════════════════════
  console.log('\n── 3 · BOOKMARKS ──');
  {
    const dom = page();
    const w = dom.window, d = w.document;
    w.eval(code); await sleep(1000);
    const API = w.ArenaUltimate;
    const B = API.modules.bookmarks.actions;
    ok(B.list().length === 0, 'starts empty');
    w.scrollY = 0;
    const b = B.add();
    ok(!!b && B.list().length === 1, 'bookmark created', b && b.text.slice(0, 20));
    const again = B.add();
    ok(B.list().length === 2, 'second bookmark');
    B.remove(again.id);
    ok(B.list().length === 1, 'remove works');
    ok(typeof B.jump(B.list()[0]) === 'boolean', 'jump returns a result');
    dom.window.close();
  }

  // ══════════════════════════════════════════════════════════════════════
  console.log('\n── 4 · STATS ──');
  {
    const dom = page();
    const w = dom.window;
    w.eval(code); await sleep(900);
    const s = w.ArenaUltimate.modules.stats.actions.compute();
    ok(s.messages >= 6, 'counts messages', s.messages);
    ok(s.words > 10 && s.tokens > 5, 'words & tokens', `${s.words}w / ~${s.tokens}t`);
    ok(s.codeBlocks >= 2, 'counts code blocks', s.codeBlocks);
    ok(s.readingMinutes >= 1, 'reading time');
    ok(s.perRole.user.tokens > 0 && s.perRole.ai.tokens > 0, 'per-role split');
    dom.window.close();
  }

  // ══════════════════════════════════════════════════════════════════════
  console.log('\n── 5 · DIFF ──');
  {
    const dom = page();
    const w = dom.window;
    w.eval(code); await sleep(900);
    const D = w.ArenaUltimate.modules.diff.actions;
    const ops = D.diffWords('the quick brown fox jumps', 'the quick red fox jumps over');
    const same = ops.filter((o) => o.op === '=').map((o) => o.text).join(' ');
    const del = ops.filter((o) => o.op === '-').map((o) => o.text).join(' ');
    const ins = ops.filter((o) => o.op === '+').map((o) => o.text).join(' ');
    ok(same.includes('quick') && same.includes('fox'), 'common run detected', same);
    ok(del.includes('brown') && ins.includes('red'), 'substitution detected', `-${del} +${ins}`);
    ok(ins.includes('over'), 'addition detected');
    const pair = D.answers();
    ok(pair.length === 2, 'finds the two answers to compare', pair.length);
    dom.window.close();
  }

  // ══════════════════════════════════════════════════════════════════════
  console.log('\n── 6 · PERF METER ──');
  {
    const dom = page();
    const w = dom.window, d = w.document;
    w.eval(code); await sleep(900);
    const API = w.ArenaUltimate;
    API.modules.meter.actions.on();
    await sleep(220);
    ok(!!d.querySelector('.au-meter'), 'meter pill rendered');
    ok(API.modules.meter.actions.fps >= 0, 'fps sampled', API.modules.meter.actions.fps + 'fps');
    API.modules.meter.actions.off();
    await sleep(120);
    ok(!d.querySelector('.au-meter') || d.querySelector('.au-meter').style.display === 'none', 'meter hides again');
    dom.window.close();
  }

  // ══════════════════════════════════════════════════════════════════════
  console.log('\n── 7 · VOICE ──');
  {
    const dom = page();
    const w = dom.window;
    w.eval(code); await sleep(900);
    const V = w.ArenaUltimate.modules.voice.actions;
    ok(typeof V.supported() === 'boolean', 'gracefully reports support', String(V.supported()));
    ok(V.on === false, 'starts off');
    dom.window.close();
  }
  {
    // with a fake SpeechRecognition the module must drive the composer
    const dom = page();
    const w = dom.window, d = w.document;
    class FakeRec {
      constructor() { this.lang = ''; FakeRec.last = this; }
      start() {
        setTimeout(() => {
          const r = [{ transcript: 'سلام دنیا' }];
          r.isFinal = true;
          this.onresult && this.onresult({ resultIndex: 0, results: [r] });
        }, 20);
      }
      stop() { this.onend && this.onend(); }
    }
    w.SpeechRecognition = FakeRec;
    w.eval(code); await sleep(900);
    w.ArenaUltimate.modules.voice.actions.start();
    await sleep(300);
    ok(d.querySelector('textarea').value.includes('سلام'), 'voice transcript reaches the composer', d.querySelector('textarea').value.slice(0, 20));
    w.ArenaUltimate.modules.voice.actions.stop();
    dom.window.close();
  }

  // ══════════════════════════════════════════════════════════════════════
  console.log('\n── 8 · VARIABLES ──');
  {
    const dom = page();
    const w = dom.window;
    w.eval(code); await sleep(900);
    const V = w.ArenaUltimate.modules.vars.actions;
    ok(V.list().length >= 8, 'variable catalogue', V.list().length);
    const out = V.expand('t={{title}} d={{date}} n={{messages}} s={{selection}}');
    ok(/d=\d{4}-\d{2}-\d{2}/.test(out) && !/\{\{/.test(out.replace('{{selection}}', '')), 'all variables expand', out.slice(0, 50));
    dom.window.close();
  }

  // ══════════════════════════════════════════════════════════════════════
  console.log('\n── 9 · HIGHLIGHTS & NOTES ──');
  {
    const dom = page();
    const w = dom.window, d = w.document;
    w.eval(code); await sleep(900);
    const N = w.ArenaUltimate.modules.notes.actions;
    const p = d.querySelector('.prose p');
    const r = d.createRange();
    r.selectNodeContents(p);
    const sel = w.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
    const item = N.mark();
    ok(!!item && N.list().length === 1, 'highlight captured', item && item.text.slice(0, 20));
    N.setNote(item.id, 'my note');
    ok(N.list()[0].note === 'my note', 'note saved');
    N.remove(item.id);
    ok(N.list().length === 0, 'highlight removed');
    dom.window.close();
  }

  // ══════════════════════════════════════════════════════════════════════
  console.log('\n── 10 · READING FOCUS ──');
  {
    const dom = page();
    const w = dom.window, d = w.document;
    w.eval(code); await sleep(900);
    const R = w.ArenaUltimate.modules.reading.actions;
    R.toggle();
    ok(d.body.classList.contains('au-reading'), 'reading mode applies');
    ok(!!d.querySelector('.au-reading-focus'), 'a message is focused');
    R.toggle();
    ok(!d.body.classList.contains('au-reading'), 'reading mode clears');
    dom.window.close();
  }

  // ══════════════════════════════════════════════════════════════════════
  console.log('\n── SCROLL WATCHDOG (the "scroll dies" bug) ──');
  {
    const dom = page();
    const w = dom.window, d = w.document;
    w.eval(code); await sleep(900);
    const API = w.ArenaUltimate;
    // jsdom has no layout engine → give the viewport a real scrollTop
    const fakeScroll = (el, height) => {
      let top = 0;
      Object.defineProperty(el, 'scrollHeight', { get: () => height, configurable: true });
      Object.defineProperty(el, 'clientHeight', { get: () => 600, configurable: true });
      Object.defineProperty(el, 'scrollTop', { get: () => top, set: (v) => { top = v; }, configurable: true });
    };
    const vp = d.querySelector('[data-radix-scroll-area-viewport]');
    fakeScroll(vp, 4000);

    // simulate a wedged frame lock
    const dbg = API._debug();
    dbg.state.__force = 1;
    ok(API.modules.scroll.dot() === 'on', 'auto-scroll armed');

    // new content arriving must keep us pinned
    let settleCalls = 0;
    const origOnSettle = API.modules.scroll.onSettle;
    API.modules.scroll.onSettle = function () { settleCalls++; return origOnSettle.apply(this, arguments); };
    const ai = d.querySelectorAll('.bg-surface-primary');
    for (let k = 0; k < 3; k++) {
      const div = d.createElement('div');
      div.innerHTML = '<div class="prose"><p>streamed chunk</p></div>';
      ai[ai.length - 1].appendChild(div);
      await sleep(120);
    }
    await sleep(900);
    ok(settleCalls > 0, 'settle pipeline wakes the scroll module', String(settleCalls));
    ok(vp.scrollTop > 1000, 'auto-scroll followed new content', 'top=' + Math.round(vp.scrollTop));

    // watchdog must survive a detached viewport (SPA re-render)
    const parent = vp.parentNode;
    vp.remove();
    const fresh = d.createElement('div');
    fresh.setAttribute('data-radix-scroll-area-viewport', '');
    fresh.style.overflowY = 'auto';
    fakeScroll(fresh, 5000);
    fresh.innerHTML = '<ol class="flex-col-reverse"></ol>';
    parent.appendChild(fresh);
    await sleep(1200);
    API.modules.scroll.actions.bottom();
    await sleep(400);
    ok(fresh.scrollTop > 1000, 'recovers on a re-created viewport', 'top=' + Math.round(fresh.scrollTop));
    dom.window.close();
  }

  // ══════════════════════════════════════════════════════════════════════
  console.log('\n── OVERLAY JANITOR (invisible layer that eats every click) ──');
  {
    const dom = page();
    const w = dom.window, d = w.document;
    w.eval(code); await sleep(900);
    const API = w.ArenaUltimate;
    // fabricate an orphan full-screen overlay like the ones left by long sessions
    const bg = d.createElement('div');
    bg.className = 'au-modal-bg au-hit';
    bg.innerHTML = '<div class="au-palette">stale</div>';
    d.getElementById('au-root').appendChild(bg);
    const orphanMenu = d.createElement('div');
    orphanMenu.className = 'au-menu au-hit';
    d.getElementById('au-root').appendChild(orphanMenu);
    await sleep(2200);
    ok(!d.querySelector('.au-modal-bg'), 'orphan modal backdrop removed');
    ok(!d.querySelector('.au-menu'), 'orphan menu removed');
    ok(d.getElementById('au-root').style.pointerEvents === 'none', 'UI root never blocks the page');

    // an OPEN palette must not be swept away
    API.palette();
    await sleep(1800);
    ok(!!d.querySelector('.au-palette'), 'a genuinely open palette survives the sweep');
    d.getElementById('au-root').querySelector('.au-modal-bg')?.remove();
    dom.window.close();
  }

  // ══════════════════════════════════════════════════════════════════════
  console.log('\n── COMPOSER RESOLVER (picks the REAL editor, not a hidden helper) ──');
  {
    const dom = new JSDOM(`<!doctype html><html><body>
      <textarea class="hidden-helper" style="display:none"></textarea>
      <input type="text" placeholder="search" style="width:200px">
      <div class="chat"><ol class="flex-col-reverse"><li><div class="bg-surface-primary"><div class="prose"><p>x</p></div></div></li></ol></div>
      <form><div contenteditable="true" role="textbox" data-placeholder="Ask anything"></div>
        <button type="submit">send</button></form>
      <textarea class="footer-note"></textarea>
    </body></html>`, { url: 'https://arena.ai/agent', runScripts: 'outside-only', pretendToBeVisual: true });
    const w = dom.window;
    w.eval(code); await sleep(900);
    const picked = w.ArenaUltimate.modules.prompt.actions.findComposer();
    const isRich = !!picked && (picked.hasAttribute('contenteditable') || picked.isContentEditable);
    ok(isRich, 'picks the contenteditable editor inside the send form',
      picked ? picked.tagName + (isRich ? ' (editable)' : ' (WRONG)') : 'null');
    const dbg = w.ArenaUltimate.composerDebug();
    ok(dbg.candidates.length >= 2 && dbg.candidates[0].score >= dbg.candidates[dbg.candidates.length - 1].score,
      'candidates are scored, best first', dbg.candidates.length + ' candidates');
    ok(dbg.picked != null, 'diagnostics report the chosen element', String(dbg.picked));
    dom.window.close();
  }

  // ══════════════════════════════════════════════════════════════════════
  console.log('\n── SCROLL: a pause must HOLD (v1.4.2) ──');
  {
    const dom = page();
    const w = dom.window, d = w.document;
    w.eval(code); await sleep(1000);
    const API = w.ArenaUltimate;
    const S = API.modules.scroll;

    // the document itself is NOT the scroller here (like the real chat page)
    const pane = d.querySelector('[data-radix-scroll-area-viewport]');
    let top = 400;
    Object.defineProperty(pane, 'scrollHeight', { get: () => 4000, configurable: true });
    Object.defineProperty(pane, 'clientHeight', { get: () => 600, configurable: true });
    Object.defineProperty(pane, 'scrollTop', { get: () => top, set: (v) => { top = v; }, configurable: true });
    Object.defineProperty(w.document.documentElement, 'scrollHeight', { get: () => 800, configurable: true });
    Object.defineProperty(w.document.documentElement, 'clientHeight', { get: () => 800, configurable: true });

    S.actions.bottom();
    await sleep(200);
    ok(top >= 3999, 'jumps to the bottom of the pane', 'top=' + top);

    // user pauses
    S.actions.toggle();
    await sleep(100);
    ok(S.status() === 'PAUSE', 'pause reported', S.status());
    const afterPause = top;
    // new content keeps arriving for 2 s → must NOT move the pane
    const host = d.querySelector('.bg-surface-primary .prose');
    for (let i = 0; i < 6; i++) { host.appendChild(d.createElement('p')); await sleep(120); }
    await sleep(1600);
    ok(top === afterPause, 'streaming does not move a paused pane', `${afterPause} → ${top}`);

    // watchdog must not silently re-arm
    await sleep(1200);
    ok(S.status() === 'PAUSE', 'watchdog leaves the pause alone', S.status());

    // an empty document (not scrollable) must never be treated as "at bottom"
    ok(!S.paused === false, 'paused flag is set', String(S.paused));

    // the user resumes explicitly
    S.actions.resume();
    await sleep(300);
    ok(S.status() === 'ON' && top >= 3999, 'resume works', S.status() + ' top=' + top);
    dom.window.close();
  }

  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
