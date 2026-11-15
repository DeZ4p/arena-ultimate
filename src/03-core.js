  // ═══════════════════════════════════════════════════════════════════════
  // 6 · UI KERNEL — root, toasts, menus, sheet, palette, dock, HUD
  // ═══════════════════════════════════════════════════════════════════════

  /**
   * Root container — everything we inject lives under this one node.
   * CRITICAL: at @run-at document-start `document.body` is null, so we must
   * fall back to <html> and re-home ourselves into <body> once it exists.
   * (v1.2.1: this was the crash that killed the whole script on load.)
   */
  let ROOT = null;
  function rootHost() { return document.body || document.documentElement || null; }

  function rehomeRoot() {
    try {
      if (!ROOT || !document.body) return;
      if (ROOT.parentNode !== document.body) document.body.appendChild(ROOT);
    } catch (_) {}
  }

  function ensureRoot() {
    if (ROOT && ROOT.isConnected) {
      if (ROOT.getAttribute('dir') !== 'rtl') ROOT.setAttribute('dir', 'rtl');
      rehomeRoot(); return ROOT;
    }
    ROOT = document.getElementById('au-root') || null;
    if (!ROOT) {
      ROOT = elx('div');
      ROOT.id = 'au-root';
      ROOT.setAttribute('dir', 'rtl');            // Persian UI, always
      ROOT.setAttribute('data-au-version', VERSION);
    }
    const host = rootHost();
    if (host && ROOT.parentNode !== host) host.appendChild(ROOT);
    rehomeRoot();
    return ROOT;
  }

  // ── runtime state shared across the suite ──────────────────────────────
  // late-bound bridge to the boot pipeline (avoids a circular dependency)
  let _resumeCb = null;
  function deferResume() { try { _resumeCb?.(); } catch (_) {} }

  // Any real user input re-arms the idle-sensitive timers (janitor, badges…).
  // One listener, capture+passive, zero work per event.
  if (typeof window !== 'undefined') {
    window.__auLastInput = Date.now();
    const bump = () => { window.__auLastInput = Date.now(); };
    ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach((ev) =>
      window.addEventListener(ev, bump, { capture: true, passive: true }));
  }
  const lastInput = () => window.__auLastInput || Date.now();
  /** True while the document is still usable — timers check this first. */
  const alive = () => typeof document !== 'undefined' && !!document && !!document.body;

  const state = {
    started: false,
    pendingStart: false,
    toolbarHidden: false,
    dockEl: null,
    openMenu: null,
    paletteOpen: false,
    hoverToolbar: false,
    scrollDir: 0,
  };

  // ═══════════════════════════════════════════════════════════════════════
  // 6.1 · TOASTS
  // ═══════════════════════════════════════════════════════════════════════
  let toastHost = null;
  function toast(msg, kind = 'info', ms = 2600) {
    ensureRoot();
    if (!toastHost || !toastHost.isConnected) {
      toastHost = elx('div', 'au-toasts au-hit');
      toastHost.style.left = '50%';
      toastHost.style.transform = 'translateX(-50%)';
      toastHost.style.bottom = '78px';
      ensureRoot().appendChild(toastHost);
    }
    const t = elx('div', 'au-toast');
    t.dataset.kind = kind;
    const ic = kind === 'success' ? 'check' : kind === 'error' ? 'close' : kind === 'warn' ? 'info' : 'sparkles';
    t.innerHTML = `<span class="au-ic">${icon(ic, 15)}</span><span>${msg}</span>`;
    toastHost.appendChild(t);
    setTimeout(() => { t.classList.add('au-out'); setTimeout(() => t.remove(), 240); }, ms);
    return t;
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 6.2 · CONFIRM DIALOG — promise-based
  // ═══════════════════════════════════════════════════════════════════════
  function confirmDialog({ title, text, ok = 'تایید', cancel = 'انصراف', danger = false }) {
    return new Promise((resolve) => {
      ensureRoot();
      const bg = elx('div', 'au-confirm-bg au-hit');
      bg.innerHTML = `
        <div class="au-glass au-confirm">
          <h4>${title}</h4>
          <p>${text || ''}</p>
          <div class="au-actions">
            <button class="au-cbtn" data-primary="1">${ok}</button>
            <button class="au-cbtn" data-cancel="1">${cancel}</button>
          </div>
        </div>`;
      ensureRoot().appendChild(bg);
      const done = (v) => { bg.remove(); resolve(v); };
      bg.querySelector('[data-primary]').addEventListener('click', () => done(true));
      bg.querySelector('[data-cancel]').addEventListener('click', () => done(false));
      bg.addEventListener('click', (e) => { if (e.target === bg) done(false); });
      bg.addEventListener('keydown', (e) => { if (e.key === 'Escape') done(false); });
      bg.querySelector('[data-primary]').focus();
      if (danger) bg.querySelector('[data-primary]').dataset.danger = '1';
    });
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 6.3 · MENU SYSTEM — one menu at a time, anchored & viewport-aware
  // ═══════════════════════════════════════════════════════════════════════
  class Menu {
    constructor() {
      this.el = null;
      this.anchor = null;
      this._outside = null;
    }

    static closeCurrent() {
      if (state.openMenu) state.openMenu.close();
    }

    addTitle(iconName, title, sub) {
      const row = elx('div', 'au-menu-title');
      row.innerHTML = `<span class="au-ic">${icon(iconName, 15)}</span><span>${title}</span>${sub ? `<span class="au-menu-sub">${sub}</span>` : ''}`;
      this.body.appendChild(row);
      return this;
    }
    addSection(label) {
      this.body.appendChild(elx('div', 'au-menu-sec')).textContent = label;
      return this;
    }
    addItem(opt) {
      const row = elx('div', 'au-item');
      if (opt.on === true) row.dataset.on = '1';
      if (opt.on === false) row.dataset.on = '0';
      const kbd = opt.kbd ? `<span class="au-kbd">${opt.kbd}</span>` : '';
      const right = opt.switch ? `<span class="au-sw"></span>` : kbd || (opt.right || '');
      row.innerHTML = `
        <span class="au-ic">${icon(opt.icon || 'dot', 14)}</span>
        <span class="au-tx"><span class="au-t">${opt.title}</span>${opt.desc ? `<span class="au-d">${opt.desc}</span>` : ''}</span>
        <span class="au-tip">${right}</span>`;
      row.addEventListener('click', async (e) => {
        e.stopPropagation();
        const keep = await Promise.resolve(opt.run?.(row, e));
        if (!keep && !opt.keepOpen) Menu.closeCurrent();
      });
      this.body.appendChild(row);
      return this;
    }
    addRange(opt) {
      const row = elx('div', 'au-range-row');
      row.innerHTML = `
        <div class="au-rl"><span>${opt.title}</span><b>${opt.format ? opt.format(opt.value) : opt.value}</b></div>
        <input class="au-range" type="range" min="${opt.min}" max="${opt.max}" step="${opt.step || 1}" value="${opt.value}">`;
      const input = row.querySelector('input');
      const label = row.querySelector('b');
      const paint = (v) => {
        input.style.setProperty('--fill', ((v - opt.min) / (opt.max - opt.min) * 100) + '%');
        label.textContent = opt.format ? opt.format(+v) : v;
      };
      paint(opt.value);
      input.addEventListener('input', () => { paint(+input.value); opt.onInput?.(+input.value); });
      this.body.appendChild(row);
      return this;
    }
    addSeparator() { this.body.appendChild(elx('div', 'au-hr')); return this; }
    addCustom(node) { this.body.appendChild(node); return this; }

    open(anchorEl, { side = 'auto' } = {}) {
      Menu.closeCurrent();
      ensureRoot();
      const menu = elx('div', 'au-menu au-hit');
      this.body = menu;
      this.el = menu;
      this.anchor = anchorEl;
      state.openMenu = this;

      // build via callback
      try { this.build?.(this); } catch (err) { console.warn('[AU] menu build failed', err); }
      ensureRoot().appendChild(menu);

      // measure & place
      if (!anchorEl.isConnected) { this.close(); return this; }
      const r = anchorEl.getBoundingClientRect();
      const mw = menu.offsetWidth, mh = menu.offsetHeight;
      const vw = innerWidth, vh = innerHeight;
      const gap = 8;
      let left, top, pos = 'bottom';

      const vertical = anchorEl.closest('.au-dock[data-layout="cluster"], .au-dock[data-layout="pill"]');
      if (vertical) {
        // open to the side
        left = r.left > vw / 2 ? r.left - mw - gap : r.right + gap;
        top = clamp(r.top + r.height / 2 - mh / 2, gap, vh - mh - gap);
        pos = r.left > vw / 2 ? 'right' : 'left';
      } else {
        // open above when anchored at bottom half, else below
        const above = r.top > vh * 0.45;
        top = above ? r.top - mh - gap : r.bottom + gap;
        if (above && top < gap) { top = r.bottom + gap; pos = 'top'; }
        if (!above && top + mh > vh - gap) { top = Math.max(gap, r.top - mh - gap); }
        left = clamp(r.left + r.width / 2 - mw / 2, gap, vw - mw - gap);
        if (above) pos = 'bottom';
      }
      menu.style.left = `${Math.round(left)}px`;
      menu.style.top = `${Math.round(top)}px`;
      menu.dataset.pos = pos;
      requestAnimationFrame(() => menu.classList.add('au-open'));

      // outside click / escape
      this._outside = (e) => {
        if (!menu.contains(e.target) && !anchorEl.contains(e.target)) this.close();
      };
      setTimeout(() => document.addEventListener('pointerdown', this._outside, true), 0);
      this._esc = (e) => { if (e.key === 'Escape') this.close(); };
      document.addEventListener('keydown', this._esc, true);
      return this;
    }

    close() {
      if (!this.el) return;
      const m = this.el;
      this.el = null;
      state.openMenu = null;
      document.removeEventListener('pointerdown', this._outside, true);
      document.removeEventListener('keydown', this._esc, true);
      m.classList.remove('au-open');
      setTimeout(() => m.remove(), 170);
      this.anchor?.setAttribute('aria-expanded', 'false');
      setTimeout(() => { try { deferResume(); } catch (_) {} }, 60);
      try { bus.emit('overlay:closed', { what: 'menu' }); } catch (_) {}
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 6.4 · SHEET — settings side panel (tabs registered by later modules)
  // ═══════════════════════════════════════════════════════════════════════
  const Sheet = {
    tabs: [],
    activeTab: 'appearance',
    defaultTab: 'appearance',
    el: null, bgEl: null, bodyEl: null, tabsEl: null,

    registerTab(tab) { this.tabs.push(tab); return this; },

    ensure() {
      ensureRoot();
      if (this.el && this.el.isConnected) return;
      this.bgEl = elx('div', 'au-sheet-bg au-hit');
      this.bgEl.addEventListener('click', () => this.close());

      this.el = elx('div', 'au-sheet au-hit');
      this.el.dataset.side = 'right';
      this.el.innerHTML = `
        <div class="au-sheet-head">
          <span class="au-ic">${icon('sliders', 17)}</span>
          <div><b>مرکز کنترل آرسنا</b><br><small>Arena Ultimate v${VERSION}</small></div>
          <button class="au-btn au-sheet-close" aria-label="بستن">${icon('close', 16)}</button>
        </div>
        <div class="au-sheet-tabs"></div>
        <div class="au-sheet-body"></div>
        <div class="au-sheet-foot">
          <span class="au-dotline"></span><span>موتور فعال</span>
          <span style="margin-inline-start:auto" class="au-mono">${MOD}+K</span>
        </div>`;
      this.tabsEl = this.el.querySelector('.au-sheet-tabs');
      this.bodyEl = this.el.querySelector('.au-sheet-body');
      this.el.querySelector('.au-sheet-close').addEventListener('click', () => this.close());
      this.el.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.close(); });

      this.tabs.forEach((t) => {
        const b = elx('button', 'au-tab');
        b.dataset.tab = t.id;
        b.innerHTML = t.title;
        b.addEventListener('click', () => this.showTab(t.id));
        this.tabsEl.appendChild(b);
      });

      this.bgEl.hidden = true;
      this.el.hidden = true;
      ensureRoot().appendChild(this.bgEl);
      ensureRoot().appendChild(this.el);
    },

    showTab(id) {
      this.activeTab = id || this.activeTab || this.defaultTab || this.tabs[0]?.id;
      const tab = this.tabs.find((t) => t.id === this.activeTab);
      if (!tab) return;
      this.tabsEl.querySelectorAll('.au-tab').forEach((b) => b.classList.toggle('au-on', b.dataset.tab === this.activeTab));
      this.bodyEl.innerHTML = '';
      try { tab.render(this.bodyEl); } catch (e) { this.bodyEl.innerHTML = `<p style="color:var(--au-red);font-size:12px">خطا در رندر تب: ${e.message}</p>`; }
      this.bodyEl.scrollTop = 0;
    },

    /** Placement engine — right / left / bottom / free-floating. */
    applyPlacement() {
      const el = this.el;
      if (!el) return;
      const side = ['right', 'left', 'bottom', 'float'].includes(settings.sheetSide) ? settings.sheetSide : 'right';
      el.dataset.side = side;
      el.style.width = el.style.height = el.style.left = el.style.top = el.style.right = el.style.bottom = '';
      if (side === 'right' || side === 'left') {
        el.style.width = Math.round(clamp(settings.sheetSize || 430, 320, innerWidth - 60)) + 'px';
      } else if (side === 'bottom') {
        el.style.height = Math.round(clamp(settings.sheetSizeBottom || 560, 260, innerHeight - 80)) + 'px';
      } else {
        const p = settings.sheetPos || { x: Math.max(24, innerWidth - (settings.sheetSize || 430) - 40), y: 70 };
        const w = Math.round(clamp(settings.sheetSize || 430, 320, innerWidth - 40));
        el.style.width = w + 'px';
        el.style.left = Math.round(clamp(p.x, 8, Math.max(8, innerWidth - w - 8))) + 'px';
        el.style.top = Math.round(clamp(p.y, 8, Math.max(8, innerHeight - 160))) + 'px';
      }
    },

    /** Drag the panel by its header (→ floating) and resize from the inner edge. */
    bindChrome() {
      if (!this.el || this.el.dataset.auChrome === '1') return;
      this.el.dataset.auChrome = '1';
      const el = this.el;
      const head = el.querySelector('.au-sheet-head');

      // ── drag ──
      let drag = null;
      const onMove = (e) => {
        if (!drag) return;
        const dx = e.clientX - drag.px, dy = e.clientY - drag.py;
        if (!drag.moved && Math.hypot(dx, dy) < 4) return;
        if (!drag.moved) {
          drag.moved = true;
          el.classList.add('au-dragging');
          if (settings.sheetSide !== 'float') {
            const r = el.getBoundingClientRect();
            settings.sheetSide = 'float';
            el.dataset.side = 'float';
            el.style.width = Math.round(r.width) + 'px';
            el.style.left = Math.round(r.left) + 'px';
            el.style.top = Math.round(r.top) + 'px';
            el.style.height = Math.round(r.height) + 'px';
            drag.ox = r.left; drag.oy = r.top;
          }
        }
        const w = el.getBoundingClientRect().width;
        const nx = clamp((drag.ox ?? drag.left) + dx, 8, Math.max(8, innerWidth - w - 8));
        const ny = clamp((drag.oy ?? drag.top) + dy, 8, Math.max(8, innerHeight - 90));
        el.style.left = Math.round(nx) + 'px';
        el.style.top = Math.round(ny) + 'px';
        e.preventDefault();
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        if (drag?.moved) {
          el.classList.remove('au-dragging');
          const r = el.getBoundingClientRect();
          settings.sheetPos = {
            x: Math.round(clamp(r.left, 8, Math.max(8, innerWidth - r.width - 8))),
            y: Math.round(clamp(r.top, 8, Math.max(8, innerHeight - 80))),
          };
          saveSettings({ sheetSide: 'float', sheetPos: settings.sheetPos });
          toast('جای پنل ذخیره شد', 'success', 1300);
        }
        drag = null;
      };
      head?.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        if (e.target.closest('button, input, select, textarea')) return;   // never from a control
        const r = el.getBoundingClientRect();
        drag = { px: e.clientX, py: e.clientY, left: r.left, top: r.top, moved: false };
        window.addEventListener('pointermove', onMove, { passive: false });
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });

      // ── resize (side panels only) ──
      const grip = elx('div', 'au-sheet-grip au-hit');
      el.appendChild(grip);
      let rz = null;
      const onRzMove = (e) => {
        if (!rz) return;
        const side = el.dataset.side;
        let w = side === 'left' ? (rz.right - e.clientX) : (e.clientX - rz.left);
        if (side === 'bottom') return;
        w = clamp(w, 320, innerWidth - 60);
        el.style.width = Math.round(w) + 'px';
        rz.w = w;
        e.preventDefault();
      };
      const onRzUp = () => {
        window.removeEventListener('pointermove', onRzMove);
        window.removeEventListener('pointerup', onRzUp);
        if (rz?.w) saveSettings({ sheetSize: Math.round(rz.w) });
        rz = null;
      };
      grip.addEventListener('pointerdown', (e) => {
        const r = el.getBoundingClientRect();
        rz = { left: r.left, right: r.right, w: 0 };
        window.addEventListener('pointermove', onRzMove, { passive: false });
        window.addEventListener('pointerup', onRzUp);
        e.preventDefault();
      });
    },

    open(tabId) {
      this.ensure();
      this.bindChrome();
      this.applyPlacement();
      this.showTab(tabId || this.activeTab);
      // unhide FIRST, then animate in on the next frame
      clearTimeout(this._closeTimer);
      if (this.bgEl) this.bgEl.hidden = false;
      if (this.el) { this.el.hidden = false; this.el.classList.remove('au-closing'); }
      requestAnimationFrame(() => {
        this.bgEl?.classList.add('au-open');
        this.el?.classList.add('au-open');
      });
    },

    /**
     * Closing MUST tear the panel out of the rendering tree.
     * While `.au-sheet` stayed mounted (even off-screen) its backdrop layer kept
     * forcing a full-page blur on every paint → the "everything freezes when I
     * come back from settings" bug.
     */
    close() {
      if (!this.el) return;
      this.bgEl?.classList.remove('au-open');
      this.el.classList.remove('au-open');
      this.el.classList.add('au-closing');
      clearTimeout(this._closeTimer);
      this._closeTimer = setTimeout(() => {
        if (this.el && !this.el.classList.contains('au-open')) {
          this.el.hidden = true;
          this.el.classList.remove('au-closing');
        }
        if (this.bgEl && !this.bgEl.classList.contains('au-open')) this.bgEl.hidden = true;
        try { deferResume(); } catch (_) {}
      }, 260);          // work resumes only after the panel is fully gone
      try { bus.emit('overlay:closed', { what: 'sheet' }); } catch (_) {}
    },

    /** Complete teardown (safe mode / rebuild) — zero residual layers. */
    destroy() {
      clearTimeout(this._closeTimer);
      try { this.bgEl?.remove(); this.el?.remove(); } catch (_) {}
      this.el = this.bgEl = this.bodyEl = this.tabsEl = null;
    },
    toggle(tabId) {
      if (this.el?.classList.contains('au-open')) this.close();
      else this.open(tabId);
    },
  };

  // ═══════════════════════════════════════════════════════════════════════
  // 6.5 · COMMAND PALETTE — ⌘K over everything
  // ═══════════════════════════════════════════════════════════════════════
  const palette = {
    commands: [],
    register(cmd) { this.commands.push(cmd); },
    registerAll(cmds) { this.commands.push(...cmds); },
    el: null,

    open() {
      if (state.paletteOpen) return;
      state.paletteOpen = true;
      ensureRoot();
      Menu.closeCurrent();

      const bg = elx('div', 'au-modal-bg au-hit');
      bg.style.alignItems = 'flex-start';
      bg.style.paddingTop = '12vh';
      const modal = elx('div', 'au-glass au-modal au-palette');
      modal.style.padding = '10px';
      modal.style.width = 'min(560px, 94vw)';
      modal.style.maxHeight = '70vh';
      modal.innerHTML = `
        <div style="display:flex;align-items:center;gap:9px;padding:4px 8px 10px;border-bottom:1px solid var(--au-border)">
          <span style="color:var(--au-accent);display:flex">${icon('search', 17)}</span>
          <input class="au-pal-input" placeholder="یک فرمان را جستجو کن…  (مثلاً: اسکرول، فونت، کپی)" 
            style="flex:1;background:transparent;border:none;outline:none;color:var(--au-text);font-family:inherit;font-size:13.5px;direction:rtl">
          <span class="au-kbd">Esc</span>
        </div>
        <div class="au-pal-list" style="overflow:auto;max-height:52vh;padding-top:6px;direction:rtl"></div>`;
      bg.appendChild(modal);
      ensureRoot().appendChild(bg);

      const input = modal.querySelector('.au-pal-input');
      const list = modal.querySelector('.au-pal-list');
      let sel = 0;

      const render = () => {
        const q = input.value.trim().toLowerCase();
        const items = this.commands.filter((c) => {
          if (c.when && !c.when()) return false;
          if (!q) return true;
          const hay = (c.title + ' ' + (c.hint || '') + ' ' + (c.keywords || '') + ' ' + (c.kbd || '')).toLowerCase();
          return hay.includes(q);
        }).slice(0, 40);
        sel = clamp(sel, 0, Math.max(0, items.length - 1));
        list.innerHTML = '';
        if (!items.length) {
          list.innerHTML = '<div style="padding:18px;text-align:center;color:var(--au-text-faint);font-size:12px">چیزی پیدا نشد</div>';
          return;
        }
        items.forEach((c, i) => {
          const row = elx('div', 'au-item');
          row.style.gridTemplateColumns = '26px 1fr auto';
          if (i === sel) row.style.background = 'rgba(233,193,118,.10)';
          row.innerHTML = `
            <span class="au-ic">${icon(c.icon || 'dot', 14)}</span>
            <span class="au-tx"><span class="au-t">${c.title}</span>${c.hint ? `<span class="au-d">${c.hint}</span>` : ''}</span>
            <span class="au-tip">${c.kbd ? `<span class="au-kbd">${c.kbd}</span>` : ''}</span>`;
          row.addEventListener('mousemove', () => { if (sel !== i) { sel = i; render(); } });
          row.addEventListener('click', () => { close(); try { c.run(); } catch (e) { toast('خطا: ' + e.message, 'error'); } });
          list.appendChild(row);
        });
        list._items = items;
      };

      const close = () => {
        state.paletteOpen = false;
        bg.remove();
        document.removeEventListener('keydown', onKey, true);
      };
      const exec = () => {
        const items = list._items || [];
        const c = items[sel];
        if (c) { close(); try { c.run(); } catch (e) { toast('خطا: ' + e.message, 'error'); } }
      };
      const onKey = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); close(); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); sel++; render(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); sel--; render(); }
        else if (e.key === 'Enter') { e.preventDefault(); exec(); }
      };
      input.addEventListener('input', () => { sel = 0; render(); });
      document.addEventListener('keydown', onKey, true);
      bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
      render();
      setTimeout(() => input.focus(), 20);
    },
  };

  // ═══════════════════════════════════════════════════════════════════════
  // 6.6 · HUD — slim status bar (segments registered by modules)
  // ═══════════════════════════════════════════════════════════════════════
  const HUD = {
    segs: new Map(),
    el: null,
    register(id, render, onClick) {
      try {
        this.segs.set(id, { render, onClick });
        this.refresh();
      } catch (e) { pushErr(e.message, 'HUD.register'); }
      return this;
    },
    refresh() {
      try { this._refresh(); } catch (e) { pushErr(e.message, 'HUD.refresh'); }
    },
    _refresh() {
      if (!settings.hud || state.toolbarHidden) { this.el?.classList.add('au-hidden'); return; }
      if (!this.el || !this.el.isConnected) {
        this.el = elx('div', 'au-hud au-hit');
        const root = ensureRoot();
        if (!root) return;
        root.appendChild(this.el);
        this._pool = new Map();
      }

      // 1 · collect (pure — no DOM writes)
      const parts = [];
      for (const [, s] of this.segs) {
        let out;
        try { out = s.render(); } catch (_) { out = null; }
        if (!out) continue;
        parts.push({ html: out.html, on: out.on, title: out.title || '', click: out.onClick || s.onClick });
      }
      if (!parts.length) { this.el.classList.add('au-hidden'); return; }
      this.el.classList.remove('au-hidden');

      // 2 · pooled, keyed nodes → zero churn when nothing visually changed
      this._pool = this._pool || new Map();
      const nodes = [];
      parts.forEach((p, i) => {
        if (i) {
          const key = 'd' + i;
          let dv = this._pool.get(key);
          if (!dv) { dv = elx('span', 'au-hdiv'); this._pool.set(key, dv); }
          nodes.push(dv);
        }
        const key = 's' + i;
        let seg = this._pool.get(key);
        if (!seg) { seg = elx('span', 'au-hseg'); this._pool.set(key, seg); }
        const sig = `${p.on != null ? (p.on ? 1 : 0) : 'x'}|${p.title}`;
        if (seg.dataset.sig !== sig) {
          seg.dataset.sig = sig;
          seg.innerHTML = p.html;
          if (p.on != null) seg.dataset.on = p.on ? '1' : '0';
          seg.title = p.title;
        }
        if (seg.__auClick !== p.click) {
          seg.__auClick = p.click;
          seg.style.cursor = p.click ? 'pointer' : '';
          seg.onclick = p.click ? () => { try { p.click(); } catch (_) {} } : null;
        }
        nodes.push(seg);
      });

      // 3 · a single structural write, and only when the order really changed
      const cur = this.el.childNodes;
      let same = cur.length === nodes.length;
      if (same) for (let i = 0; i < nodes.length; i++) { if (cur[i] !== nodes[i]) { same = false; break; } }
      if (!same) this.el.replaceChildren(...nodes);
      layoutHUD();
    },
  };

  // ═══════════════════════════════════════════════════════════════════════
  // 6.7 · DOCK — main toolbar with drag / snap / layouts
  // ═══════════════════════════════════════════════════════════════════════
  const widgets = []; // {id,icon,label,tooltip,weight,build(menu,btn),action(),menuTitle,keep,dot()}
  function addWidget(w) {
    widgets.push(w);
    if (state.dockEl) renderDock();
  }

  function currentDockSize() {
    const d = state.dockEl?.getBoundingClientRect();
    return { w: d?.width || 340, h: d?.height || 44 };
  }

  function applyDockPosition() {
    const d = state.dockEl;
    if (!d) return;
    const vw = innerWidth, vh = innerHeight;
    const { w, h } = currentDockSize();
    d.style.left = d.style.top = d.style.right = d.style.bottom = 'auto';
    const m = 10;

    if (settings.pos) {
      // free position (clamped)
      d.style.transform = 'none';
      const x = clamp(settings.pos.x, m, vw - w - m);
      const y = clamp(settings.pos.y, m, vh - h - m);
      d.style.left = `${Math.round(x)}px`;
      d.style.top = `${Math.round(y)}px`;
      return;
    }
    const vertical = settings.layout === 'cluster' || settings.layout === 'pill';
    if (vertical) {
      d.style.top = '50%';
      d.style.transform = 'translateY(-50%)';
      d.style[settings.align === 'start' ? 'left' : 'right'] = `${m}px`;
      return;
    }
    d.style.transform = '';
    const edge = settings.edge === 'top' ? 'top' : 'bottom';
    d.style[edge] = `${m}px`;
    const align = settings.align;
    if (align === 'start') d.style.left = `${m}px`;
    else if (align === 'end') d.style.right = `${m}px`;
    else { d.style.left = '50%'; d.style.transform = 'translateX(-50%)'; }
  }

  function layoutHUD() {
    if (!HUD.el) return;
    const vh = innerHeight;
    const vertical = settings.layout === 'cluster' || settings.layout === 'pill';
    HUD.el.style.top = HUD.el.style.bottom = HUD.el.style.left = HUD.el.style.right = 'auto';
    if (settings.pos) {
      HUD.el.style.left = '12px';
      HUD.el.style.bottom = '12px';
    } else if (vertical) {
      HUD.el.style.bottom = '12px';
      HUD.el.style.left = '12px';
    } else if (settings.edge === 'top') {
      HUD.el.style.top = '12px';
      HUD.el.style.left = '12px';
    } else {
      HUD.el.style.bottom = '12px';
      HUD.el.style.left = '12px';
    }
  }

  function renderDock() {
    Menu.closeCurrent();
    ensureRoot();
    const old = state.dockEl;
    const d = elx('div', 'au-dock au-hit');
    d.dataset.layout = settings.layout;
    d.setAttribute('role', 'toolbar');
    d.setAttribute('aria-label', 'Arena Ultimate toolbar');
    if (settings.mini) d.classList.add('au-mini');

    // brand / drag handle
    const brand = elx('div', 'au-brand');
    brand.innerHTML = icon('logo', 19);
    brand.title = 'Arena Ultimate — بکش تا جابه‌جا شود · دوبار کلیک = ری‌دَک';
    brand.setAttribute('aria-label', 'Arena Ultimate');
    d.appendChild(brand);

    // widgets, sorted
    const sorted = [...widgets].sort((a, b) => (a.weight ?? 100) - (b.weight ?? 100));
    for (const w of sorted) {
      if (w.hidden?.()) continue;
      if (w.type === 'sep') { d.appendChild(elx('span', 'au-sep')); continue; }
      const b = elx('button', 'au-btn');
      if (w.keep) b.classList.add('au-keep');
      b.dataset.widget = w.id;
      const iconHtml = typeof w.icon === 'function' ? w.icon() : icon(w.icon, w.iconSize || 16);
      b.innerHTML = `${iconHtml}${w.label && settings.layout !== 'pill' ? `<span class="au-lab">${w.label}</span>` : ''}<span class="au-badge"></span>`;
      b.title = w.tooltip || w.label || '';
      b.setAttribute('aria-label', w.tooltip || w.label || w.id);
      b.setAttribute('aria-expanded', 'false');
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (state.dragMoved) return;
        if (w.build) {
          if (state.openMenu?.anchor === b) { Menu.closeCurrent(); return; }
          const m = new Menu();
          m.build = (mm) => w.build(mm, b);
          m.open(b);
          b.setAttribute('aria-expanded', 'true');
        } else {
          try { w.action?.(b); } catch (err) { toast('خطا: ' + err.message, 'error'); }
        }
      });
      // long-press / right click → quick tooltip explaining
      b.addEventListener('contextmenu', (e) => {
        if (!w.build) return;
        e.preventDefault();
        if (state.openMenu?.anchor === b) { Menu.closeCurrent(); return; }
        const m = new Menu();
        m.build = (mm) => w.build(mm, b);
        m.open(b);
      });
      d.appendChild(b);
    }

    // swap (guard: the previous dock may be detached after a site re-render)
    if (old && old.isConnected) old.replaceWith(d);
    else ensureRoot().appendChild(d);
    state.dockEl = d;

    // badge refresh loop (cheap) — dots 2×/sec, HUD every other tick
    if (!state._badgeTimer) {
      let tick = 0;
      state._badgeTimer = setInterval(() => {
        if (!alive() || document.hidden) return;                      // no background work
        if (!state.dockEl || state.dockEl.classList.contains('au-hidden')) return;
        if (Date.now() - lastInput() > 15000 && tick % 3 !== 0) { tick++; return; }  // idle → 1/3 rate
        refreshWidgetBadges(++tick % 4 === 0);
      }, 1200);
    }
    refreshWidgetBadges();
    applyDockPosition();
    applyToolbarVisibility();
  }

  function refreshWidgetBadges(refreshHud = true) {
    if (!state.dockEl) return;
    for (const w of widgets) {
      if (!w.dot) continue;
      const b = state.dockEl.querySelector(`[data-widget="${w.id}"]`);
      if (!b) continue;
      let v = null;
      try { v = w.dot(); } catch (_) {}
      if (v) b.dataset.dot = v; else delete b.dataset.dot;
      if (w.badgeText) {
        try { b.dataset.count = w.badgeText() || ''; } catch (_) {}
      }
    }
    if (refreshHud) HUD.refresh();
  }

  function applyToolbarVisibility() {
    const d = state.dockEl;
    if (!d || !d.isConnected) return;
    const hidden = state.toolbarHidden;
    d.classList.toggle('au-hidden', hidden);
    d.classList.toggle('au-mini', !!settings.mini);
    d.style.setProperty('--au-op', String(settings.opacity ?? 0.96));
    HUD.refresh();
    // launcher
    const root = ensureRoot();
    const haveLauncher = root.querySelector('.au-launcher');
    if (hidden && settings.launcher) {
      if (!haveLauncher) {
        const l = elx('div', 'au-launcher au-hit');
        l.innerHTML = icon('logo', 21);
        l.title = 'نمایش نوار ابزار آرسنا';
        clampCorner(l);
        l.addEventListener('click', () => {
          state.toolbarHidden = false;
          saveSettings({ toolbarHidden: false });
          l.remove();
          applyToolbarVisibility();
          setTimeout(applyDockPosition, 0);
        });
        root.appendChild(l);
      }
    } else if (!hidden && haveLauncher) {
      haveLauncher.remove();
    }
  }

  function clampCorner(l) {
    const vertical = settings.layout === 'cluster' || settings.layout === 'pill';
    if (settings.pos) { l.style.left = '12px'; l.style.bottom = '12px'; return; }
    if (vertical) { l.style.right = '12px'; l.style.top = '50%'; l.style.transform = 'translateY(-50%)'; return; }
    const edge = settings.edge === 'top' ? 'top' : 'bottom';
    l.style[edge] = '12px';
    l.style.right = '12px';
  }

  // ── drag & snap for the dock (v2) ──────────────────────────────────────
  const guides = { v: null, h: null };
  function ensureGuides() {
    if (guides.v && guides.v.isConnected) return;
    ensureRoot();
    guides.v = elx('div', 'au-guide au-v');
    guides.h = elx('div', 'au-guide au-h');
    ensureRoot().appendChild(guides.v);
    ensureRoot().appendChild(guides.h);
  }
  function showGuides(snap) {
    ensureGuides();
    if (!snap) { guides.v.classList.remove('au-on'); guides.h.classList.remove('au-on'); return; }
    if (snap.x != null) { guides.v.style.left = snap.x + 'px'; guides.v.classList.add('au-on'); } else guides.v.classList.remove('au-on');
    if (snap.y != null) { guides.h.style.top = snap.y + 'px'; guides.h.classList.add('au-on'); } else guides.h.classList.remove('au-on');
  }
  function hideGuides() { guides.v?.classList.remove('au-on'); guides.h?.classList.remove('au-on'); }

  function bindDockDrag() {
    const d = state.dockEl;
    if (!d) return;
    // idempotent: rebinding after renderDock() must not stack listeners
    if (d.dataset.auDragBound) return;
    d.dataset.auDragBound = '1';
    const brand = d.querySelector('.au-brand');

    let start = null;

    const onDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      if (settings.locked && !e.altKey) return;      // lock mode: Alt+drag only
      if (e.target.closest('.au-btn')) return;       // never from a widget button
      const isDragZone = e.target.closest('.au-brand') || e.target === d;
      if (!isDragZone) return;
      e.preventDefault();
      const zf = (() => { const z = parseFloat(getComputedStyle(document.documentElement).zoom); return (z && !isNaN(z)) ? z : 1; })();
      const r = d.getBoundingClientRect();
      start = {
        px: e.clientX, py: e.clientY, left: r.left, top: r.top, w: r.width, h: r.height,
        moved: false, zf,
      };
      state.dragMoved = false;
      try { d.setPointerCapture(e.pointerId); } catch (_) {}
      d.classList.add('au-dragging');
      d.style.left = `${r.left}px`;
      d.style.top = `${r.top}px`;
      d.style.right = 'auto';
      d.style.bottom = 'auto';
      d.style.transform = 'none';
      state.openMenu?.close();
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', onUp, { passive: true });
      window.addEventListener('pointercancel', onUp, { passive: true });
    };

    const onMove = (e) => {
      if (!start) return;
      const dx = (e.clientX - start.px) / start.zf, dy = (e.clientY - start.py) / start.zf;
      if (!start.moved && Math.hypot(dx, dy) > 5) { start.moved = true; state.dragMoved = true; }
      if (!start.moved) return;
      e.preventDefault();
      const vw = innerWidth / start.zf, vh = innerHeight / start.zf, m = 6;
      let x = clamp(start.left + dx, m, vw - start.w - m);
      let y = clamp(start.top + dy, m, vh - start.h - m);

      // magnetic snap: edges & center — 18px threshold
      const TH = 18;
      let sx = null, sy = null;
      const centersX = [m, vw / 2 - start.w / 2, vw - start.w - m];
      for (const cx of centersX) if (Math.abs(x - cx) < TH) { x = cx; sx = cx === vw / 2 - start.w / 2 ? vw / 2 : (cx < vw / 2 ? 0 : vw); }
      const centersY = [m, vh / 2 - start.h / 2, vh - start.h - m];
      for (const cy of centersY) if (Math.abs(y - cy) < TH) { y = cy; sy = cy === vh / 2 - start.h / 2 ? vh / 2 : (cy < vh / 2 ? 0 : vh); }
      x = Math.round(x); y = Math.round(y);
      if (d.style.left !== `${x}px`) d.style.left = `${x}px`;
      if (d.style.top !== `${y}px`) d.style.top = `${y}px`;
      showGuides(settings.snap ? { x: sx, y: sy } : { x: null, y: null });
    };

    const onUp = (e) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      hideGuides();
      if (!start) return;
      const wasMoved = start.moved;
      d.classList.remove('au-dragging');
      const r = d.getBoundingClientRect();
      start = null;
      if (!wasMoved) { state.dragMoved = false; return; }

      const vw = innerWidth, vh = innerHeight;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const alignByX = cx < vw / 3 ? 'start' : cx > (vw * 2) / 3 ? 'end' : 'center';
      const nearBottom = vh - (r.top + r.height) < 90;
      const nearTop = r.top < 90;
      const horizontal = settings.layout === 'dock';

      if (horizontal && (nearBottom || nearTop)) {
        saveSettings({ pos: null, edge: nearBottom ? 'bottom' : 'top', align: alignByX });
      } else {
        // dock to a side edge when close, otherwise free position
        if (nearTop || vh - (r.top + r.height) < 90) {
          saveSettings({ pos: { x: r.left, y: nearTop ? 10 : vh - r.height - 10 } });
        } else {
          saveSettings({ pos: { x: r.left, y: r.top } });
        }
      }
      requestAnimationFrame(() => {
        applyDockPosition();
        d.classList.add('au-hop');
        setTimeout(() => d.classList.remove('au-hop'), 340);
      });
      setTimeout(() => { state.dragMoved = false; }, 80);
      toast('موقعیت ذخیره شد', 'success', 1200);
    };

    d.addEventListener('pointerdown', onDown);

    // pixel nudge with arrow keys while the grip has focus (pro touch)
    d.tabIndex = -1;
    d.addEventListener('keydown', (e) => {
      if (!e.altKey) return;
      const step = e.shiftKey ? 10 : 1;
      const r = d.getBoundingClientRect();
      let x = r.left, y = r.top;
      if (e.key === 'ArrowLeft') x -= step;
      else if (e.key === 'ArrowRight') x += step;
      else if (e.key === 'ArrowUp') y -= step;
      else if (e.key === 'ArrowDown') y += step;
      else return;
      e.preventDefault();
      saveSettings({ pos: { x: clamp(x, 4, innerWidth - r.width - 4), y: clamp(y, 4, innerHeight - r.height - 4) } });
      applyDockPosition();
    });

    brand?.addEventListener('dblclick', (e) => {
      e.preventDefault();
      Menu.closeCurrent();
      saveSettings({ pos: null, edge: 'bottom', align: 'end', layout: 'dock' });
      renderDock();
      bindDockDrag();
      toast('نوار به جای پیش‌فرض برگشت', 'success');
    });
    brand?.addEventListener('click', (e) => {
      if (state.dragMoved || (e.detail || 1) > 1) return;
      const m = new Menu();
      m.build = (mm) => buildHubMenu(mm);
      m.open(brand);
    });
    brand?.setAttribute('role', 'button');
    brand?.setAttribute('tabindex', '0');
    brand?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); brand.click(); }
    });
  }

  // Hub menu (brand click) — the "suite home"
  function buildHubMenu(mm) {
    mm.addTitle('logo', 'Arena Ultimate', `v${VERSION}`);
    mm.addSection('چیدمان');
    for (const [id, name, ic] of [
      ['dock', 'ردیف افقی (Dock)', 'dockBottom'],
      ['cluster', 'ستون شیشه‌ای (Cluster)', 'cluster'],
      ['pill', 'قرص باریک (Pill)', 'pill'],
    ]) {
      mm.addItem({
        icon: ic, title: name, switch: true, on: settings.layout === id, keepOpen: false,
        run: () => { saveSettings({ layout: id, pos: null }); renderDock(); bindDockDrag(); },
      });
    }
    mm.addItem({ icon: 'mini', title: 'حالت کوچک (فقط نشان)', on: settings.mini, switch: true, keepOpen: true,
      run: () => { setSetting('mini', !settings.mini); renderDock(); bindDockDrag(); } });
    mm.addItem({ icon: 'reset', title: 'بازگردانی موقعیت پیش‌فرض',
      run: () => { saveSettings({ pos: null, edge: 'bottom', align: 'end' }); applyDockPosition(); toast('موقعیت بازنشانی شد', 'success'); } });
    mm.addItem({ icon: 'pin', title: 'قفل موقعیت', desc: 'جلوگیری از جابه‌جایی اتفاقی — با Alt+درگ جابه‌جا کن', switch: true, on: settings.locked, keepOpen: true,
      run: () => setSetting('locked', !settings.locked) });
    mm.addItem({ icon: 'layout', title: 'چسبیدن مغناطیسی به لبه‌ها', desc: 'راهنمای نقطه‌چین وسط درگ', switch: true, on: settings.snap, keepOpen: true,
      run: () => setSetting('snap', !settings.snap) });
    mm.addItem({ icon: 'close', title: 'پنهان کردن نوار', desc: 'با آیکون طلایی گوشه برمی‌گردد',
      run: () => { state.toolbarHidden = true; saveSettings({ toolbarHidden: true }); applyToolbarVisibility(); } });
    mm.addSeparator();
    mm.addSection('ابزارها');
    mm.addItem({ icon: 'search', title: 'پالت فرمان', kbd: `${MOD}+K`, run: () => palette.open() });
    mm.addItem({ icon: 'eyeOff', title: 'حالت تمرکز (Zen)', kbd: `${ALT}+Z`, run: () => zenMod.actions.toggle() });
    mm.addItem({ icon: 'search', title: 'جستجو در گفتگو', kbd: `${MOD}+F`, run: () => searchMod.actions.open() });
    mm.addItem({ icon: 'sliders', title: 'مرکز کنترل / تنظیمات', kbd: `${ALT}+T`, run: () => Sheet.open() });
    mm.addItem({ icon: 'keyboard', title: 'میان‌برهای صفحه‌کلید', kbd: '?', run: () => openShortcuts() });
    mm.addItem({ icon: 'layers', title: 'بازآرایی نوار (نسخه تازه)', desc: 'اگر بعد از آپدیت سایت، دکمه‌ها ناپدید شدند',
      run: () => { rerenderAll(); } });
    mm.addItem({ icon: 'bolt', title: 'ابزار عیب‌یابی', run: () => openDiag() });
    mm.addItem({ icon: 'info', title: 'مرکز نجات و سلامت', desc: 'اگر نوار دیده نشود، اینجا مشکل را می‌گوید', kbd: `${ALT}+Shift+D`, run: () => openRescue('منوی خانه') });
    mm.addItem({ icon: 'eyeOff', title: 'حالت ایمن', desc: 'همهٔ ماژول‌های اختیاری خاموش، فقط نوار', run: () => safeMode() });
  }

  function rerenderAll() {
    renderDock();
    bindDockDrag();
    Object.values(modules).forEach((m) => { try { m.onSettings?.(); } catch (_) {} });
    toast('نوار بازسازی شد', 'success');
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 6.8 · MODULE REGISTRY
  // ═══════════════════════════════════════════════════════════════════════
  const modules = Object.create(null);
  function defineModule(name, mod) {
    modules[name] = mod;
    return mod;
  }
  function moduleEnabled(name) {
    return !!settings[name] && !(settings.hiddenModules || []).includes(name);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 6.9 · HOTKEY ENGINE
  // ═══════════════════════════════════════════════════════════════════════
  const hotkeys = [];
  function hotkey(def, handler, opts = {}) {
    hotkeys.push({ def, handler, opts });
  }
  function matchHotkey(e, def) {
    const parts = def.toLowerCase().split('+');
    const key = parts[parts.length - 1];
    const needAlt = parts.includes('alt'), needCtrl = parts.includes('ctrl'), needShift = parts.includes('shift'), needMeta = parts.includes('meta');
    const isMacCmd = needMeta;
    if (needAlt !== e.altKey) return false;
    if ((needCtrl || needMeta) !== (e.ctrlKey || e.metaKey)) return false;
    if (needShift !== e.shiftKey) return false;
    if (key === 'enter' && e.key !== 'Enter') return false;
    if (key === 'escape' && e.key !== 'Escape') return false;
    if (key === 'end' && e.key !== 'End') return false;
    if (key === 'space' && e.key !== ' ') return false;
    if (key === 'pagedown' && e.key !== 'PageDown') return false;
    if (key === 'pageup' && e.key !== 'PageUp') return false;
    if (key === 'home' && e.key !== 'Home') return false;
    if (key.length === 1) {
      if (e.key.toLowerCase() !== key) return false;
    } else if (!['enter', 'escape', 'end', 'pagedown', 'pageup', 'home', 'space'].includes(key)) {
      return false;
    }
    return true;
  }
  function installHotkeys() {
    if (!settings.hotkeys) return;
    document.addEventListener('keydown', (e) => {
      const t = e.target;
      const typing = t && (t.closest?.('input, textarea, [contenteditable="true"], [role="textbox"]'));

      // palette is global
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault(); palette.open(); return;
      }
      // find in chat — Ctrl/⌘+F (Shift version falls back to the browser's find)
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'f' && moduleEnabled('search')) {
        e.preventDefault(); searchMod.actions.open(); return;
      }
      // ⌘/Ctrl + I → quote the current selection into the composer
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'i' && moduleEnabled('quote')) {
        const sel = String(getSelection()?.toString() || '').trim();
        const anchor = getSelection()?.anchorNode?.parentElement;
        if (sel && anchor && !anchor.closest('#au-root') && anchor.closest('ol.flex-col-reverse, .prose')) {
          e.preventDefault();
          promptMod.actions.appendText(sel.split('\n').map((l) => '> ' + l).join('\n') + '\n\n', { silent: false });
          try { getSelection().removeAllRanges(); } catch (_) {}
          return;
        }
      }
      // typography shortcuts (layout-safe: use e.code, not e.key)
      if (e.altKey && !e.ctrlKey && !e.metaKey && modules.font) {
        if (e.code === 'Equal' || e.code === 'NumpadAdd') {
          e.preventDefault();
          if (e.shiftKey) modules.font.actions.setFa(settings.fontFaScale + 5);
          else modules.font.actions.setZoom(settings.fontZoom + 5);
          return;
        }
        if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
          e.preventDefault();
          if (e.shiftKey) modules.font.actions.setFa(settings.fontFaScale - 5);
          else modules.font.actions.setZoom(settings.fontZoom - 5);
          return;
        }
        if (e.code === 'Digit0' || e.code === 'Numpad0') {
          e.preventDefault(); modules.font.actions.reset(); return;
        }
      }
      if (e.key === 'Escape') {
        if (Sheet.el?.classList.contains('au-open')) { Sheet.close(); return; }
      }
      if (typing && !e.altKey && !e.ctrlKey && !e.metaKey) return; // never hijack plain typing
      for (const hk of hotkeys) {
        if (hk.opts.widget && !state.dockEl) continue;
        if (matchHotkey(e, hk.def)) {
          e.preventDefault();
          try { hk.handler(e); } catch (err) { console.warn('[AU] hotkey error', hk.def, err); }
          return;
        }
      }
    }, true);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 6.10 · SHORTCUTS + DIAGNOSTICS MODALS
  // ═══════════════════════════════════════════════════════════════════════
  function modal(html, opts = {}) {
    ensureRoot();
    const bg = elx('div', 'au-modal-bg au-hit');
    const m = elx('div', 'au-glass au-modal');
    m.innerHTML = html;
    bg.appendChild(m);
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc, true); };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc, true);
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
    ensureRoot().appendChild(bg);
    if (opts.onReady) opts.onReady(m, close);
    return { el: m, close };
  }

  function openShortcuts() {
    const rows = [
      [`${MOD}+K`, 'پالت فرمان (جستجوی همه‌کاره)'],
      [`${ALT}+T`, 'مرکز کنترل / تنظیمات'],
      [`${ALT}+C`, 'جمع کردن همه‌ی کدها'],
      [`${ALT}+X`, 'باز کردن همه‌ی کدها'],
      [`${ALT}+S`, 'اسکرول خودکار: روشن/خاموش'],
      [`${ALT}+P`, 'درج پرامپت خلاصه'],
      ['End', 'چسبیدن به ته چت (مثل نگه‌داشتن End)'],
      [`${ALT}+1…6`, 'پرش سریع آیتم‌های نوار'],
      ['Esc', 'بستن منو / پنل'],
      ['?', 'همین راهنما (وقتی در حال تایپ نیستی)'],
    ];
    modal(`
      <h3><span class="au-ic">${icon('keyboard', 18)}</span>میان‌برهای صفحه‌کلید</h3>
      <p class="au-muted">در همه‌ی صفحات Arena کار می‌کند. میان‌برها با ${MOD === '⌘' ? 'Option' : 'Alt'} همیشه فعال‌اند؛ حتی وقتی در حال تایپ هستی.</p>
      <div class="au-keys">${rows.map(([k, t]) => `
        <div class="au-keyrow"><span>${t}</span><span class="au-tip"><span class="au-kbd">${k}</span></span></div>`).join('')}
      </div>`);
  }

  const runLog = [];
  function logEvent(msg) {
    runLog.push({ t: new Date().toISOString().slice(11, 19), msg });
    if (runLog.length > 120) runLog.shift();
  }

  function openDiag() {
    const mods = Object.keys(modules).map((k) => {
      const m = modules[k];
      let st = '—';
      try { st = m.status?.() ?? '—'; } catch (_) { st = 'err'; }
      return { k, st, on: moduleEnabled(k) };
    });
    const info = {
      version: VERSION,
      url: location.href,
      ready: document.readyState,
      visibility: document.visibilityState,
      codeBlocks: document.querySelectorAll('[data-code-block="true"]').length,
      messages: document.querySelectorAll('ol.flex-col-reverse > div, ol.flex-col-reverse > li').length,
      composer: !!document.querySelector('form textarea, [contenteditable="true"]'),
      perfNodes: document.getElementsByTagName('*').length,
      storage: typeof GM_getValue === 'function' ? 'GM' : 'localStorage',
    };
    const { el: m } = modal(`
      <h3><span class="au-ic">${icon('bolt', 18)}</span>عیب‌یابی و وضعیت موتور</h3>
      <p class="au-muted">اگر چیزی درست کار نکرد، این گزارش را کپی کن و بفرست. تمام اطلاعات فقط محلی است.</p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:11px;direction:ltr">
        ${Object.entries(info).map(([k, v]) => `<div class="au-keyrow" style="direction:ltr"><span style="font-family:var(--au-mono)">${k}</span><b style="font-size:10.5px;font-family:var(--au-mono);color:var(--au-accent)">${String(v).slice(0, 44)}</b></div>`).join('')}
      </div>
      <h4 style="margin:14px 0 6px;font-size:12px">ماژول‌ها</h4>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;font-size:11px">
        ${mods.map(({ k, st, on }) => `<div class="au-keyrow" style="direction:ltr"><span style="font-family:var(--au-mono)">${k}</span><b style="color:${on ? 'var(--au-green)' : 'var(--au-text-faint)'}">${st}</b></div>`).join('')}
      </div>
      <h4 style="margin:14px 0 6px;font-size:12px">رویدادهای اخیر</h4>
      <div style="font-family:var(--au-mono);font-size:10px;direction:ltr;color:var(--au-text-dim);max-height:120px;overflow:auto;line-height:1.8">
        ${runLog.map((r) => `${r.t}  ${r.msg}`).join('<br>') || '—'}
      </div>
      <div class="au-inline-actions" style="padding:14px 0 0">
        <button class="au-act" data-act="copy">${icon('copy', 13)} کپی گزارش</button>
        <button class="au-act" data-act="reset">${icon('reset', 13)} بازنشانی تنظیمات</button>
      </div>`);
    m.querySelector('[data-act="copy"]').addEventListener('click', async () => {
      const report = `Arena Ultimate v${VERSION}\n${JSON.stringify({ info, mods, runLog }, null, 2)}`;
      try { await navigator.clipboard.writeText(report); toast('گزارش کپی شد', 'success'); } catch (_) { toast('کپی نشد', 'error'); }
    });
    m.querySelector('[data-act="reset"]').addEventListener('click', async () => {
      if (await confirmDialog({ title: 'بازنشانی تنظیمات؟', text: 'همه‌ی تنظیمات به حالت اولیه برمی‌گردد (متن پرامپت هم پاک می‌شود).', ok: 'بازنشانی', danger: true })) {
        store.del(STORE_KEY);
        location.reload();
      }
    });
  }
