  // ═══════════════════════════════════════════════════════════════════════
  // 7 · SHARED ARENA KIT — selectors, scroll math, blocks, messages
  // ═══════════════════════════════════════════════════════════════════════
  const SEL = {
    codeBlock: '[data-code-block="true"]',
    codeHeader: '.border-b, [class*="border-b"]',
    codeContainer: '[class*="code-block"][class*="container"], [class*="code-block-module"], [class*="__container"]',
    scrollViewport: '[data-radix-scroll-area-viewport]',
    composer: [
      'form textarea',
      'form [contenteditable="true"]',
      'form [contenteditable="plaintext-only"]',
      '[role="textbox"][contenteditable="true"]',
      'textarea[placeholder]',
      'textarea',
    ].join(', '),
    composerForm: 'form',
    nativeCopyIconPath: 'M19.4 20H9.6C9.26863',
    userMsg: '.self-end',
    aiMsg: '.bg-surface-primary',
    verdict: '[data-verdict], #verdict, .verdict-picker, [class*="verdict"]',
  };

  /**
   * ═══ COMPOSER ENGINE (v1.4.0) ═══════════════════════════════════════════
   * Rich editors (TipTap/ProseMirror/Lexical) ignore plain DOM writes: their
   * model owns the text, so `node.textContent = x` is reverted on the next
   * transaction. That is why "insert prompt" silently did nothing.
   *
   * Strategy ladder — each step is VERIFIED by reading the editor back, and
   * we escalate only when the previous one failed:
   *   1. native value setter        (textarea / input — React-safe)
   *   2. execCommand('insertText')  (every contenteditable; best for PM)
   *   3. synthetic paste event      (editors that handle paste but not typing)
   *   4. beforeinput+input events   (framework-controlled editors)
   *   5. direct DOM write           (last resort: at least the text is visible)
   * ═══════════════════════════════════════════════════════════════════════ */
  function normText(t) { return String(t || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim(); }

  function nativeSetValue(node, text) {
    const proto = node.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype
      : node.tagName === 'INPUT' ? HTMLInputElement.prototype : null;
    const desc = proto && Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) desc.set.call(node, text); else node.value = text;
    node.dispatchEvent(new Event('input', { bubbles: true }));
    node.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function caretAtEnd(node) {
    const sel = window.getSelection();
    if (!sel) return false;
    const range = document.createRange();
    range.selectNodeContents(node);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
    return true;
  }

  function selectAllIn(node) {
    const sel = window.getSelection();
    if (!sel) return false;
    const range = document.createRange();
    range.selectNodeContents(node);
    sel.removeAllRanges();
    sel.addRange(range);
    return true;
  }

  function tryExecCommand(node, text) {
    try { node.focus(); } catch (_) {}
    if (!selectAllIn(node)) return false;
    let ok = false;
    try { ok = document.execCommand('insertText', false, text); } catch (_) { return false; }
    return !!ok;
  }

  function tryPaste(node, text) {
    try { node.focus(); } catch (_) {}
    selectAllIn(node);
    let dt = null;
    try { dt = new DataTransfer(); } catch (_) { return false; }
    if (!dt) return false;
    dt.setData('text/plain', text);
    dt.setData('text/html', text.split('\n').map((l) => `<p>${l || '<br>'}</p>`).join(''));
    let ev;
    try { ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }); }
    catch (_) { return false; }
    node.dispatchEvent(ev);
    return true;
  }

  function tryInputEvents(node, text) {
    try { node.focus(); } catch (_) {}
    selectAllIn(node);
    try {
      node.dispatchEvent(new InputEvent('beforeinput', {
        bubbles: true, cancelable: true, inputType: 'insertFromPaste', data: text,
      }));
    } catch (_) {}
    try {
      node.dispatchEvent(new InputEvent('input', {
        bubbles: true, inputType: 'insertFromPaste', data: text,
      }));
    } catch (_) { node.dispatchEvent(new Event('input', { bubbles: true })); }
    return true;
  }

  function tryDomWrite(node, text) {
    try { node.focus(); } catch (_) {}
    node.textContent = text;
    try { caretAtEnd(node); } catch (_) {}
    try {
      node.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
    } catch (_) { node.dispatchEvent(new Event('input', { bubbles: true })); }
    return true;
  }

  /**
   * Write `text` into a composer. Returns { ok, strategy }.
   * `verify` reads the editor back after a micro-delay: rich editors apply
   * changes asynchronously, so an immediate read is not conclusive.
   */
  function caretToEnd(node) {
    try {
      node.focus({ preventScroll: true });
    } catch (_) {}
    const sel = window.getSelection && window.getSelection();
    if (!sel) return false;
    const range = document.createRange();
    range.selectNodeContents(node);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
    return true;
  }

  /** Resolve after a micro-pause; rich editors commit asynchronously. */
  const tick = (ms) => new Promise((r) => setTimeout(r, ms));

  function readBack(node) {
    if (!node) return '';
    try {
      return node.tagName === 'TEXTAREA' || node.tagName === 'INPUT'
        ? String(node.value || '')
        : String(node.innerText || node.textContent || '');
    } catch (_) { return ''; }
  }

  /**
   * ═══ COMPOSER WRITER (v1.4.2) ═══════════════════════════════════════════
   * Writes text into a real editor and PROVES it by reading the editor back.
   *
   * Rich editors (TipTap / ProseMirror / Lexical) own their document model.
   * A plain DOM write is reverted on their next transaction, so the ladder is:
   *   1. execCommand('insertText') with a collapsed caret  ← the only path the
   *      browser really treats as typing (ProseMirror handles it natively)
   *   2. same again after a focus tick (first call sometimes only syncs focus)
   *   3. synthetic paste with a real DataTransfer
   *   4. beforeinput + input with insertFromPaste
   *   5. DOM range insert + input (last resort, visible at least for a frame)
   * Every rung is verified; the caller gets the winning strategy.
   * ═══════════════════════════════════════════════════════════════════════ */
  async function writeComposer(node, text, { replace = true } = {}) {
    if (!node || !node.isConnected) return { ok: false, strategy: 'no-composer' };
    const want = normText(text);
    if (!want) return { ok: true, strategy: 'noop' };

    // ── textarea / input: native setter (React-safe) ───────────────────────
    if (node.tagName === 'TEXTAREA' || node.tagName === 'INPUT') {
      const next = replace ? text : (node.value ? node.value + '\n' + text : text);
      try { nativeSetValue(node, next); } catch (_) {}
      await tick(40);
      if (normText(readBack(node)) === normText(next)) {
        try { node.focus({ preventScroll: true }); node.selectionStart = node.selectionEnd = node.value.length; } catch (_) {}
        return { ok: true, strategy: 'native-setter' };
      }
      // some frameworks swallow the setter → try the typing path too
      tryExecCommand(node, next);
      await tick(60);
      if (normText(readBack(node)) === normText(next)) return { ok: true, strategy: 'execCommand' };
      return { ok: false, strategy: 'textarea-failed', readback: normText(readBack(node)).slice(0, 80) };
    }

    // ── contenteditable ───────────────────────────────────────────────────
    const ceAttr = (node.getAttribute('contenteditable') || '').toLowerCase();
    const editable = !!node.isContentEditable || node.hasAttribute('contenteditable') &&
      (ceAttr === '' || ceAttr === 'true' || ceAttr === 'plaintext-only');
    if (!editable) return { ok: false, strategy: 'not-editable' };

    const base = replace ? '' : readBack(node);
    const goal = normText(replace ? text : `${base}\n${text}`);

    const accept = async (name, wait = 90) => {
      await tick(wait);
      const now = normText(readBack(node));
      if (now === goal || (goal && now.endsWith(goal))) {
        try { caretToEnd(node); } catch (_) {}
        return { ok: true, strategy: name };
      }
      return null;
    };

    // 1 · typing path (focus → caret at end → insertText)
    caretToEnd(node);
    await tick(70);                       // let the editor sync its selection
    if (replace) { selectAllIn(node); await tick(30); }
    else { caretToEnd(node); await tick(30); }
    try { document.execCommand('insertText', false, text); } catch (_) {}
    let hit = await accept('insertText');
    if (hit) return hit;

    // 2 · retry once: the first call often only moves the caret
    caretToEnd(node);
    await tick(60);
    if (replace) selectAllIn(node);
    try { document.execCommand('insertText', false, text); } catch (_) {}
    hit = await accept('insertText-retry', 140);
    if (hit) return hit;

    // 3 · paste with a real DataTransfer
    try {
      if (tryPaste(node, replace ? text : `${base}\n${text}`)) {
        hit = await accept('paste', 140);
        if (hit) return hit;
      }
    } catch (_) {}

    // 4 · input events
    try {
      tryInputEvents(node, text);
      hit = await accept('input-events', 140);
      if (hit) return hit;
    } catch (_) {}

    // 5 · direct DOM write (kept only if the editor does not revert it)
    try {
      tryDomWrite(node, replace ? text : `${readBack(node)}\n${text}`);
      hit = await accept('dom-write', 200);
      if (hit) return hit;
    } catch (_) {}

    return {
      ok: false,
      strategy: 'all-failed',
      readback: normText(readBack(node)).slice(0, 80),
      editable: !!editable,
    };
  }

  /** Find the composer even when the SPA mounts it late. */
  async function awaitComposer(timeout = 1500) {
    const t0 = Date.now();
    let n = kit.getComposer();
    while (!n && Date.now() - t0 < timeout) {
      await new Promise((r) => setTimeout(r, 120));
      n = kit.getComposer();
    }
    return n;
  }

  const kit = {
    _vp: null, _vpAt: 0,
    _zone: null, _zoneAt: 0,

    getScrollViewport(force = false) {
      const t = now();
      if (!force && this._vp && this._vp.isConnected && t - this._vpAt < 1000) return this._vp;
      this._vp = $(SEL.scrollViewport);
      this._vpAt = t;
      return this._vp;
    },

    /** Cached safe vertical band (ms-TTL). Massive win: no getComputedStyle in rAF. */
    safeZone(force = false) {
      const t = now();
      if (!force && this._zone && t - this._zoneAt < 220) return this._zone;
      const prev = this._zone;
      this._zone = this.getSafeZone();
      this._zoneAt = t;
      // notify only on meaningful change (debounced inside)
      if (!prev || Math.abs(prev.top - this._zone.top) > 1 || Math.abs(prev.bottom - this._zone.bottom) > 1) {
        bus.emit('zone:change', this._zone);
      }
      return this._zone;
    },

    invalidateZone() { this._zoneAt = 0; this._vpAt = 0; },

    /**
     * ═══ COMPOSER RESOLVER (v1.4.2) ═══════════════════════════════════════
     * v1.4.x picked "the first editable inside a form" and could land on a
     * hidden helper textarea (editors often keep one) or on a search box.
     * The text then went somewhere invisible → "it never appears in the box".
     *
     * Now every candidate is SCORED: visible, big, low on screen, inside the
     * form that owns the send button, phrasal placeholder, focused, editable.
     * When nothing is measurable (pre-paint / odd engines) we fall back to the
     * unweighted pool so the resolver can never return null on a real page.
     */
    composerCandidates() {
      const sel = [
        'form textarea', 'form [contenteditable="true"]', 'form [contenteditable="plaintext-only"]',
        '[role="textbox"]', '[contenteditable="true"]', '[contenteditable="plaintext-only"]',
        'textarea', 'input[type="text"]',
      ].join(', ');
      let nodes = [];
      try { nodes = [...document.querySelectorAll(sel)]; } catch (_) { nodes = []; }

      const out = [];
      for (const n of nodes) {
        if (!n || !n.isConnected) continue;
        if (n.closest('#au-root')) continue;
        if (n.disabled || n.readOnly) continue;
        const ceAttr = (n.getAttribute('contenteditable') || '').toLowerCase();
        const richEditable = !!n.isContentEditable || ceAttr === '' && n.hasAttribute('contenteditable') ||
          ceAttr === 'true' || ceAttr === 'plaintext-only';
        const editable = richEditable || n.tagName === 'TEXTAREA' || n.tagName === 'INPUT';
        if (!editable) continue;

        let r = { width: 0, height: 0, bottom: 0 };
        let cs = { display: 'block', visibility: 'visible', opacity: '1' };
        try { r = n.getBoundingClientRect(); cs = getComputedStyle(n); } catch (_) {}
        if (cs.display === 'none' || cs.visibility === 'hidden' || (cs.opacity !== '' && +cs.opacity === 0)) continue;

        const visible = r.width > 60 && r.height > 14;
        const form = n.closest('form');
        const ph = `${n.getAttribute('placeholder') || ''} ${n.getAttribute('aria-label') || ''} ${n.getAttribute('data-placeholder') || ''}`.toLowerCase();

        let score = 0;
        if (visible) score += 120;                                  // real, on-screen field wins
        if (form && form.querySelector('button[type="submit"], [aria-label*="Send"], [aria-label*="ارسال"]')) score += 90;
        else if (form) score += 30;
        if (r.width) score += Math.min(r.width / 25, 36);
        if (r.bottom) score += Math.max(0, 30 * (r.bottom / (innerHeight || 800)));
        if (/ask|message|send|prompt|question|reply|پیام|بپرس|سوال|بنویس/.test(ph)) score += 55;
        if (n.isContentEditable) score += 28;                        // modern rich editor
        if (n === document.activeElement) score += 45;
        if (n.tagName === 'INPUT') score -= 15;                      // usually search
        if (r.width && r.width < 120) score -= 40;                   // tiny box
        out.push({ node: n, score, visible, rect: r });
      }
      out.sort((a, b) => b.score - a.score);
      return out;
    },

    getComposer() {
      try {
        const list = this.composerCandidates();
        if (!list.length) return null;
        // no measurable layout (jsdom / not painted yet): keep the highest score
        const anyVisible = list.some((c) => c.visible);
        return (anyVisible ? list.find((c) => c.visible) || list[0] : list[0]).node;
      } catch (_) { return null; }
    },

    /** Human-readable diagnosis for the console / bug reports. */
    composerDebug() {
      const list = this.composerCandidates().slice(0, 8).map((c) => ({
        tag: c.node.tagName,
        editable: !!c.node.isContentEditable || c.node.hasAttribute('contenteditable') || c.node.tagName === 'TEXTAREA',
        visible: c.visible,
        score: Math.round(c.score),
        w: Math.round(c.rect.width), h: Math.round(c.rect.height),
        ph: (c.node.getAttribute('placeholder') || '').slice(0, 28),
        cls: String(c.node.className || '').slice(0, 40),
      }));
      return {
        picked: (() => { const n = this.getComposer(); return n ? `${n.tagName}.${String(n.className).slice(0, 30)}` : null; })(),
        focused: document.activeElement ? document.activeElement.tagName : null,
        candidates: list,
      };
    },

    // composer engine (defined at module scope below the kit)
    writeComposer(node, text, opts) { return writeComposer(node, text, opts); },
    awaitComposer(timeout) { return awaitComposer(timeout); },
    normText(t) { return normText(t); },

    getComposerBar() {
      const form = $(SEL.composerForm);
      if (!form) return null;
      const submit = form.querySelector('button[type="submit"]');
      return submit?.closest('.flex.items-center') || form.querySelector('.flex.items-center') || form;
    },

    /** Safe vertical band between site header and composer. */
    getSafeZone() {
      let top = 8, bottom = innerHeight - 8;
      const vp = this.getScrollViewport();
      if (vp) {
        const r = vp.getBoundingClientRect();
        top = Math.max(top, r.top);
        bottom = Math.min(bottom, r.bottom);
      }
      const form = $('form');
      const bar = form?.closest('.border-border-faint') || form || $('.relative.flex.flex-col.items-center.pb-6');
      if (bar) {
        const r = bar.getBoundingClientRect();
        if (r.height > 20) bottom = Math.min(bottom, r.top);
      }
      return { top, bottom };
    },

    findCodeHeader(block) {
      return block.querySelector(SEL.codeHeader) || block.firstElementChild;
    },

    findCodeContainer(block, header) {
      const direct = block.querySelector(SEL.codeContainer);
      if (direct && direct.querySelector('pre, code')) return direct;
      const pre = block.querySelector('pre');
      if (pre) {
        // prefer the immediate wrapper (real Arena: .code-block_container__*) — never the <pre> if avoidable
        const par = pre.parentElement;
        return (par && par !== block) ? par : pre;
      }
      if (header?.nextElementSibling) return header.nextElementSibling;
      return null;
    },

    codeText(block) {
      const code = block.querySelector('pre code') || block.querySelector('pre');
      return code?.textContent || '';
    },

    isNativeCopyButton(btn) {
      if (!btn) return false;
      for (const p of btn.querySelectorAll('path')) {
        const d = p.getAttribute('d') || '';
        if (d.includes(SEL.nativeCopyIconPath)) return true;
      }
      // fallback: svg count heuristic (two overlapping rects)
      return /copy/i.test(btn.getAttribute('aria-label') || btn.title || '');
    },

    findNativeCopy(rootEl) {
      for (const btn of rootEl.querySelectorAll('button')) {
        if (btn.closest('[data-code-block="true"]')) continue;
        if (this.isNativeCopyButton(btn)) return btn;
      }
      return null;
    },

    isAIMessage(n) {
      if (!(n instanceof HTMLElement) || n.tagName !== 'DIV') return false;
      if (n.closest('.au-outline')) return false;
      return n.classList.contains('bg-surface-primary') &&
        !!n.querySelector('.no-scrollbar .prose, .sticky .font-mono, .sticky.top-0');
    },

    isUserMessage(n) {
      if (!(n instanceof HTMLElement) || n.tagName !== 'DIV') return false;
      if (n.classList.contains('au-outline')) return false;
      return n.classList.contains('self-end') &&
        !!(n.querySelector('.bg-surface-raised') || n.querySelector('.bg-surface-secondary'));
    },

    inCarousel(n) {
      return !!n.closest('[role="region"][aria-roledescription="carousel"], [role="group"][aria-roledescription="slide"]');
    },

    isMaximizedDialogOpen() {
      return !!document.querySelector('[data-vaul-drawer][data-state="open"]');
    },

    async copyText(text) {
      try {
        if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
      } catch (_) {}
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        return true;
      } catch (_) { return false; }
    },

    scrollToBottom(el) {
      if (!el) return;
      el.scrollTop = el.scrollHeight;
    },

    scrollToTop(el) {
      if (!el) return;
      el.scrollTop = 0;
    },
  };

  // ═══════════════════════════════════════════════════════════════════════
  // 7.1 · BLOCK KIT — code blocks registry + per-block floating rail
  // ═══════════════════════════════════════════════════════════════════════
  const blockKit = {
    map: new Map(),   // block -> {header, container, rail, foldBtn, copyBtn, collapsed, hover}

    ensureBlock(block) {
      let s = this.map.get(block);
      if (s) {
        // re-resolve container if React re-rendered
        if (!s.container || !block.contains(s.container)) {
          const c = kit.findCodeContainer(block, s.header);
          if (c) {
            s.container = c;
            if (s.rail) c.appendChild(s.rail);
            this.styleContainer(c);
          }
        } else if (s.rail && !s.container.contains(s.rail)) {
          // React re-rendered the container contents — re-adopt our rail
          s.container.appendChild(s.rail);
          this.styleContainer(s.container);
        }
        return s;
      }
      const header = kit.findCodeHeader(block);
      let container = kit.findCodeContainer(block, header);
      if (!header || !container) return null;

      this.styleContainer(container);
      block.classList.add('au-host');

      s = { header, container, rail: null, foldBtn: null, copyBtn: null, collapsed: false };
      this.map.set(block, s);

      // rail
      const rail = elx('div', 'au-rail');
      rail.setAttribute('role', 'group');
      rail.setAttribute('aria-label', 'Code block tools');

      const foldBtn = elx('button', 'au-rail-btn');
      foldBtn.innerHTML = icon('chevUp', 14, 2.2);
      foldBtn.title = 'جمع/باز کردن این کد';
      foldBtn.addEventListener('click', (e) => { e.stopPropagation(); collapseMod.toggleBlock(block); });
      rail.appendChild(foldBtn);
      s.foldBtn = foldBtn;

      const copyBtn = elx('button', 'au-rail-btn');
      copyBtn.innerHTML = icon('copy', 13, 2);
      copyBtn.title = 'کپی کد (قابل درگ به بیرون)';
      copyBtn.setAttribute('draggable', 'true');
      copyBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const ok = await kit.copyText(kit.codeText(block));
        if (ok) {
          copyBtn.dataset.copied = '1';
          copyBtn.innerHTML = icon('check', 13, 2.4);
          setTimeout(() => { copyBtn.dataset.copied = ''; copyBtn.innerHTML = icon('copy', 13, 2); }, 1400);
        }
        toast(ok ? 'کد کپی شد' : 'کپی نشد', ok ? 'success' : 'error', 1400);
      });
      copyBtn.addEventListener('dragstart', (e) => {
        const text = kit.codeText(block);
        if (!text) return e.preventDefault();
        e.dataTransfer.setData('text/plain', text);
        e.dataTransfer.effectAllowed = 'copyMove';
        this._dragImage(e, text);
      });
      rail.appendChild(copyBtn);
      s.copyBtn = copyBtn;
      container.appendChild(rail);
      s.rail = rail;

      return s;
    },

    _dragImage(e, text) {
      const g = elx('div');
      g.textContent = '⧉ ' + (text.length > 56 ? text.slice(0, 53) + '…' : text);
      g.style.cssText = 'position:fixed;left:-9999px;top:-9999px;padding:8px 12px;background:#0c0e13;color:#fff;border-radius:8px;font:12px system-ui;max-width:320px;white-space:nowrap;overflow:hidden;box-shadow:0 6px 18px rgba(0,0,0,.4)';
      document.body.appendChild(g);
      try { e.dataTransfer.setDragImage(g, 12, 12); } catch (_) {}
      setTimeout(() => g.remove(), 0);
    },

    styleContainer(c) {
      try {
        const pos = getComputedStyle(c).position;
        if (!pos || pos === 'static') c.style.position = 'relative';
      } catch (_) { c.style.position = c.style.position || 'relative'; }
    },

    applyFoldVisibility(block, s) {
      const wantFold = moduleEnabled('collapse') && settings.collapseShowFooter;
      const wantCopy = moduleEnabled('copy') && settings.copyCodeColumn;
      // idempotent: only touch the DOM when the value actually changed
      if (s._vFold !== wantFold) { s._vFold = wantFold; if (s.foldBtn) s.foldBtn.style.display = wantFold ? '' : 'none'; }
      if (s._vCopy !== wantCopy) { s._vCopy = wantCopy; if (s.copyBtn) s.copyBtn.style.display = wantCopy ? '' : 'none'; }
      const railWant = (wantFold || wantCopy) ? '' : 'none';
      if (s.rail && s.rail.style.display !== railWant) s.rail.style.display = railWant;
      const ico = s.collapsed ? 'chevDown' : 'chevUp';
      if (s.foldBtn && s._ico !== ico) { s._ico = ico; s.foldBtn.innerHTML = icon(ico, 14, 2.2); }
    },

    /**
     * Positions rails for visible code blocks.
     * TWO-PHASE: read all rects first, then write — avoids layout thrashing.
     * Cached writes make repeated frames ~free.
     */
    positionRails() {
      if (!this.map.size) return;
      const zone = kit.safeZone();
      const reads = [];
      for (const [block, s] of this.map) {
        if (!block.isConnected) { this.cleanup(block); continue; }
        if (!s.rail || s.rail.style.display === 'none') { reads.push([s, null]); continue; }
        reads.push([s, s.container.getBoundingClientRect()]);
      }
      for (const [s, r] of reads) {
        if (!s.rail) continue;
        if (!r) continue;
        const visible = r.bottom > zone.top && r.top < zone.bottom;
        const wantVis = visible ? '' : 'hidden';
        if (s._vis !== wantVis) { s._vis = wantVis; s.rail.style.visibility = wantVis; }
        if (!visible) continue;
        const top = Math.round(clamp(zone.top - r.top + 8, 8, Math.max(8, r.height - 76)));
        if (s._top !== top) { s._top = top; s.rail.style.top = `${top}px`; }
      }
    },

    cleanup(block) {
      const s = this.map.get(block);
      s?.rail?.remove();
      this.map.delete(block);
    },

    /** Incremental: only blocks we have never seen (dataset marker, O(new)). */
    scanNew() {
      let n = 0;
      for (const block of $$(SEL.codeBlock + ':not([data-au-seen])')) {
        block.dataset.auSeen = '1';
        const s = this.ensureBlock(block);
        if (s) { this.applyFoldVisibility(block, s); n++; }
      }
      return n;
    },

    /** Full reconcile — AT MOST every 6s, and only for blocks still valid. */
    refreshAll(force = false) {
      const t = Date.now();
      if (!force && t - (this._lastFullScan || 0) < 6000) return this.scanNew();
      this._lastFullScan = t;
      let n = 0;
      for (const block of $$(SEL.codeBlock)) {
        const s = this.ensureBlock(block);
        if (s) { this.applyFoldVisibility(block, s); n++; }
      }
      return n;
    },
  };

  // ═══════════════════════════════════════════════════════════════════════
  // 7.2 · MARKDOWN HELPER (for message drag/drop & raw copy)
  // ═══════════════════════════════════════════════════════════════════════
  function htmlToMarkdown(root) {
    if (!root) return '';
    const walk = (node) => {
      if (node.nodeType === 3) return node.textContent;
      if (node.nodeType !== 1) return '';
      const tag = node.tagName.toLowerCase();
      const kids = () => Array.from(node.childNodes).map(walk).join('');
      switch (tag) {
        case 'br': return '\n';
        case 'p': return kids() + '\n\n';
        case 'h1': return '# ' + kids().trim() + '\n\n';
        case 'h2': return '## ' + kids().trim() + '\n\n';
        case 'h3': return '### ' + kids().trim() + '\n\n';
        case 'h4': case 'h5': case 'h6': return '#### ' + kids().trim() + '\n\n';
        case 'strong': case 'b': return '**' + kids() + '**';
        case 'em': case 'i': return '*' + kids() + '*';
        case 'del': case 's': return '~~' + kids() + '~~';
        case 'code':
          if (node.closest('pre')) return kids();
          return '`' + kids() + '`';
        case 'pre': {
          const code = node.querySelector('code');
          const lang = (code?.className?.match(/language-([\w+-]+)/) || [])[1] || '';
          const text = node.querySelector('.line') ? $$('.line', node).map((l) => l.textContent).join('\n') : node.textContent;
          return '```' + lang + '\n' + text.replace(/\n+$/, '') + '\n```\n\n';
        }
        case 'a': return '[' + kids() + '](' + (node.getAttribute('href') || '') + ')';
        case 'img': return '![' + (node.getAttribute('alt') || '') + '](' + (node.getAttribute('src') || '') + ')';
        case 'li': {
          const parent = node.parentElement;
          if (parent && parent.tagName.toLowerCase() === 'ol') {
            const i = Array.from(parent.children).indexOf(node) + 1;
            return i + '. ' + kids().trim() + '\n';
          }
          return '- ' + kids().trim() + '\n';
        }
        case 'ul': case 'ol': return kids() + '\n';
        case 'blockquote': return kids().trim().split('\n').map((l) => '> ' + l).join('\n') + '\n\n';
        case 'hr': return '\n---\n\n';
        case 'table': {
          const rows = Array.from(node.querySelectorAll('tr'));
          if (!rows.length) return '';
          let md = '';
          rows.forEach((tr, idx) => {
            const cells = Array.from(tr.querySelectorAll('th,td')).map((c) => c.textContent.trim());
            md += '| ' + cells.join(' | ') + ' |\n';
            if (idx === 0) md += '| ' + cells.map(() => '---').join(' | ') + ' |\n';
          });
          return md + '\n';
        }
        default: return kids();
      }
    };
    return walk(root).replace(/\n{3,}/g, '\n\n').trim();
  }

  function messageText(n, isUser) {
    const sel = isUser ? '.bg-surface-raised .prose, .bg-surface-secondary .prose' : '.no-scrollbar .prose';
    const prose = n.querySelector(sel) || n;
    return prose.textContent.trim();
  }
  function messageMarkdown(n, isUser) {
    const sel = isUser ? '.bg-surface-raised .prose, .bg-surface-secondary .prose' : '.no-scrollbar .prose';
    return htmlToMarkdown(n.querySelector(sel) || n);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 8 · MODULE: COLLAPSE — collapsible code blocks
  // ═══════════════════════════════════════════════════════════════════════
  const collapseMod = defineModule('collapse', (() => {
    const count = () => blockKit.map.size;
    const collapsedCount = () => Array.from(blockKit.map.values()).filter((s) => s.collapsed).length;

    function scrollAnchor() {
      const vp = kit.getScrollViewport();
      if (!vp) return null;
      const vr = vp.getBoundingClientRect();
      const candidates = $$('.au-code-header-fold, .prose > p');
      let best = null, bestD = Infinity;
      for (const n of candidates) {
        const r = n.getBoundingClientRect();
        if (r.bottom < vr.top || r.top > vr.bottom) continue;
        const d = Math.abs(r.top - vr.top);
        if (d < bestD) { bestD = d; best = n; }
      }
      return best ? { el: best, top: best.getBoundingClientRect().top } : null;
    }
    function restoreAnchor(a) {
      if (!a || !a.el?.isConnected) return;
      const vp = kit.getScrollViewport();
      const delta = a.el.getBoundingClientRect().top - a.top;
      if (Math.abs(delta) > 1 && vp) vp.scrollTop += delta;
      else if (Math.abs(delta) > 1) window.scrollBy(0, delta);
    }

    function setCollapsed(block, val, { silent = false } = {}) {
      const s = blockKit.map.get(block);
      if (!s) return;
      if (val === s.collapsed) return;
      s.collapsed = val;
      s.container.classList.toggle('au-collapsed-container', val);
      s.header.classList.toggle('au-header-collapsed', val);
      const hint = s.header.querySelector('.au-fold-hint');
      if (hint) hint.innerHTML = val ? `${icon('chevDown', 11, 2.4)} باز کردن کد` : `${icon('chevUp', 11, 2.4)} جمع کردن کد`;
      blockKit.applyFoldVisibility(block, s);
      if (!silent) bus.emit('collapse:changed');
    }

    function collapseAll() {
      const blocks = [...blockKit.map.keys()].filter((b) => {
        const s = blockKit.map.get(b);
        return s && !s.collapsed && b.isConnected;
      });
      if (!blocks.length) { toast('کدی برای جمع کردن نیست', 'info', 1500); return; }
      const a = scrollAnchor();
      blocks.forEach((b) => setCollapsed(b, true, { silent: true }));
      restoreAnchor(a);
      bus.emit('collapse:changed');
      toast(`${blocks.length} بلاک کد جمع شد`, 'success', 1600);
    }

    function expandAll() {
      const blocks = [...blockKit.map.keys()].filter((b) => blockKit.map.get(b)?.collapsed && b.isConnected);
      if (!blocks.length) { toast('همه‌ی کدها باز هستند', 'info', 1500); return; }
      const a = scrollAnchor();
      blocks.forEach((b) => setCollapsed(b, false, { silent: true }));
      restoreAnchor(a);
      bus.emit('collapse:changed');
      toast(`${blocks.length} بلاک کد باز شد`, 'success', 1600);
    }

    function toggleBlock(block) {
      const s = blockKit.map.get(block);
      if (!s) return;
      // anchor on this header so collapsing tall code doesn't jump the page
      const vp = kit.getScrollViewport();
      const before = s.header.getBoundingClientRect().top;
      setCollapsed(block, !s.collapsed);
      const after = s.header.getBoundingClientRect().top;
      const delta = after - before;
      if (Math.abs(delta) > 1) {
        if (vp) vp.scrollTop += delta; else window.scrollBy(0, delta);
      }
      if (s.collapsed && kit.getScrollViewport()) {
        const vr = kit.getScrollViewport().getBoundingClientRect();
        const hr = s.header.getBoundingClientRect();
        if (hr.bottom < vr.top || hr.top > vr.bottom) s.header.scrollIntoView({ block: 'center' });
      }
    }

    function bindHeaderClick(block, s) {
      if (s.header.dataset.auBound) return;
      s.header.dataset.auBound = '1';
      s.header.classList.add('au-code-header-fold');
      s.header.style.position = s.header.style.position || 'relative';
      const hint = elx('div', 'au-fold-hint');
      hint.innerHTML = `${icon('chevUp', 11, 2.4)} جمع کردن کد`;
      s.header.appendChild(hint);
      s.header.addEventListener('click', (e) => {
        // don't hijack real controls inside the header (copy, language picker …)
        const hit = e.target.closest('button, a[href], input, select, [data-fcb-header-btn]');
        if (hit && hit !== s.header) return;
        e.preventDefault();
        e.stopPropagation();
        toggleBlock(block);
      });
      s.header.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleBlock(block); }
      });
      s.header.setAttribute('tabindex', '0');
      s.header.setAttribute('role', 'button');
      s.header.setAttribute('aria-expanded', 'true');
    }

    function scan(incremental = true) {
      if (!moduleEnabled('collapse') && !(settings.copy && settings.copyCodeColumn)) return;
      // map-only iteration = no document query, no getComputedStyle per block
      const blocks = incremental
        ? $$(SEL.codeBlock + ':not([data-au-seen])')
        : [...blockKit.map.keys()].filter((b) => b.isConnected);
      for (const block of blocks) {
        block.dataset.auSeen = '1';
        const s = blockKit.ensureBlock(block);
        if (!s) continue;
        if (moduleEnabled('collapse')) {
          bindHeaderClick(block, s);
          // auto-collapse blocks that appear after the feature is on
          if (settings.autoCollapse && !s.collapsed && !s.seen) setCollapsed(block, true, { silent: true });
        }
        s.seen = true;
        blockKit.applyFoldVisibility(block, s);
        const hint = s.header.querySelector('.au-fold-hint');
        if (hint) {
          const want = settings.collapseHints ? '' : 'none';
          if (hint.style.display !== want) hint.style.display = want;
        }
        if (s.header.dataset.auBound) {
          const ae = String(!s.collapsed);
          if (s.header.getAttribute('aria-expanded') !== ae) s.header.setAttribute('aria-expanded', ae);
        }
      }
    }

    // when collapse module disabled → unfold everything
    function unfoldAllIfDisabled() {
      if (moduleEnabled('collapse')) return;
      for (const block of [...blockKit.map.keys()]) setCollapsed(block, false, { silent: true });
    }

    return {
      init() { scan(); },
      onSettle() { unfoldAllIfDisabled(); scan(); },
      onFrame() {
        // rails don't need 60fps: time-gate to ~20fps (huge CPU saver on long chats)
        const t = now();
        if (t - (state._railsAt || 0) < 48) return;
        state._railsAt = t;
        blockKit.positionRails();
      },
      onSettings() { unfoldAllIfDisabled(); scan(); },
      actions: { collapseAll, expandAll, toggleBlock, setCollapsed },
      status: () => `${collapsedCount()}/${count()}`,
      dot: () => (settings.autoCollapse ? 'on' : null),
    };
  })());

  // widget
  addWidget({
    id: 'collapse', icon: 'fold', label: 'کدها', tooltip: 'جمع‌کردن کدها', weight: 20,
    dot: () => (settings.autoCollapse ? 'on' : null),
    build(mm) {
      mm.addTitle('fold', 'بلاک‌های کد', `${blockKit.map.size} بلاک`);
      mm.addSection('عملیات');
      mm.addItem({ icon: 'collapseAll', title: 'جمع کردن همه', desc: 'یکی‌یکی هم با کلیک روی هدر هر کد', kbd: `${ALT}+C`, run: () => collapseMod.actions.collapseAll() });
      mm.addItem({ icon: 'expandAll', title: 'باز کردن همه', kbd: `${ALT}+X`, run: () => collapseMod.actions.expandAll() });
      mm.addSection('رفتار');
      mm.addItem({
        icon: 'fold', title: 'جمع‌کردن خودکار کدهای جدید', switch: true, on: settings.autoCollapse, keepOpen: true,
        run: () => { setSetting('autoCollapse', !settings.autoCollapse); if (settings.autoCollapse) collapseMod.actions.collapseAll(); },
      });
      mm.addItem({ icon: 'eye', title: 'راهنمای شناور روی هدرها', switch: true, on: settings.collapseHints, keepOpen: true,
        run: () => setSetting('collapseHints', !settings.collapseHints) });
      mm.addItem({ icon: 'minus', title: 'ریل کنار هر بلاک (جمع/کپی)', switch: true, on: settings.collapseShowFooter, keepOpen: true,
        run: () => { setSetting('collapseShowFooter', !settings.collapseShowFooter); blockKit.refreshAll(); } });
    },
  });

  hotkey('alt+c', () => collapseMod.actions.collapseAll());
  hotkey('alt+x', () => collapseMod.actions.expandAll());

  // ═══════════════════════════════════════════════════════════════════════
  // 9 · MODULE: COPY — floating copy chips for messages (+ code rails)
  // ═══════════════════════════════════════════════════════════════════════
  const copyMod = defineModule('copy', (() => {
    const chips = new Map(); // messageEl -> {chip, isUser, target}

    function ensureChip(msgEl, isUser) {
      if (chips.has(msgEl)) return chips.get(msgEl);

      const chip = elx('button', 'au-chip au-hit');
      chip.dataset.kind = isUser ? 'user' : 'ai';
      chip.innerHTML = icon(isUser ? 'userCopy' : 'aiCopy', 16);
      chip.title = isUser ? 'کپی پیام کاربر (کلیک) — درگ = مارک‌داون' : 'کپی پاسخ (کلیک) — درگ = مارک‌داون';
      chip.setAttribute('draggable', 'true');
      ensureRoot().appendChild(chip);

      const data = { chip, isUser, target: msgEl };
      chips.set(msgEl, data);

      chip.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (data._dragging) return;
        const native = kit.findNativeCopy(msgEl);
        if (native) { native.click(); flash(); return; }
        const md = messageMarkdown(msgEl, isUser);
        const ok = await kit.copyText(md || messageText(msgEl, isUser));
        if (ok) flash(); else toast('کپی نشد', 'error');
      });
      function flash() {
        chip.dataset.ok = '1';
        chip.innerHTML = icon('check2', 16, 2.6);
        setTimeout(() => { chip.dataset.ok = ''; chip.innerHTML = icon(isUser ? 'userCopy' : 'aiCopy', 16); }, 1300);
      }
      chip.addEventListener('dragstart', (e) => {
        data._dragging = true;
        const md = messageMarkdown(msgEl, isUser) || messageText(msgEl, isUser);
        if (!md) return e.preventDefault();
        e.dataTransfer.setData('text/plain', md);
        e.dataTransfer.effectAllowed = 'copyMove';
        blockKit._dragImage(e, md);
        setTimeout(() => { data._dragging = false; }, 120);
      });
      return data;
    }

    function positionChip(data, zone) {
      const { chip, target, isUser } = data;
      if (!target.isConnected) { chip.remove(); chips.delete(target); return; }
      if (kit.isMaximizedDialogOpen()) { setChipOn(data, false); return; }
      const r = target.getBoundingClientRect();
      const top = Math.max(r.top, zone.top);
      const bottom = Math.min(r.bottom, zone.bottom);
      const size = 34, pad = 8;
      if (bottom - top < size + pad * 2) { setChipOn(data, false); return; }

      const fitsSide = isUser
        ? r.left - size - 10 > pad
        : r.right + size + 10 < innerWidth - pad;
      let x = isUser ? r.left - size - 10 : r.right + 10;
      if (!fitsSide) {
        x = isUser ? Math.max(pad, r.left + 8) : Math.min(innerWidth - size - pad, r.right - size - 8);
      }
      const y = clamp(top + (bottom - top) / 2 - size / 2, zone.top + pad, zone.bottom - size - pad);
      const nx = Math.round(clamp(x, pad, innerWidth - size - pad));
      const ny = Math.round(y);
      // cached writes → ~free on repeated frames
      if (data._x !== nx) { data._x = nx; chip.style.left = `${nx}px`; }
      if (data._y !== ny) { data._y = ny; chip.style.top = `${ny}px`; }
      setChipOn(data, true);
    }
    function setChipOn(data, on) {
      if (data._on === on) return;
      data._on = on;
      data.chip.classList.toggle('au-on', on);
    }

    function scan() {
      if (!moduleEnabled('copy')) return;
      const ol = $('ol.flex-col-reverse');
      if (!ol) return;
      // user messages
      if (settings.copyUser) {
        for (const n of ol.querySelectorAll('.self-end')) if (kit.isUserMessage(n)) ensureChip(n, true);
      }
      // ai messages
      if (settings.copyAi) {
        for (const n of ol.querySelectorAll('.bg-surface-primary')) {
          if (!kit.isAIMessage(n)) continue;
          if (kit.inCarousel(n) && !settings.copyAiCarousel) continue;
          ensureChip(n, false);
        }
        for (const n of ol.querySelectorAll('[role="group"][aria-roledescription="slide"] > .bg-surface-primary')) {
          if (!kit.isAIMessage(n)) continue;
          if (!settings.copyAiCarousel) continue;
          ensureChip(n, false);
        }
      }
      // cleanup detached + disabled types
      for (const [node, data] of chips) {
        const disabled = (data.isUser && !settings.copyUser) || (!data.isUser && !settings.copyAi);
        if (!node.isConnected || disabled) { data.chip.remove(); chips.delete(node); }
      }
    }

    let lastUpdate = 0;
    function update() {
      if (!chips.size) return;
      // time-gate: chips don't need 60fps (5× cheaper on long chats)
      const t = now();
      const gate = chips.size > 80 ? 220 : 90;
      if (t - lastUpdate < gate) return;
      lastUpdate = t;
      const zone = kit.safeZone();     // one read for all chips
      for (const data of chips.values()) positionChip(data, zone);
    }

    return {
      init() { scan(); },
      onSettle() { scan(); },
      onFrame() { update(); },
      onSettings() { scan(); if (!moduleEnabled('copy')) { chips.forEach((c) => c.chip.remove()); chips.clear(); } },
      status: () => String(chips.size),
      dot: () => (settings.copy ? null : null),
    };
  })());

  addWidget({
    id: 'copy', icon: 'copies', label: 'کپی', tooltip: 'کپی سریع کد و پیام', weight: 30,
    build(mm) {
      mm.addTitle('copies', 'کپی هوشمند', `${docsCount()} آیتم`);
      mm.addSection('نمایش');
      mm.addItem({ icon: 'codeCopy', title: 'دکمه‌ی کپی کنار کدها', switch: true, on: settings.copyCodeColumn, keepOpen: true,
        run: () => { setSetting('copyCodeColumn', !settings.copyCodeColumn); blockKit.refreshAll(); } });
      mm.addItem({ icon: 'userCopy', title: 'کپی پیام‌های کاربر', switch: true, on: settings.copyUser, keepOpen: true,
        run: () => { setSetting('copyUser', !settings.copyUser); copyMod.onSettings(); } });
      mm.addItem({ icon: 'aiCopy', title: 'کپی پاسخ‌های AI', switch: true, on: settings.copyAi, keepOpen: true,
        run: () => { setSetting('copyAi', !settings.copyAi); copyMod.onSettings(); } });
      mm.addItem({ icon: 'layers', title: 'در حالت مقایسه (بتل)', desc: 'در حالت کنار‌هم دکمه‌ها مخفی می‌مانند', switch: true, on: settings.copyAiCarousel, keepOpen: true,
        run: () => { setSetting('copyAiCarousel', !settings.copyAiCarousel); copyMod.onSettings(); } });
      mm.addSeparator();
      mm.addItem({ icon: 'clipboardList', title: 'کپی آخرین پاسخ AI', run: async () => {
        const list = $$('.bg-surface-primary').filter((n) => kit.isAIMessage(n));
        const last = list[list.length - 1];
        if (!last) return toast('پاسخی پیدا نشد', 'warn');
        const ok = await kit.copyText(messageMarkdown(last, false));
        toast(ok ? 'آخرین پاسخ کپی شد' : 'کپی نشد', ok ? 'success' : 'error');
      } });
      function docsCount() { return copyMod.status(); }
    },
  });

  // ═══════════════════════════════════════════════════════════════════════
  // 10 · MODULE: SCROLL — stick to bottom (port of Auto Scroll)
  // ═══════════════════════════════════════════════════════════════════════
  const scrollMod = defineModule('scroll', (() => {
    const st = {
      stick: true,
      raf: false,
      lastScrollAt: 0,
      lastMutationAt: 0,
      ignoreUntil: 0,
      cached: [],
      lastScan: 0,
      lastTouchY: null,
      lastUserScroll: 0,
      userPaused: false,
      rafAt: 0,
      bub: null,
    };

    const nearPx = () => settings.scrollNearPx || 90;

    function scrollingEl() { return document.scrollingElement || document.documentElement; }

    /**
     * A target only counts when it can actually scroll.
     * On arena.ai the document element usually CANNOT scroll (the chat pane
     * does) — treating it as a scroller made `dist()` return 0 → "already at
     * the bottom" → the pause was silently undone every second.
     */
    function isScrollable(el) {
      if (!el || !el.isConnected) return false;
      try {
        const dh = el.scrollHeight - el.clientHeight;
        if (!(dh > 40)) return false;
        if (el === document.documentElement || el === document.body) return true;
        const oy = getComputedStyle(el).overflowY;
        return oy === 'auto' || oy === 'scroll' || oy === 'overlay';
      } catch (_) { return false; }
    }

    function dist(el) {
      if (!isScrollable(el)) return Infinity;          // not a scroller → never "at bottom"
      return el.scrollHeight - el.clientHeight - el.scrollTop;
    }

    /**
     * Scroll targets — bounded discovery, cached 2.5 s, invalidated on settle.
     * ONLY genuinely scrollable nodes are ever returned.
     */
    function scan(force) {
      const t = Date.now();
      if (!force && st.cached.length && t - st.lastScan < 2500) return st.cached;
      st.lastScan = t;
      const set = new Set();

      const de = scrollingEl();
      if (isScrollable(de)) set.add(de);

      const vp = kit.getScrollViewport(true);
      if (isScrollable(vp)) set.add(vp);

      // bounded ancestor walk from the message list (≤14 levels)
      let n = $('ol.flex-col-reverse') || $('[data-code-block="true"]') || $('#chat-area');
      for (let i = 0; n && i < 14; i++, n = n.parentElement) {
        if (n === document.body || n === document.documentElement) break;
        if (isScrollable(n)) set.add(n);
      }

      // extra radix viewports (battle / side-by-side) — capped
      let extra = 0;
      for (const v of $$('[data-radix-scroll-area-viewport]')) {
        if (extra++ > 4) break;
        if (isScrollable(v)) set.add(v);
      }

      st.cached = [...set];
      return st.cached;
    }

    const atBottom = (el, tol = 4) => isScrollable(el) && el.scrollHeight - el.clientHeight - el.scrollTop <= tol;

    function alive(targets) {
      return (targets || []).filter(isScrollable);
    }

    /** All real scrollers, newest state. */
    function targets() {
      const all = [...scan(false), ...kit.getScrollViewport(true) ? [kit.getScrollViewport(true)] : []];
      const out = [];
      for (const el of all) if (isScrollable(el) && !out.includes(el)) out.push(el);
      return out;
    }

    function allToBottom(force) {
      if (!st.stick && !force) return;
      const t = Date.now();
      if (!force && t - st.lastScrollAt < 60) return;
      st.lastScrollAt = t;
      st.ignoreUntil = t + 650;
      for (const el of targets()) {
        try { if (!atBottom(el)) el.scrollTop = el.scrollHeight; } catch (_) {}
      }
    }

    function schedule() {
      st.lastMutationAt = Date.now();
      if (st.raf || !st.stick) return;
      st.raf = true;
      st.rafAt = Date.now();
      raf(() => {
        st.raf = false;
        st.rafAt = 0;
        try { allToBottom(false); }
        catch (e) { pushErr(e.message, 'scroll.tick'); }
      });
    }

    /** True only when a REAL scroller sits within the tolerance of its end. */
    function nearBottom() {
      const list = targets();
      if (!list.length) return false;                  // nothing scrollable → never "at bottom"
      return list.some((el) => dist(el) <= nearPx());
    }

    function setStick(v, { announce = false, byUser = false } = {}) {
      if (st.stick === v) {
        if (!v && byUser) st.userPaused = true;
        return;
      }
      st.stick = v;
      // v1.4.2: a pause is a USER decision. Nothing may undo it except the
      // user pressing End / clicking resume (that was the "keeps scrolling
      // down no matter how many times I stop it" bug).
      st.userPaused = !v;
      st.lastScan = 0;
      updateBubble();
      bus.emit('scroll:changed');
      // HUD is signature-guarded, so this is cheap
      if (st.stick) {
        HUD.refresh();
        allToBottom(true);
      } else {
        HUD.refresh();
        if (announce) toast('مکث شد — با End ادامه بده', 'warn', 1500);
      }
    }

    function updateBubble() {
      const show = moduleEnabled('scroll') && (!st.stick || st.userPaused);
      if (!show) { st.bub?.remove(); st.bub = null; return; }
      if (!st.bub || !st.bub.isConnected) {
        st.bub = elx('div', 'au-pausebub au-hit');
        st.bub.innerHTML = `${icon('pause', 13)} اسکرول متوقف شد — برای ادامه بزن`;
        st.bub.addEventListener('click', () => { setStick(true); allToBottom(true); });
        ensureRoot().appendChild(st.bub);
      }
    }

    const lastTop = new WeakMap();

    function bindEvents() {
      // Manual scroll detection — intentionally conservative:
      //  · our own programmatic scrolls can never unpin us (we only ever scroll DOWN,
      //    so an unpin requires the user to actually move UP)
      //  · a longer grace window absorbs slow frames on heavy pages
      window.addEventListener('scroll', (e) => {
        if (!moduleEnabled('scroll')) return;
        if (Date.now() < st.ignoreUntil) return;

        const tgt = (e.target && e.target.nodeType === 1 && e.target !== document.documentElement)
          ? e.target
          : scrollingEl();
        const top = tgt.scrollTop;
        const prev = lastTop.get(tgt);
        lastTop.set(tgt, top);

        st.lastUserScroll = Date.now();
        // genuine upward movement only (ignore tiny jitter & first observation)
        if (prev != null && top < prev - 6) {
          setStick(false, { announce: false, byUser: true });
          return;
        }
        // re-pin when the user lands at the bottom
        if (isScrollable(tgt) && dist(tgt) <= nearPx() && (!st.stick || st.userPaused)) {
          st.userPaused = false;
          setStick(true, { announce: false });
        }
      }, { capture: true, passive: true });

      window.addEventListener('wheel', (e) => {
        if (!moduleEnabled('scroll')) return;
        if (e.deltaY < -2) setStick(false, { announce: true, byUser: true });
      }, { capture: true, passive: true });

      window.addEventListener('keydown', (e) => {
        if (!moduleEnabled('scroll')) return;
        const typing = e.target?.closest?.('input, textarea, [contenteditable="true"]');
        if (e.altKey && (e.key === 's' || e.key === 'S')) { e.preventDefault(); setStick(!st.stick, { byUser: true }); if (st.stick) allToBottom(true); return; }
        if (typing) return;
        switch (e.key) {
          case 'ArrowUp': case 'PageUp': case 'Home': setStick(false, { announce: false, byUser: true }); break;
          case 'End': st.userPaused = false; setStick(true); allToBottom(true); break;
          case 'ArrowDown': case 'PageDown': setTimeout(() => { if (nearBottom()) setStick(true, { announce: false }); }, 90); break;
        }
      }, true);

      window.addEventListener('touchstart', (e) => { st.lastTouchY = e.touches?.[0]?.clientY ?? null; }, { capture: true, passive: true });
      window.addEventListener('touchmove', (e) => {
        if (st.lastTouchY == null || !e.touches?.length) return;
        const y = e.touches[0].clientY;
        if (y - st.lastTouchY > 12) setStick(false, { announce: false, byUser: true });
        st.lastTouchY = y;
      }, { capture: true, passive: true });
      window.addEventListener('touchend', () => { st.lastTouchY = null; setTimeout(() => { if (nearBottom()) setStick(true, { announce: false }); }, 140); }, { passive: true });
      window.addEventListener('resize', () => { if (st.stick) allToBottom(true); });

      // ── keep-alive + SELF-HEAL ──────────────────────────────────────────
      // Repairs three failure modes while costing ZERO layout reads on a quiet
      // page: a wedged rAF lock, a stale target cache, and "armed but behind".
      // It must NEVER resume after the user paused — that is their decision.
      setInterval(() => {
        if (!alive() || document.hidden || !moduleEnabled('scroll')) return;

        // (a) wedged frame: release the lock (pure timers, no DOM)
        if (st.raf && st.rafAt && Date.now() - st.rafAt > 2500) {
          st.raf = false; st.rafAt = 0;
          pushErr('scroll: released a stuck frame', 'scroll.watchdog');
        }

        // (b) stale targets — only when the page is quiet
        if (Date.now() - st.lastMutationAt > 3000 && st.cached.length &&
            !st.cached.some((el) => el && el.isConnected)) {
          st.lastScan = 0;
          st.cached = [];
        }

        // (c) armed and behind → push down (layout read ONLY while streaming)
        if (st.stick && !st.userPaused && Date.now() - st.lastMutationAt < 2500) {
          const list = targets();
          if (list.some((el) => dist(el) > 4)) allToBottom(true);
        }
      }, 900);
    }

    return {
      init() {
        bindEvents();
        st.stick = !!settings.scrollStartOn;
        updateBubble();
        if (st.stick) setTimeout(() => allToBottom(true), 400);
      },
      onSettle() {
        st.lastScan = 0;
        if (!st.userPaused) schedule();     // a paused user is never overridden
        updateBubble();
      },
      onSettings() { updateBubble(); if (!moduleEnabled('scroll')) { st.bub?.remove(); st.bub = null; } },
      actions: {
        toggle: () => { setStick(!st.stick, { byUser: true, announce: true }); if (st.stick) allToBottom(true); },
        bottom: () => { st.userPaused = false; setStick(true); allToBottom(true); },
        resume: () => { st.userPaused = false; setStick(true, { byUser: true }); allToBottom(true); },
        top: () => { setStick(false, { announce: false }); const vp = kit.getScrollViewport(); if (vp) vp.scrollTop = 0; else window.scrollTo(0, 0); },
        get stick() { return st.stick; },
      },
      status: () => (st.stick && !st.userPaused ? 'ON' : 'PAUSE'),
      dot: () => (st.stick && !st.userPaused ? 'on' : 'off'),
      get paused() { return st.userPaused; },
    };
  })());

  addWidget({
    id: 'scroll', icon: 'scroll', label: 'اسکرول', tooltip: 'اسکرول خودکار (چسبیدن به ته چت)', weight: 40,
    dot: () => scrollMod.dot(),
    build(mm) {
      mm.addTitle('scroll', 'اسکرول خودکار', scrollMod.actions.stick ? 'ON' : 'PAUSE');
      mm.addItem({
        icon: scrollMod.actions.stick ? 'pause' : 'arrowDown',
        title: scrollMod.actions.stick ? 'مکث (اسکرول را نگه دار)' : 'فعال‌سازی اسکرول خودکار',
        desc: 'مثل نگه‌داشتن کلید End هنگام استریم',
        kbd: `${ALT}+S`,
        run: () => scrollMod.actions.toggle(),
      });
      mm.addItem({ icon: 'arrowDown', title: 'رفتن به ته چت', run: () => scrollMod.actions.bottom() });
      mm.addItem({ icon: 'scroll', title: 'رفتن به بالای چت', run: () => scrollMod.actions.top() });
      mm.addSeparator();
      mm.addRange({
        title: 'حساسیت «ته بودن»', value: settings.scrollNearPx, min: 30, max: 260, step: 10,
        format: (v) => v + 'px',
        onInput: (v) => setSetting('scrollNearPx', v),
      });
      HUD.register('scroll', () => ({
        html: `${icon(scrollMod.actions.stick ? 'scroll' : 'pause', 13)}<span>${scrollMod.actions.stick ? 'اسکرول' : 'مکث'}</span>`,
        on: scrollMod.actions.stick,
        title: 'اسکرول خودکار — کلیک = تغییر',
        onClick: () => scrollMod.actions.toggle(),
      }));
    },
  });

  // ═══════════════════════════════════════════════════════════════════════
  // 11 · MODULE: PERF — DOM performance optimizer (port)
  // ═══════════════════════════════════════════════════════════════════════
  const perfMod = defineModule('perf', (() => {
    const st = { paused: false, hidden: 0, total: 0, flattened: 0, timer: null };
    const STYLE_ID = 'au-perf-style';

    function css() {
      const hide = settings.perfVisibleMessages + 1;
      let out = `ol.flex-col-reverse > div:nth-child(n+${hide + 1}), ol.flex-col-reverse > li:nth-child(n+${hide + 1}) { display:none !important; }`;
      if (settings.perfKillTransitions) {
        out += `
        *, *::before, *::after { transition-property: color, background-color, border-color, opacity, transform !important; transition-duration: 140ms !important; animation-duration: 0s !important; }
        [class*="transition-[max-height]"] { transition: none !important; }
        [class*="overflow-"], [class*="scroller"], [data-radix-scroll-area-viewport] { scroll-behavior: auto !important; }`;
      }
      if (settings.perfKillBlurs) {
        out += `
        [class*="backdrop-blur"], [style*="backdrop-filter"] { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }
        .bg-white\\/50 { background-color: rgba(255,255,255,.95) !important; }
        .bg-black\\/50 { background-color: rgba(0,0,0,.95) !important; }`;
      }
      if (settings.perfContainment) {
        out += `
        [data-radix-scroll-area-viewport] { contain: layout paint; }
        ol.flex-col-reverse > div { contain: content; }
        pre, code, [class*="prose"] { contain: content; }`;
      }
      return out;
    }

    let cssSig = '';
    function applyCSS() {
      let s = document.getElementById(STYLE_ID);
      if (!moduleEnabled('perf')) {
        s?.remove();
        cssSig = '';
        document.body.classList.remove('au-noblur');
        return;
      }
      // Heavy-page auto-guard: on big chats a live backdrop-filter re-blurs the
      // whole viewport on every paint. Above ~12k nodes we drop blurs regardless.
      let heavy = false;
      try { heavy = document.getElementsByTagName('*').length > 12000; } catch (_) {}
      const killBlur = !!settings.perfKillBlurs || heavy;

      const want = css();
      if (cssSig === want && s) { document.body.classList.toggle('au-noblur', killBlur); return; }
      cssSig = want;
      if (!s) { s = elx('style'); s.id = STYLE_ID; (document.head || document.documentElement).appendChild(s); }
      if (s.textContent !== want) s.textContent = want;
      document.body.classList.toggle('au-noblur', killBlur);
    }

    function container() { return $('ol.flex-col-reverse'); }
    function messages() {
      const c = container();
      if (!c) return [];
      return Array.from(c.children).filter((n) => (n.tagName === 'DIV' || n.tagName === 'LI') && !n.classList.contains('h-0'));
    }
    function flatten(msg) {
      if (!settings.perfFlatten) return 0;
      let n = 0;
      for (const code of msg.querySelectorAll('pre.shiki code:not([data-au-flat])')) {
        if (!code.children.length) continue;
        const lines = code.querySelectorAll('.line');
        const raw = lines.length ? Array.from(lines).map((l) => l.textContent).join('\n') : code.textContent;
        code.innerHTML = '';
        code.textContent = raw;
        code.dataset.auFlat = '1';
        n++;
      }
      return n;
    }

    function clean() {
      if (!moduleEnabled('perf') || !settings.perfAutoClean || st.paused) return;
      const msgs = messages();
      // skip when nothing changed (streaming re-fires settle constantly)
      if (st._sig === `${msgs.length}:${settings.perfVisibleMessages}:${settings.perfFlatten}`) return;
      st._sig = `${msgs.length}:${settings.perfVisibleMessages}:${settings.perfFlatten}`;
      st.total = msgs.length;
      if (msgs.length <= settings.perfVisibleMessages) {
        msgs.forEach((m) => (m.style.display = ''));
        st.hidden = 0;
        return;
      }
      let hidden = 0, flat = 0;
      msgs.forEach((m, i) => {
        if (i < settings.perfVisibleMessages) m.style.display = '';
        else {
          flat += flatten(m);
          m.style.display = 'none';
          hidden++;
        }
      });
      st.hidden = hidden;
      st.flattened += flat;
    }

    function showAll() {
      messages().forEach((m) => (m.style.display = ''));
      st.hidden = 0;
    }

    function schedule() {
      if (!moduleEnabled('perf')) return;
      clearTimeout(st.timer);
      st.timer = setTimeout(clean, 1000);
    }

    return {
      init() {
        applyCSS();
        if (moduleEnabled('perf')) { schedule(); setTimeout(clean, 600); setTimeout(clean, 2500); }
      },
      onSettle() { schedule(); },
      onSettings() { applyCSS(); if (!moduleEnabled('perf')) showAll(); else schedule(); },
      actions: {
        enable(v) {
          setSetting('perf', v);
          applyCSS();
          if (v) { setTimeout(clean, 300); toast('حالت سبک فعال شد', 'success'); }
          else { showAll(); toast('حالت سبک خاموش شد — همه پیام‌ها نمایان شد', 'info'); }
        },
        clean() { st.paused = false; clean(); },
        showAll() { st.paused = true; showAll(); },
        togglePause() { st.paused ? (st.paused = false, clean()) : (st.paused = true, showAll()); },
      },
      status: () => (moduleEnabled('perf') ? `${st.hidden}/${st.total}` : 'OFF'),
      dot: () => (moduleEnabled('perf') ? 'on' : null),
    };
  })());

  addWidget({
    id: 'perf', icon: 'bolt', label: 'سبک', tooltip: 'حالت سبک / بهینه‌سازی DOM', weight: 50,
    dot: () => perfMod.dot(),
    build(mm) {
      const on = moduleEnabled('perf');
      mm.addTitle('bolt', 'حالت سبک (DOM Optimizer)', on ? 'فعال' : 'خاموش');
      mm.addItem({
        icon: 'bolt', title: on ? 'خاموش کردن حالت سبک' : 'فعال‌سازی حالت سبک',
        desc: 'پنهان‌سازی پیام‌های قدیمی + حذف اسپن‌های Shiki',
        switch: true, on: on, keepOpen: true,
        run: () => perfMod.actions.enable(!on),
      });
      mm.addItem({ icon: 'eyeOff', title: 'پنهان‌سازی پیام‌های قدیمی', desc: `فقط ${settings.perfVisibleMessages} پیام آخر رندر می‌شوند`, switch: true, on: settings.perfAutoClean, keepOpen: true,
        run: () => setSetting('perfAutoClean', !settings.perfAutoClean) });
      mm.addItem({ icon: 'layers', title: 'فشرده‌سازی کدهای Shiki', desc: 'کاهش چشمگیر تعداد نودها', switch: true, on: settings.perfFlatten, keepOpen: true,
        run: () => setSetting('perfFlatten', !settings.perfFlatten) });
      mm.addItem({ icon: 'bolt', title: 'حذف ترنزیشن‌های سنگین', switch: true, on: settings.perfKillTransitions, keepOpen: true,
        run: () => { setSetting('perfKillTransitions', !settings.perfKillTransitions); perfMod.onSettings(); } });
      mm.addItem({ icon: 'eyeOff', title: 'حذف بلورهای GPU', switch: true, on: settings.perfKillBlurs, keepOpen: true,
        run: () => { setSetting('perfKillBlurs', !settings.perfKillBlurs); perfMod.onSettings(); } });
      mm.addRange({
        title: 'تعداد پیام‌های نمایان', value: settings.perfVisibleMessages, min: 2, max: 40, step: 1,
        format: (v) => v + ' پیام',
        onInput: (v) => { setSetting('perfVisibleMessages', v); perfMod.onSettings(); },
      });
      mm.addItem({ icon: 'broom', title: 'پاک‌سازی دستی همین حالا', run: () => perfMod.actions.clean() });
      mm.addItem({ icon: 'eye', title: 'نمایش همه‌ی پیام‌ها', run: () => perfMod.actions.showAll() });
      HUD.register('perf', () => {
        if (!moduleEnabled('perf')) return null;
        const ratio = perfMod.status();
        return {
          html: `${icon('bolt', 13)}<span class="au-mono">${ratio}</span>`,
          on: true,
          title: 'پیام‌های نمایان / کل — کلیک = پاک‌سازی',
          onClick: () => perfMod.actions.clean(),
        };
      });
    },
  });

  // ═══════════════════════════════════════════════════════════════════════
  // 12 · MODULE: FONT — Persian Segoe UI + independent sizing
  // ═══════════════════════════════════════════════════════════════════════
  const fontMod = defineModule('font', (() => {
    const FACE_ID = 'au-face';
    const STYLE_ID = 'au-font-style';
    const RANGE = 'U+0600-06FF,U+0750-077F,U+08A0-08FF,U+FB50-FDFF,U+FE70-FEFF,U+200C-200D';

    function captureSiteStack() {
      try {
        const stack = getComputedStyle(document.body).fontFamily;
        if (stack?.trim()) document.documentElement.style.setProperty('--au-site-stack', stack);
      } catch (_) {}
    }

    const sig = { face: '', enabled: null };

    function staticStyle() {
      // injected exactly once — NEVER rewritten (rewriting it restyles the whole page)
      if (document.getElementById(STYLE_ID)) return;
      const st = elx('style');
      st.id = STYLE_ID;
      st.textContent = `
        html { zoom: var(--au-zoom, 1); }
        body, body *:not(#au-root):not(#au-root *) {
          font-family: 'Arena Persian Segoe', var(--au-site-stack, system-ui, -apple-system, "Segoe UI", Roboto, Tahoma, sans-serif) !important;
        }
        body input, body textarea, body select, body button { font-family: inherit; }
      `;
      (document.head || document.documentElement).appendChild(st);
    }

    function faceRule(percent) {
      return `@font-face{
        font-family:'Arena Persian Segoe';
        src:local('Segoe UI Variable Text'),local('Segoe UI Variable'),local('Segoe UI'),local('Tahoma');
        font-weight:100 900;font-style:normal;
        unicode-range:${RANGE};
        size-adjust:${percent}%;
      }`;
    }

    function apply() {
      // ── disabled: strip everything once ────────────────────────────────
      if (!moduleEnabled('font')) {
        if (sig.enabled !== false) {
          sig.enabled = false;
          document.getElementById(FACE_ID)?.remove();
          document.getElementById(STYLE_ID)?.remove();
          document.documentElement.style.removeProperty('--au-zoom');
          document.documentElement.style.removeProperty('--au-fa');
          sig.face = '';
        }
        return;
      }
      sig.enabled = true;

      // ── static rules: once ─────────────────────────────────────────────
      staticStyle();

      // ── dynamic: zoom is a CSS var (no stylesheet invalidation) ────────
      const zoom = String(settings.fontZoom / 100);
      if (document.documentElement.style.getPropertyValue('--au-zoom') !== zoom) {
        document.documentElement.style.setProperty('--au-zoom', zoom);
      }

      // ── @font-face: only when size-adjust actually changed ─────────────
      const want = faceRule(settings.fontFaScale);
      if (sig.face === want) return;
      sig.face = want;
      let face = document.getElementById(FACE_ID);
      if (!face) {
        face = elx('style');
        face.id = FACE_ID;
        (document.head || document.documentElement).appendChild(face);
      }
      face.textContent = want;
    }

    function setFa(v) { setSetting('fontFaScale', clamp(Math.round(v), 80, 160)); apply(); }
    function setZoom(v) { setSetting('fontZoom', clamp(Math.round(v), 80, 160)); apply(); }
    function reset() { setSetting('fontFaScale', 100); setSetting('fontZoom', 100); apply(); toast('اندازه‌ها به ۱۰۰٪ برگشت', 'success'); }

    return {
      init() { apply(); setTimeout(captureSiteStack, 800); setTimeout(apply, 1200); },
      onSettle() { /* intentionally empty — apply() runs on settings change only */ },
      onSettings() { apply(); },
      actions: { setFa, setZoom, reset },
      status: () => `${settings.fontFaScale}/${settings.fontZoom}`,
      dot: () => (settings.fontFaScale !== 100 || settings.fontZoom !== 100 ? 'on' : null),
    };
  })());

  addWidget({
    id: 'font', icon: 'fontFa', label: 'فونت', tooltip: 'فونت فارسی Segoe UI + اندازه‌ها', weight: 60,
    dot: () => fontMod.dot(),
    build(mm) {
      mm.addTitle('fontFa', 'تایپوگرافی فارسی', settings.fontFaScale === 100 && settings.fontZoom === 100 ? 'پیش‌فرض' : 'سفارشی');
      mm.addRange({
        title: `اندازه فارسی (Segoe UI)`, value: settings.fontFaScale, min: 80, max: 160, step: 5,
        format: (v) => v + '٪',
        onInput: (v) => fontMod.actions.setFa(v),
      });
      mm.addRange({
        title: 'اندازه کلی / انگلیسی (زوم صفحه)', value: settings.fontZoom, min: 80, max: 160, step: 5,
        format: (v) => v + '٪',
        onInput: (v) => fontMod.actions.setZoom(v),
      });
      mm.addSeparator();
      mm.addItem({ icon: 'reset', title: 'ریست هر دو اندازه', kbd: `${ALT}+0`, run: () => fontMod.actions.reset() });
      mm.addItem({ icon: 'info', title: 'فارسی = Segoe UI ویندوز', desc: 'انگلیسی با فونت خود سایت می‌ماند', keepOpen: true });
    },
  });

  hotkey('alt+0', () => fontMod.actions.reset());

  // ═══════════════════════════════════════════════════════════════════════
  // 13 · MODULE: PROMPT — summary prompt button (port)
  // ═══════════════════════════════════════════════════════════════════════
  const promptMod = defineModule('prompt', (() => {
    // superseded by the verified engine (kit.writeComposer) — kept for callers
    function setEditorText(node, text) { return kit.writeComposer(node, text); }
    function editorText(node) {
      return node.tagName === 'TEXTAREA' || node.tagName === 'INPUT' ? node.value || '' : node.innerText || '';
    }
    function findComposer() {
      const custom = (settings.promptSelector || '').trim();
      if (custom) {
        try { const n = $$(custom).find((x) => x.getBoundingClientRect().width > 24); if (n) return n; } catch (_) {}
      }
      return kit.getComposer();
    }

    async function insert({ silent = false, text: override = null } = {}) {
      let raw = override != null ? override : (settings.promptText || '');
      // v1.4.2 — an empty prompt used to send the user into the settings tab and
      // nothing else happened. Now a sensible default is inserted so the button
      // always does something visible (and the user can edit it afterwards).
      if (!String(raw || '').trim()) {
        raw = settings.promptText = 'پاسخ را خلاصه، دقیق و به زبان فارسی بنویس و فقط نکات کلیدی را در چند بولت بیاور.';
        try { saveSettings({ promptText: raw }); } catch (_) {}
        toast('پرامپت خالی بود — متن پیش‌فرض درج شد', 'warn', 2600);
      }
      const text = expandTemplate(String(raw)).trim();

      const editor = await kit.awaitComposer(2000);
      if (!editor) {
        toast('کادر نوشتن پیدا نشد — گزارش در کنسول', 'error', 3000);
        pushErr('composer not found', 'prompt.insert');
        console.warn('[AU] composerDebug →', kit.composerDebug());
        return false;
      }

      const cur = editorText(editor).replace(/\s+$/, '');
      const combined = cur ? cur + '\n' + text : text;
      let res = await kit.writeComposer(editor, combined);

      // one more attempt after a real focus cycle (editors mount lazily)
      if (!res.ok) {
        try { editor.focus({ preventScroll: true }); } catch (_) {}
        await new Promise((r) => setTimeout(r, 220));
        res = await kit.writeComposer(editor, combined);
      }

      if (!res.ok) {
        toast('درج نشد — «تست کادر» را بزن و خروجی را بفرست', 'error', 4200);
        pushErr(`composer write failed (${res.strategy})`, 'prompt.insert');
        console.warn('[AU] composer write failed', res, 'debug:', kit.composerDebug());
        return false;
      }

      try { editor.focus({ preventScroll: true }); } catch (_) {}
      if (!silent) toast('پرامپت در کادر نوشتن قرار گرفت', 'success', 1800);

      if (settings.promptAutoSend) {
        await new Promise((r) => setTimeout(r, 200));
        const form = editor.closest('form') || $('form');
        const send = form?.querySelector('button[type="submit"]:not([disabled])') ||
          form?.querySelector('button[aria-label*="Send"], button[aria-label*="ارسال"]');
        if (send && !send.disabled) { send.click(); toast('ارسال شد', 'success', 1600); }
        else toast('دکمه ارسال فعال نشد — دستی بفرست', 'warn');
      }
      return true;
    }

    /** {{date}} {{time}} {{title}} {{lang}} {{selection}} {{lastAnswer}} {{clipboard?}} */
    function expandTemplate(str) {
      if (!str || str.indexOf('{{') === -1) return str;
      const now = new Date();
      const pad = (x) => String(x).padStart(2, '0');
      const map = {
        date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
        time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
        datetime: now.toLocaleString(),
        title: (document.title || '').replace(/ [-–|].*$/, '').trim(),
        url: location.href,
        lang: i18n.lang === 'fa' ? 'Persian' : 'English',
        messages: String((typeof outlineMod !== 'undefined' ? outlineMod.actions.collect().length : 0)),
        lastAnswer: (() => {
          try {
            const ai = (outlineMod?.actions?.collect?.() || []).filter((m) => m.role === 'ai');
            const last = ai[ai.length - 1];
            if (!last) return '';
            return (last.node.innerText || last.node.textContent || '').trim().slice(-1500);
          } catch (_) { return ''; }
        })(),
        selection: String(window.getSelection && window.getSelection().toString()).trim().slice(0, 1500),
      };
      return str.replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (m, k) => (map[k] != null ? map[k] : m));
    }

    function appendText(text, { silent = true } = {}) {
      return insert({ silent, text });
    }

    async function setText(text) {
      const editor = await kit.awaitComposer(1200);
      if (!editor) return false;
      const r = await kit.writeComposer(editor, text);
      try { editor.focus({ preventScroll: true }); } catch (_) {}
      return r.ok;
    }
    async function clearText() {
      const editor = kit.getComposer();
      if (editor) await kit.writeComposer(editor, '');
      return true;
    }
    function getText() { const e = findComposer(); return e ? editorText(e) : ''; }

    return {
      init() {},
      onSettings() {},
      actions: { insert, appendText, setText, clearText, getText, findComposer, expand: expandTemplate },
      status: () => ((settings.promptText || '').trim() ? 'READY' : 'EMPTY'),
      dot: () => ((settings.promptText || '').trim() ? 'on' : null),
    };
  })());

  addWidget({
    id: 'prompt', icon: 'sparkles', label: 'پرامپت', tooltip: 'پرامپت خلاصه (درج در کادر نوشتن)', weight: 70,
    dot: () => promptMod.dot(),
    build(mm) {
      const has = (settings.promptText || '').trim().length > 0;
      mm.addTitle('sparkles', 'پرامپت خلاصه', has ? `${settings.promptText.trim().length} کاراکتر` : 'خالی');
      mm.addItem({ icon: 'sendPlus', title: 'درج در کادر نوشتن', desc: 'به انتهای متن فعلی اضافه می‌شود', kbd: `${ALT}+P`, run: () => promptMod.actions.insert() });
      mm.addItem({ icon: 'sliders', title: 'ویرایش متن پرامپت…', run: () => { Menu.closeCurrent(); Sheet.open('prompt'); } });
      mm.addItem({
        icon: 'flask', title: 'تست کادر نوشتن', desc: 'اگر درج کار نکرد، این را بزن',
        run: async () => {
          const dbg = kit.composerDebug();
          const ed = kit.getComposer();
          let res = null;
          if (ed) {
            const before = ed.tagName === 'TEXTAREA' ? ed.value : (ed.innerText || '');
            res = await kit.writeComposer(ed, before + (before ? '\n' : '') + '✅ تست آرسنا');
            if (res.ok) {
              // undo the test write so the user's text is untouched
              await kit.writeComposer(ed, before);
            }
          }
          const report = JSON.stringify({ picked: dbg.picked, result: res, candidates: dbg.candidates }, null, 2);
          console.log('[AU] composer test\n' + report);
          try { await navigator.clipboard.writeText(report); toast('گزارش کپی شد — برایم بفرستش', 'success', 4000); }
          catch (_) { toast('گزارش در کنسول چاپ شد (F12)', 'warn', 4000); }
        },
      });
      mm.addItem({ icon: 'send', title: 'ارسال خودکار پس از درج', switch: true, on: settings.promptAutoSend, keepOpen: true,
        run: () => setSetting('promptAutoSend', !settings.promptAutoSend) });
      if (!has) mm.addItem({ icon: 'flask', title: 'درج متن نمونه برای شروع', run: () => {
        setSetting('promptText', 'پاسخ را خلاصه، دقیق و به فارسی بنویس و فقط نکات کلیدی را در چند بولت بیاور.');
        toast('متن نمونه ذخیره شد', 'success');
      } });
    },
  });

  hotkey('alt+p', () => promptMod.actions.insert());

  // ═══════════════════════════════════════════════════════════════════════
  // 14 · MODULE: OUTLINE — message navigator
  // ═══════════════════════════════════════════════════════════════════════
  const outlineMod = defineModule('outline', (() => {
    let cache = { at: 0, list: [] };
    function collect() {
      // memo: menus/sheets call this on every open — walking 30k nodes each time
      // was the single biggest UI stall on long chats.
      const t = Date.now();
      if (t - cache.at < 600) return cache.list;
      const ol = $('ol.flex-col-reverse');
      if (!ol) { cache = { at: t, list: [] }; return cache.list; }
      const out = [];
      // message containers = direct children (+ their direct children for wrappers)
      const nodes = [];
      for (const c of ol.children) {
        nodes.push(c);
        for (const g of c.children) nodes.push(g);
      }
      for (const n of nodes) {
        let role = null;
        if (kit.isUserMessage(n)) role = 'user';
        else if (kit.isAIMessage(n)) role = 'ai';
        if (!role) continue;
        // lazy: extracting text from every message on every menu open was the
        // biggest single stall. A menu shows ~24 entries → only 24 extractions.
        const item = { node: n, role };
        Object.defineProperty(item, 'text', {
          configurable: true, enumerable: true,
          get() {
            if (this._t == null) this._t = (messageText(n, role === 'user') || '').replace(/\s+/g, ' ').slice(0, 120);
            return this._t;
          },
        });
        out.push(item);
      }
      // dedupe nested detections & keep document order
      const seen = new Set();
      const list = out.filter((o) => !seen.has(o.node) && seen.add(o.node));
      cache = { at: t, list };
      return list;
    }
    function invalidate() { cache.at = 0; }
    function jump(node) {
      const vp = kit.getScrollViewport();
      const scroller = vp || scrollingEl();
      const r = node.getBoundingClientRect();
      const vr = scroller.getBoundingClientRect ? scroller.getBoundingClientRect() : { top: 0 };
      scroller.scrollTop += r.top - vr.top - 12;
    }
    function scrollingEl() { return document.scrollingElement || document.documentElement; }
    return {
      init() {}, onSettle() { if (Date.now() - cache.at > 4000) invalidate(); }, onSettings() {
        // settings churn resets the memo so fresh messages appear immediately
        invalidate();
      },
      actions: { collect, jump, invalidate, cachedAt: () => cache.at },
      status: () => String(collect().length),
    };
  })());

  addWidget({
    id: 'outline', icon: 'outline', label: 'مسیر', tooltip: 'ناوبری پیام‌ها و کدها', weight: 80,
    build(mm) {
      const items = outlineMod.actions.collect();
      mm.addTitle('outline', 'مسیر گفتگو', `${items.length} پیام`);
      if (!items.length) {
        mm.addItem({ icon: 'info', title: 'هنوز پیامی در این صفحه نیست', keepOpen: true });
        return;
      }
      mm.addSection('پرش سریع');
      items.slice(-24).reverse().forEach((it, i) => {
        mm.addItem({
          icon: it.role === 'user' ? 'userCopy' : 'aiCopy',
          title: (it.role === 'user' ? 'شما: ' : 'AI: ') + (it.text.slice(0, 58) || '—'),
          run: () => outlineMod.actions.jump(it.node),
        });
      });
      if (items.length > 24) mm.addItem({ icon: 'info', title: `… و ${items.length - 24} پیام قدیمی‌تر`, keepOpen: true });
    },
  });

  // ═══════════════════════════════════════════════════════════════════════
  // 15 · utility widgets: palette · settings · mini
  // ═══════════════════════════════════════════════════════════════════════
  addWidget({
    id: 'palette', icon: 'search', tooltip: `پالت فرمان (${MOD}+K)`, weight: 90,
    action: () => palette.open(),
  });

  addWidget({
    id: 'settings', icon: 'sliders', tooltip: `مرکز کنترل (${ALT}+T)`, weight: 100,
    action: () => Sheet.toggle(),
  });

  addWidget({
    id: 'mini', icon: 'mini', tooltip: 'حالت کوچک نوار', weight: 110, keep: true,
    dot: () => (settings.toolbarHidden ? 'off' : null),
    build(mm) {
      mm.addTitle('mini', 'نمایش نوار', null);
      mm.addItem({ icon: 'mini', title: 'نوار کوچک (فقط نشان)', switch: true, on: settings.mini, keepOpen: true,
        run: () => { setSetting('mini', !settings.mini); renderDock(); bindDockDrag(); } });
      mm.addItem({ icon: 'eyeOff', title: 'پنهان کامل', desc: 'با نشان طلایی برمی‌گردد', run: () => {
        state.toolbarHidden = true; saveSettings({ toolbarHidden: true }); applyToolbarVisibility();
      } });
    },
  });

  addWidget({ id: 'sep1', type: 'sep', weight: 85 });
