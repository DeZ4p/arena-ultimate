  // ═══════════════════════════════════════════════════════════════════════
  // 15-bis · PROFESSIONAL TOOLS — 5 new, high-value features
  //   A) Focus / Zen mode          B) In-chat search (⌘/Ctrl+F)
  //   C) Auto-save composer drafts D) Quote-reply on selection
  //   E) Performance governor (auto lite mode)
  // ═══════════════════════════════════════════════════════════════════════

  // ─────────────────────────────────────────────────────────────────────
  // A · FOCUS / ZEN — hide sidebars & chrome, center the conversation
  // ─────────────────────────────────────────────────────────────────────
  const zenMod = defineModule('zen', (() => {
    let on = false;
    function apply(next) {
      on = next;
      document.documentElement.classList.toggle('au-zen', on);
      if (state.dockEl) {
        const b = state.dockEl.querySelector('[data-widget="zen"]');
        if (b) b.dataset.active = on ? '1' : '0';
      }
      bus.emit('zen:changed', on);
      HUD.refresh();
    }
    return {
      init() {
        // safe here: init() only runs after <body> exists
        HUD.register('zen', () => (on ? {
          html: `${icon('eyeOff', 13)}<span>تمرکز</span>`,
          on: true,
          title: 'حالت تمرکز روشن — کلیک = خاموش',
          onClick: () => apply(false),
        } : null));
      },
      onSettle() {}, onSettings() {},
      actions: {
        toggle() { apply(!on); toast(on ? 'حالت تمرکز روشن — فقط گفتگو' : 'حالت تمرکز خاموش', on ? 'success' : 'info', 1600); },
        get on() { return on; },
        set: apply,
      },
      status: () => (on ? 'ON' : 'OFF'),
      dot: () => (on ? 'on' : null),
    };
  })());

  addWidget({
    id: 'zen', icon: 'eyeOff', iconSize: 16, tooltip: 'حالت تمرکز — فقط گفتگو (Alt+Z)', weight: 15,
    hidden: () => !moduleEnabled('zen'),
    dot: () => (zenMod.actions.on ? 'on' : null),
    action: () => zenMod.actions.toggle(),
  });

  // ─────────────────────────────────────────────────────────────────────
  // B · IN-CHAT SEARCH — native-like find across messages (⌘/Ctrl+F)
  //     Uses CSS Custom Highlight API when available; word <mark>s as fallback.
  // ─────────────────────────────────────────────────────────────────────
  const searchMod = defineModule('search', (() => {
    const st = {
      el: null, input: null, count: null, on: false,
      results: [], idx: 0, marks: [], backing: null,
      timer: null, lastQuery: '',
    };
    const supportsHighlight =
      typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight !== 'undefined';

    function ensureUI() {
      if (st.el && st.el.isConnected) return;
      ensureRoot();
      const bar = elx('div', 'au-search au-hit');
      bar.innerHTML = `
        <span style="color:var(--au-accent);display:flex">${icon('search', 15)}</span>
        <input class="au-sinput" placeholder="جستجو در این گفتگو…  (Enter بعدی · Shift+Enter قبلی)" />
        <span class="au-scount">0/0</span>
        <button class="au-sbtn" data-nav="prev" title="قبلی (Shift+Enter)">${icon('chevUp', 14, 2.4)}</button>
        <button class="au-sbtn" data-nav="next" title="بعدی (Enter)">${icon('chevDown', 14, 2.4)}</button>
        <button class="au-sbtn" data-nav="close" title="بستن (Esc)">${icon('close', 13, 2.4)}</button>`;
      ensureRoot().appendChild(bar);
      st.el = bar;
      st.input = bar.querySelector('input');
      st.count = bar.querySelector('.au-scount');

      const go = (dir) => { if (st.results.length) { st.idx = (st.idx + dir + st.results.length) % st.results.length; paintCurrent(); } };
      bar.querySelector('[data-nav="next"]').addEventListener('click', () => go(1));
      bar.querySelector('[data-nav="prev"]').addEventListener('click', () => go(-1));
      bar.querySelector('[data-nav="close"]').addEventListener('click', close);
      st.input.addEventListener('input', () => schedule(120));
      st.input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); go(e.shiftKey ? -1 : 1); }
        if (e.key === 'Escape') { e.preventDefault(); close(); }
      });
    }

    /** Collect scopes: message prose + code blocks (bounded to the chat list). */
    function scopes() {
      const ol = $('ol.flex-col-reverse') || document.body;
      const out = [];
      for (const n of ol.querySelectorAll('.prose, pre code')) {
        if (n.closest('#au-root')) continue;
        out.push(n);
      }
      return out;
    }

    /** text-node walker (bounded depth & count) */
    function textNodes(root, cap = 800) {
      const nodes = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(n) {
          if (!n.nodeValue || !n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          const p = n.parentElement;
          if (!p) return NodeFilter.FILTER_REJECT;
          const tag = p.tagName;
          if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return NodeFilter.FILTER_REJECT;
          if (p.closest('#au-root')) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        },
      });
      while (walker.nextNode() && nodes.length < cap) nodes.push(walker.currentNode);
      return nodes;
    }

    function clearMarks() {
      for (const m of st.marks) {
        const parent = m.parentNode;
        if (!parent) continue;
        parent.replaceChild(document.createTextNode(m.textContent), m);
        parent.normalize();
      }
      st.marks = [];
      try { CSS?.highlights?.delete('au-search'); CSS?.highlights?.delete('au-search-current'); } catch (_) {}
    }

    function run(query) {
      clearMarks();
      st.results = [];
      st.idx = 0;
      if (!query || query.length < 2) { paintCount(); return; }
      const q = query.toLowerCase();

      if (supportsHighlight) {
        const ranges = [];
        for (const scope of scopes()) {
          for (const tn of textNodes(scope)) {
            const text = tn.nodeValue.toLowerCase();
            let from = 0;
            while (ranges.length < 400) {
              const at = text.indexOf(q, from);
              if (at === -1) break;
              const r = new Range();
              r.setStart(tn, at);
              r.setEnd(tn, at + q.length);
              ranges.push(r);
              from = at + q.length;
            }
          }
        }
        st.results = ranges;
        const h = new Highlight(...ranges);
        CSS.highlights.set('au-search', h);
        if (ranges.length) {
          const cur = new Highlight(ranges[0]);
          CSS.highlights.set('au-search-current', cur);
        }
      } else {
        // fallback: wrap matches in <mark class="au-mark">
        for (const scope of scopes()) {
          for (const tn of textNodes(scope)) {
            const text = tn.nodeValue;
            const lower = text.toLowerCase();
            let at = lower.indexOf(q);
            if (at === -1) continue;
            const frag = document.createDocumentFragment();
            let last = 0;
            while (at !== -1 && st.marks.length < 400) {
              frag.appendChild(document.createTextNode(text.slice(last, at)));
              const mk = document.createElement('mark');
              mk.className = 'au-mark';
              mk.textContent = text.slice(at, at + q.length);
              frag.appendChild(mk);
              st.marks.push(mk);
              st.results.push(mk);
              last = at + q.length;
              at = lower.indexOf(q, last);
            }
            frag.appendChild(document.createTextNode(text.slice(last)));
            tn.parentNode.replaceChild(frag, tn);
          }
        }
      }
      paintCount();
      if (st.results.length) paintCurrent();
    }

    /** scrollIntoView is not universal (older engines / test DOMs) — always guard. */
    function safeScroll(node) {
      try {
        if (node && typeof node.scrollIntoView === 'function') node.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch (_) {}
    }

    function paintCount() {
      if (!st.count) return;
      st.count.textContent = `${st.results.length ? st.idx + 1 : 0}/${st.results.length}`;
      st.count.style.color = st.results.length ? 'var(--au-accent)' : 'var(--au-text-faint)';
    }

    function paintCurrent() {
      const r = st.results[st.idx];
      if (!r) return;
      paintCount();
      if (supportsHighlight) {
        try { CSS.highlights.set('au-search-current', new Highlight(r)); } catch (_) {}
        let rect = null;
        try { rect = typeof r.getBoundingClientRect === 'function' ? r.getBoundingClientRect() : null; } catch (_) {}
        if (rect && (rect.top < 60 || rect.bottom > innerHeight - 80)) {
          safeScroll(r.startContainer?.parentElement);
        }
      } else {
        st.marks.forEach((m) => m.classList.remove('au-current'));
        r.classList.add('au-current');
        if (!r.dataset.auScrolled) {
          r.dataset.auScrolled = '1';
          safeScroll(r);
        }
      }
      // current match feedback pulse on the input
      if (st.input) {
        st.input.style.transition = 'none';
        st.input.style.background = 'rgba(233,193,118,.08)';
        setTimeout(() => { st.input.style.transition = ''; st.input.style.background = ''; }, 180);
      }
    }

    function schedule(ms) {
      clearTimeout(st.timer);
      st.timer = setTimeout(() => {
        const q = st.input?.value.trim() || '';
        if (q === st.lastQuery) return;
        st.lastQuery = q;
        run(q);
      }, ms || 160);
    }

    function open() {
      ensureUI();
      st.on = true;
      st.el.classList.add('au-on');
      st.lastQuery = '';
      st.input.value = '';
      run('');
      setTimeout(() => st.input.focus(), 30);
      // if user selected text on the page → prefill
      try {
        const sel = String(getSelection()?.toString() || '').trim();
        if (sel && sel.length <= 60) { st.input.value = sel; st.lastQuery = sel; run(sel.toLowerCase()); }
      } catch (_) {}
    }
    function close() {
      st.on = false;
      st.el?.classList.remove('au-on');
      clearMarks();
      st.results = [];
      paintCount();
    }

    return {
      init() {}, onSettings() { if (!moduleEnabled('search') && st.on) close(); }, onSettle() { /* no-op */ },
      actions: { open, close, toggle: () => (st.on ? close() : open()), run },
      status: () => (st.on ? `${st.results.length}` : 'OFF'),
    };
  })());

  addWidget({
    id: 'search', icon: 'search', tooltip: 'جستجو در گفتگو (Ctrl/⌘+F)', weight: 75,
    action: () => searchMod.actions.toggle(),
  });

  // ─────────────────────────────────────────────────────────────────────
  // C · DRAFTS — auto-save the composer, restore on demand
  // ─────────────────────────────────────────────────────────────────────
  const draftMod = defineModule('draft', (() => {
    const KEY = 'composer_draft';
    const st = { chip: null, last: '', timer: null, bound: false, ttl: 0 };

    let chipEl = null;
    function ensureChip() {
      if (chipEl && chipEl.isConnected) return chipEl;
      chipEl = elx('div', 'au-draft au-hit');
      chipEl.innerHTML = `
        <span class="au-dk" title="بازیابی پیش‌نویس در کادر">بازیابی پیش‌نویس</span>
        <span style="font-size:9.5px;color:var(--au-text-faint)">ذخیره‌شده</span>
        <button title="حذف پیش‌نویس">${icon('trash', 12)}</button>`;
      chipEl.querySelector('.au-dk').addEventListener('click', () => restore(true));
      chipEl.querySelector('button').addEventListener('click', () => { store.del(KEY); hideChip(); toast('پیش‌نویس حذف شد', 'info', 1400); });
      ensureRoot().appendChild(chipEl);
      return chipEl;
    }

    function saved() { return (store.get(KEY, '') || '').trim(); }
    function save(txt) {
      if (!moduleEnabled('draft')) return;
      const v = (txt || '').replace(/\s+$/, '');
      if (v === st.last) return;
      st.last = v;
      if (!v) { store.del(KEY); hideChip(); return; }
      store.set(KEY, v);
    }
    function restore(silent) {
      const txt = saved();
      if (!txt) return toast('پیش‌نویسی ذخیره نشده', 'warn', 1500);
      const ok = promptMod.actions.setText(txt);
      if (ok) { hideChip(); toast(silent ? 'پیش‌نویس بازیابی شد' : 'پیش‌نویس بازیابی شد', 'success', 1600); }
    }
    function showChip() {
      if (!moduleEnabled('draft') || !saved()) return hideChip();
      const c = ensureChip();
      c.classList.add('au-on');
      // dock it just above the composer bar
      const form = $('form');
      const bar = form?.closest('.border-border-faint') || form;
      if (bar) {
        const r = bar.getBoundingClientRect();
        c.style.left = `${Math.round(clamp(r.left + 12, 10, innerWidth - 200))}px`;
        c.style.top = `${Math.round(Math.max(10, r.top - 40))}px`;
      } else {
        c.style.left = '16px'; c.style.top = 'auto'; c.style.bottom = '86px';
      }
      st.ttl = Date.now();
    }
    function hideChip() { chipEl?.classList.remove('au-on'); }

    function bind() {
      if (st.bound) return;
      const onInput = (e) => {
        const t = e.target;
        if (!(t instanceof HTMLTextAreaElement || t.isContentEditable)) return;
        if (!t.closest('form') && !t.closest('[role="textbox"]')) return;
        clearTimeout(st.timer);
        st.timer = setTimeout(() => save(t.value ?? t.innerText), 350);
      };
      document.addEventListener('input', onInput, true);
      st.bound = true;
    }

    return {
      init() {
        bind();
        // auto-restore when the page reloaded and the composer is empty
        if (settings.draftAutoRestore) {
          setTimeout(() => {
            if (moduleEnabled('draft') && saved() && !promptMod.actions.getText().trim()) restore(true);
            else showChip();
          }, 1800);
        } else setTimeout(showChip, 1800);

        // keep the chip visible while there is a draft
        setInterval(() => {
          if (!moduleEnabled('draft') || document.hidden) return hideChip();
          if (saved()) showChip();
        }, 5000);
      },
      onSettle() { if (!state._draftChipAt || Date.now() - state._draftChipAt > 4000) { state._draftChipAt = Date.now(); if (saved()) showChip(); } },
      onSettings() { if (!moduleEnabled('draft')) hideChip(); },
      actions: { save, restore, clear: () => { store.del(KEY); hideChip(); }, has: () => !!saved() },
      status: () => (saved() ? `${saved().length}c` : '—'),
      dot: () => (saved() ? 'busy' : null),
    };
  })());

  // ─────────────────────────────────────────────────────────────────────
  // D · QUOTE REPLY — select text → "نقل قول" chip → inserts > quote
  // ─────────────────────────────────────────────────────────────────────
  const quoteMod = defineModule('quote', (() => {
    let chip = null;
    let pending = null;

    function ensureChip() {
      if (chip && chip.isConnected) return chip;
      chip = elx('button', 'au-quote au-hit');
      chip.innerHTML = `${icon('message', 12)} نقل قول در پاسخ`;
      chip.addEventListener('mousedown', (e) => e.preventDefault()); // keep selection
      chip.addEventListener('click', () => {
        if (!pending) return;
        const quote = pending.text
          .split('\n').map((l) => '> ' + l).join('\n');
        const ok = promptMod.actions.appendText(`${quote}\n\n`, { silent: true });
        hide();
        if (ok) { toast('نقل قول در کادر قرار گرفت', 'success', 1600); try { getSelection()?.removeAllRanges(); } catch (_) {} }
      });
      ensureRoot().appendChild(chip);
      return chip;
    }
    const hide = () => { chip?.classList.remove('au-on'); pending = null; };

    function onSelection() {
      try { selectGuard(); } catch (err) { console.warn('[AU] quote', err); hide(); }
    }

    function selectGuard() {
      if (!moduleEnabled('quote')) return hide();
      const sel = getSelection();
      if (!sel || sel.isCollapsed) return hide();
      const text = sel.toString().trim();
      if (text.length < 3 || text.length > 1200) return hide();
      // only quote from inside the chat area (never from our own UI)
      const anchor = sel.anchorNode?.parentElement;
      if (!anchor || anchor.closest('#au-root, .au-toasts')) return hide();
      if (!anchor.closest('ol.flex-col-reverse, [data-radix-scroll-area-viewport], .prose')) return hide();

      const range = sel.getRangeAt(0);
      // Range#getBoundingClientRect is not universal (older engines / jsdom)
      const rect = (typeof range.getBoundingClientRect === 'function') ? range.getBoundingClientRect() : null;
      pending = { text };
      const c = ensureChip();
      c.classList.add('au-on');
      if (rect && (rect.width || rect.height)) {
        c.style.left = `${Math.round(clamp(rect.left + rect.width / 2 - 70, 8, innerWidth - 160))}px`;
        c.style.top = `${Math.round(Math.max(8, rect.top - 36))}px`;
      } else {
        // degenerate rect (layout not ready / exotic selection): dock near the top-center
        c.style.left = `${Math.round(innerWidth / 2 - 70)}px`;
        c.style.top = '84px';
      }
    }

    const debounced = debounce(onSelection, 160);

    return {
      init() {
        document.addEventListener('mouseup', debounced, true);
        document.addEventListener('keyup', (e) => { if (e.shiftKey || e.key === 'Escape') debounced(); }, true);
        document.addEventListener('selectionchange', () => { if (getSelection()?.isCollapsed) hide(); });
        // hide chip when the chat scrolls under it (avoids stale anchors)
        window.addEventListener('scroll', () => { if (pending) hide(); }, { passive: true, capture: true });
      },
      onSettle() {},
      onSettings() { if (!moduleEnabled('quote')) hide(); },
      actions: { hide },
      status: () => (pending ? 'SEL' : '—'),
    };
  })());

  // ─────────────────────────────────────────────────────────────────────
  // E · PERFORMANCE GOVERNOR — auto "lite mode" when the page is heavy
  //     Monitors long tasks / node count and gracefully sheds decorations.
  // ─────────────────────────────────────────────────────────────────────
  const governorMod = defineModule('governor', (() => {
    const st = { nodeCount: 0, heavy: false, longTasks: 0, samples: [], autoLite: false, lastEval: 0 };

    function evaluate() {
      const t = Date.now();
      if (t - st.lastEval < 6000) return;
      st.lastEval = t;
      st.nodeCount = document.getElementsByTagName('*').length;
      const heavy = st.nodeCount > 28000 || st.longTasks > 6;
      st.heavy = heavy;
      st.longTasks = 0;

      const wantLite = settings.lite || heavy;
      if (wantLite !== st.autoLite) {
        st.autoLite = wantLite;
        document.body.classList.toggle('au-lite', wantLite);
        bus.emit('governor:lite', wantLite);
        if (heavy && !settings.lite && moduleEnabled('governor')) {
          toast('صفحه سنگین شد — حالت سبک خودکار فعال شد', 'warn', 2600);
        }
      }
      HUD.refresh();
    }

    // Long Task observer (Chromium) — zero overhead
    let po = null;
    function watchLongTasks() {
      try {
        if (po || !window.PerformanceObserver) return;
        po = new PerformanceObserver((list) => { st.longTasks += list.getEntries().length; });
        po.observe({ entryTypes: ['longtask'] });
      } catch (_) {}
    }

    return {
      init() {
        document.body.classList.toggle('au-lite', !!settings.lite);
        st.autoLite = !!settings.lite;
        watchLongTasks();
        setInterval(() => { if (!document.hidden) evaluate(); }, 6000);
      },
      onSettle() {},
      onSettings() { if (settings.lite !== st.autoLite) { st.autoLite = settings.lite; document.body.classList.toggle('au-lite', settings.lite); } },
      actions: {
        toggle() { const v = !st.autoLite; settings.lite = v; st.autoLite = v; document.body.classList.toggle('au-lite', v); saveSettings(); toast(v ? 'حالت سبک اجباری روشن' : 'حالت سبک خودکار خاموش', v ? 'success' : 'info', 1600); },
        /** Silent auto-lite used by the settle budget (no settings change). */
        auto(v, reason) {
          if (st.autoLite === v) return;
          st.autoLite = v;
          document.body.classList.toggle('au-lite', v);
          HUD.refresh();
          if (v) console.info(`%c[AU] lite mode ON (${reason || 'auto'})`, 'color:#fbbf24');
        },
        get lite() { return st.autoLite; },
        stats: () => ({ ...st }),
      },
      status: () => (st.autoLite ? 'LITE' : `${Math.round(st.nodeCount / 1000)}k`),
      dot: () => (st.autoLite ? 'busy' : null),
    };
  })());

  // ─────────────────────────────────────────────────────────────────────
  // TOOLS widget — one polished menu for the new professional tools
  // ─────────────────────────────────────────────────────────────────────
  addWidget({
    id: 'tools', icon: 'sparkles', tooltip: 'ابزارهای حرفه‌ای (تمرکز، جستجو، پیش‌نویس، نقل قول)', weight: 65,
    hidden: () => !moduleEnabled('tools'),
    dot: () => (draftMod.dot() || null),
    build(mm) {
      mm.addTitle('sparkles', 'ابزارهای حرفه‌ای', `v${VERSION}`);
      mm.addSection('تمرکز و پیمایش');
      mm.addItem({
        icon: 'eyeOff', title: 'حالت تمرکز (Zen)', desc: 'سایدبار و کروم سایت پنهان می‌شود', kbd: `${ALT}+Z`,
        switch: true, on: zenMod.actions.on, keepOpen: true,
        run: () => zenMod.actions.toggle(),
      });
      mm.addItem({ icon: 'search', title: 'جستجو در گفتگو…', desc: 'در پیام‌ها و کدها — با هایلایت', kbd: `${MOD}+F`,
        run: () => searchMod.actions.open() });
      mm.addSection('نوشتن');
      mm.addItem({
        icon: 'save', title: 'ذخیرهٔ خودکار پیش‌نویس', desc: 'متن کادر نوشتن گم نمی‌شود', switch: true, on: settings.draft, keepOpen: true,
        run: () => setSetting('draft', !settings.draft),
      });
      mm.addItem({
        icon: 'reset', title: 'بازیابی خودکار پیش‌نویس', desc: 'وقتی کادر خالی است، خودکار برگردانده شود', switch: true,
        on: settings.draftAutoRestore, keepOpen: true,
        run: () => setSetting('draftAutoRestore', !settings.draftAutoRestore),
      });
      mm.addItem({
        icon: 'flask', title: 'بازیابی دستی پیش‌نویس', desc: draftMod.actions.has() ? `${draftMod.status()}` : 'پیش‌نویسی ذخیره نشده',
        run: () => draftMod.actions.restore(),
      });
      mm.addItem({
        icon: 'message', title: 'نقل قول با انتخاب متن', desc: 'متن را انتخاب کن → «نقل قول» → داخل کادر', switch: true,
        on: settings.quote, keepOpen: true,
        run: () => setSetting('quote', !settings.quote),
      });
      mm.addSeparator();
      mm.addSection('کارایی');
      mm.addItem({
        icon: 'bolt', title: 'حالت سبک خودکار (Governor)',
        desc: `نودهای فعلی: ${governorMod.status()} — خودکار وقتی صفحه سنگین شد فعال می‌شود`,
        switch: true, on: governorMod.actions.lite, keepOpen: true,
        run: () => governorMod.actions.toggle(),
      });
      mm.addItem({ icon: 'broom', title: 'پاک‌سازی حافظهٔ سنگین', desc: 'Flatten کدهای قدیمی + پنهان‌سازی پیام‌های قدیمی',
        run: () => perfMod.actions.enable(true) });
    },
  });

  // hotkeys for the new tools
  hotkey('alt+z', () => zenMod.actions.toggle());
  hotkey('alt+f', () => searchMod.actions.open());

  // Ctrl/⌘+F is handled inside installHotkeys (needs composer-aware override)

  // HUD segment for Zen is registered inside zenMod.init() — NEVER at module
  // top-level: at document-start document.body is null and that crashed the
  // whole script (v1.2.1 root cause).
