// ==UserScript==
// @name         Arena.ai | ULTIMATE Suite (همه‌کاره)
// @name:fa      آرسنا | جعبه‌ابزار نهایی (همه‌کاره)
// @name:en      Arena.ai | ULTIMATE Suite
// @namespace    https://github.com/__OWNER__/arena-ultimate
// @version      1.4.2
// @author       __OWNER__
// @license      MIT
// @description  One elegant, draggable toolbar that turns arena.ai into a pro workspace: collapsible code, copy buttons, smart auto-scroll, Persian typography, summary prompts, command palette, session export, prompt library, bookmarks, token stats, answer diff, FPS meter, voice typing, highlights, reading mode and a self-healing watchdog.
// @description:fa  یک نوار ابزار شیک و قابل‌جابه‌جایی که arena.ai را به یک محیط حرفه‌ای تبدیل می‌کند: جمع‌شونده‌ی کدها، کپی هوشمند، اسکرول خودکار، فونت فارسی، پرامپت خلاصه، پالت فرمان، صادرات مکالمه، کتابخانهٔ پرامپت، نشانک، آمار توکن، مقایسهٔ پاسخ‌ها، متر FPS، دیکتهٔ صوتی، هایلایت و حالت مطالعه — به‌همراه نگهبان خودترمیم.
// @description:en  One elegant, draggable toolbar that turns arena.ai into a pro workspace (code folding, smart copy, auto-scroll, Persian typography, exports, bookmarks, stats, diff, voice, highlights).
// @match        *://arena.ai/*
// @match        *://*.arena.ai/*
// @match        *://lmarena.ai/*
// @match        *://*.lmarena.ai/*
// @match        *://chat.lmsys.org/*
// @icon         https://arena.ai/favicon.ico
// @homepageURL  https://github.com/__OWNER__/arena-ultimate
// @supportURL   https://github.com/__OWNER__/arena-ultimate/issues
// @updateURL    https://raw.githubusercontent.com/__OWNER__/arena-ultimate/main/release/Arena-Ultimate.user.js
// @downloadURL  https://raw.githubusercontent.com/__OWNER__/arena-ultimate/main/release/Arena-Ultimate.user.js
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_addStyle
// @run-at       document-start
// ==/UserScript==

/* ═══════════════════════════════════════════════════════════════════════════
   ARENA.AI — ULTIMATE SUITE  ·  v1.4.2
   ───────────────────────────────────────────────────────────────────────────
   A single, modular userscript that replaces six separate scripts:

     1. Collapsible Code Blocks      → module `collapse`
     2. DOM Performance Optimizer    → module `perf`
     3. Floating Copy Buttons        → module `copy`
     4. Auto-Scroll (stick bottom)   → module `scroll`
     5. Persian Segoe UI + sizing    → module `font`
     6. Summary prompt button        → module `prompt`

   PLUS the new "suite layer":

     · Kernel        — shared config (GM storage), bus, registry, lifecycle
     · Toolbar       — one elegant row: drag, 8-point snap, layouts (dock/cluster/pill), mini mode
     · Palette       — Ctrl/⌘+K command palette (search every action)
     · Menus         — grouped drop-downs with rich items
     · HUD           — slim status bar (auto-scroll state, msgs ratio, engine mode)
     · Hotkeys       — all legacy shortcuts preserved + a shortcut sheet
     · Settings      — full control center, persisted, live-applied
     · Diag          — in-app diagnostics, run-log, export/copy

   DESIGN RULES (senior-engineer edition)
     · Never touch React-managed DOM while the tab is hidden (hydration safety).
     · All our UI lives in one container; inject once; adopt-or-rebuild on rerender.
     · Modules are isolated: failures degrade gracefully, never break each other.
     · RTL-first typography, LTR code — icons + Persian labels.
   ═══════════════════════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  // ═══════════════════════════════════════════════════════════════════════
  // FATAL-GUARD — the whole suite runs inside this try/catch.
  // If ANY top-level statement throws (e.g. document.body is still null at
  // @run-at document-start), we still: log the reason, show a red badge and
  // expose a minimal rescue API. Never a silent "nothing happens".
  // ═══════════════════════════════════════════════════════════════════════
  try {

  // ── Tampermonkey multi-sandbox shim ─────────────────────────────────────
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

  // ═══════════════════════════════════════════════════════════════════════
  // 0 · CONSTANTS
  // ═══════════════════════════════════════════════════════════════════════
  const VERSION = '1.4.2';
  const NS = 'au';                       // prefix for ids/classes
  const STORE_KEY = 'arena_ultimate_settings_v2';
  const Z = 2147483000;                  // base z-index

  const log = (...a) => { if (window.__AU_DEBUG) console.log('%c[AU]', 'color:#8ab4f8', ...a); };

  // ═══════════════════════════════════════════════════════════════════════
  // 0.1 · SAFETY LAYER — everything here must never throw
  // ═══════════════════════════════════════════════════════════════════════

  /** Ring buffer of runtime errors — surfaced in the rescue panel. */
  const errBuf = [];
  function pushErr(what, where) {
    try {
      errBuf.push({ t: new Date().toISOString().slice(11, 19), what: String(what).slice(0, 400), where: where ? String(where).slice(0, 160) : '' });
      if (errBuf.length > 40) errBuf.shift();
    } catch (_) {}
  }
  window.addEventListener('error', (e) => pushErr(e?.error?.stack || e?.message || 'error', e?.filename));
  window.addEventListener('unhandledrejection', (e) => pushErr(e?.reason?.stack || e?.reason || 'rejection'));

  // Console rescue path must exist before anything else can fail.
  try {
    W.ArenaUltimate = {
      version: VERSION,
      loaded: false,
      errors: errBuf,
      health: () => ({ booted: false, phase: 'loading', version: VERSION, errors: errBuf.slice(-8) }),
      rescue: () => { try { alert('Arena Ultimate هنوز بوت نشده — خطاها:\n' + JSON.stringify(errBuf.slice(-3), null, 2)); } catch (_) {} },
      boot: () => { try { location.reload(); } catch (_) {} },
      rebuild: () => { try { location.reload(); } catch (_) {} },
    };
  } catch (_) {}

  /**
   * Trusted Types / strict-CSP compatibility.
   * If the page enforces Trusted Types, every `innerHTML = "…"` throws and the
   * whole UI would silently fail to build. We install a pass-through fallback
   * that only engages when the native setter throws.
   */
  function installHTMLFallback() {
    try {
      const probe = document.createElement('div');
      let blocked = false;
      try { probe.innerHTML = '<b>x</b>'; blocked = !probe.firstChild; } catch (_) { blocked = true; }
      if (!blocked) return;
      const desc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
      if (!desc || !desc.set || desc.configurable === false) return;
      Object.defineProperty(Element.prototype, 'innerHTML', {
        configurable: true,
        enumerable: desc.enumerable,
        get: desc.get,
        set(value) {
          try { desc.set.call(this, value); return; } catch (_) {
            try {
              const doc = new DOMParser().parseFromString('<!doctype html><body>' + String(value), 'text/html');
              this.replaceChildren(...Array.from(doc.body.childNodes).map((n) => document.importNode(n, true)));
            } catch (_) {
              this.textContent = String(value).replace(/<[^>]*>/g, '');
            }
          }
        },
      });
      console.info('%c[AU] Trusted-Types fallback installed', 'color:#fbbf24');
    } catch (_) {}
  }
  // run as early as possible (documentElement exists at document-start)
  installHTMLFallback();

  /** Are we running inside an iframe? (ad frames must not boot the suite) */
  const IN_FRAME = (() => { try { return window.top !== window.self; } catch (_) { return true; } })();

  // ── tiny DOM helpers ───────────────────────────────────────────────────
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const el = (tag, cls, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  };
  const elx = (tag, cls) => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };
  const raf = (fn) => requestAnimationFrame(fn);
  const rid = (fn) => requestAnimationFrame(fn);
  const now = () => performance.now();
  const isVisibleTab = () => document.visibilityState === 'visible';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const debounce = (fn, ms) => { let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); }; };
  const throttleRAF = (fn) => {
    let queued = false, lastArgs;
    return (...args) => {
      lastArgs = args;
      if (queued) return;
      queued = true;
      raf(() => { queued = false; fn(...lastArgs); });
    };
  };
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const MOD = isMac ? '⌘' : 'Ctrl';
  const ALT = isMac ? '⌥' : 'Alt';

  // ═══════════════════════════════════════════════════════════════════════
  // 1 · ICON LIBRARY — every action carries its own distinct glyph
  // ═══════════════════════════════════════════════════════════════════════
  const IC = {
    // brand / launcher
    logo: 'M12 2.6l2.6 6.1 6.6.5-5 4.3 1.5 6.5L12 16.7 6.3 20l1.5-6.5-5-4.3 6.6-.5z',
    grip: 'M9 6.5h.01M15 6.5h.01M9 12h.01M15 12h.01M9 17.5h.01M15 17.5h.01',
    palette: 'M12 3a9 9 0 1 0 9 9h-2a7 7 0 1 1-7-7V3z|M13 2v5h5|M15 11h6',
    // panel / layout
    panel: 'M4 5h16v14H4z|M4 9h16|M9 9v10',
    layout: 'M3 3h7v7H3z|M14 3h7v4h-7z|M14 10h7v11h-7z|M3 13h7v8H3z',
    dockBottom: 'M3 4h18v16H3z|M3 15h18',
    cluster: 'M5 5h6v6H5z|M13 5h6v6h-6z|M5 13h6v6H5z|M13 13h6v6h-6z',
    pill: 'M5 12h14',
    mini: 'M8 6l-4 6 4 6|M16 6l4 6-4 6',
    close: 'M18 6L6 18|M6 6l12 12',
    check: 'M20 6L9 17l-5-5',
    // collapse module
    collapseAll: 'M7 4l5 5 5-5|M7 20l5-5 5 5',
    expandAll: 'M7 9l5-5 5 5|M7 15l5 5 5-5',
    chevUp: 'M18 15l-6-6-6 6',
    chevDown: 'M6 9l6 6 6-6',
    fold: 'M4 7h16|M8 12l4 4 4-4|M8 5v5h8V5',
    // copy module
    copy: 'M8 8h12v12H8z|M4 16V4h12',
    copies: 'M8 8h9v9H8z|M5 14V5h9',
    codeCopy: 'M8 8h12v12H8z|M4 16V4h12|M11 13l-2 2 2 2|M17 13l2 2-2 2',
    userCopy: 'M12 8a3 3 0 1 0 0 6 3 3 0 0 0 0-6z|M5 20c1-3.4 3.8-5 7-5s6 1.6 7 5',
    aiCopy: 'M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8z|M18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z',
    check2: 'M20 6L9 17l-5-5',
    // perf module
    bolt: 'M13 2L4 14h6l-1 8 9-12h-6z',
    broom: 'M4 20l6-6|M9 11l4 4|M13 9l4-4 2 2-4 4|M6 18l2 2',
    eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z|M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    eyeOff: 'M3 3l18 18|M10.6 5.1A10.9 10.9 0 0 1 12 5c6.5 0 10 7 10 7a17.3 17.3 0 0 1-3.2 4.2|M6.6 6.6C3.9 8.3 2 12 2 12s3.5 7 10 7a10.7 10.7 0 0 0 4.4-.9',
    layers: 'M12 3l9 5-9 5-9-5z|M3 13l9 5 9-5',
    // scroll module
    arrowDown: 'M12 4v14|M6 12l6 6 6-6',
    pause: 'M8 5h3v14H8z|M13 5h3v14h-3z',
    scroll: 'M12 3v18|M8 7l4-4 4 4|M8 17l4 4 4-4',
    // font module
    fontFa: 'M5 20L10 5h4l5 15|M7.5 14h9|M3 20h4|M17 20h4',
    fontAb: 'M4 20L9 5h3v15|M9 5h7|M4 20h4',
    textAa: 'M3 17L8 5h2l5 12|M5 13h8|M15 17c0-2 1.5-3 3-3s3 1 3 3-3 3-3 3h3',
    zoomIn: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z|M16.5 16.5L21 21|M8 11h6|M11 8v6',
    zoomOut: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z|M16.5 16.5L21 21|M8 11h6',
    reset: 'M3 12a9 9 0 1 0 3-6.7|M3 4v5h5',
    // prompt module
    send: 'M22 2L11 13|M22 2l-7 20-4-9-9-4z',
    sendPlus: 'M22 2L11 13|M22 2l-7 20-4-9-9-4z|M16 6h6|M19 3v6',
    save: 'M5 3h11l5 5v13H5z|M8 3v6h8V3|M8 21v-8h8v8',
    eraser: 'M7 21L3.3 17.3a2 2 0 0 1 0-2.8L13 5l6 6-7.4 7.4|M9 9l6 6|M22 21H7',
    flask: 'M10 2v6l-5.5 10a2 2 0 0 0 1.8 3h11.4a2 2 0 0 0 1.8-3L14 8V2|M8.5 2h7|M7 15h10',
    gear: 'M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z|M19.4 13.5a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.9 2.9l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V20a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.9-2.9l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H2a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.9-2.9l.1.1a1.7 1.7 0 0 0 1.9.3H8a1.7 1.7 0 0 0 1-1.5V2a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.9 2.9l-.1.1a1.7 1.7 0 0 0-.3 1.9V8a1.7 1.7 0 0 0 1.5 1H22a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
    sliders: 'M4 6h10|M18 6h2|M4 12h4|M12 12h8|M4 18h12|M20 18h0|M14 4v4|M8 10v4|M16 16v4',
    keyboard: 'M2 6h20v12H2z|M6 10h.01M10 10h.01M14 10h.01M18 10h.01M6 14h.01M18 14h.01|M9 14h6',
    question: 'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3|M12 17h.01|M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
    info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M12 8h.01|M11 12h1v4h1',
    chevRight: 'M9 6l6 6-6 6',
    chevLeft: 'M15 6l-6 6 6 6',
    external: 'M14 3h7v7|M21 3l-9 9|M19 14v7H3V5h7',
    // outline module
    outline: 'M4 6h16|M4 12h10|M4 18h13',
    message: 'M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
    // verdict helpers
    thumbsUp: 'M7 11v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1z|M7 11l4-8a2 2 0 0 1 2 2v4h5.4a2 2 0 0 1 2 2.4l-1.2 6a2 2 0 0 1-2 1.6H7',
    thumbsDown: 'M17 13V4h3a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1z|M17 13l-4 8a2 2 0 0 1-2-2v-4H5.6a2 2 0 0 1-2-2.4l1.2-6a2 2 0 0 1 2-1.6H17',
    tie: 'M4 8h16v8H4z|M9 12h6',
    trophy: 'M8 4h8v5a4 4 0 0 1-8 0z|M8 6H5a3 3 0 0 0 3 3|M16 6h3a3 3 0 0 1-3 3|M12 13v4|M8 21h8|M10 17h4v4h-4z',
    flag: 'M5 21V4|M5 4c4-2 8 2 12 0v9c-4 2-8-2-12 0',
    plus: 'M12 5v14|M5 12h14',
    minus: 'M5 12h14',
    play: 'M7 4l13 8-13 8z',
    stop: 'M6 6h12v12H6z',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z|M16.5 16.5L21 21',
    sparkles: 'M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8z|M19 15l.8 1.9L21.7 17.7l-1.9.8L19 20.4l-.8-1.9-1.9-.8 1.9-.8z',
    pin: 'M9 4h6l-1 6 4 4H6l4-4z|M12 14v7',
    clipboardList: 'M9 4h6v3H9z|M8 4H6v17h12V4h-2|M9 11h6|M9 15h4',
    trash: 'M4 7h16|M9 7V4h6v3|M6 7l1 14h10l1-14|M10 11v6|M14 11v6',
    download: 'M12 3v12|M7 10l5 5 5-5|M4 21h16',
    upload: 'M12 21V9|M7 14l5-5 5 5|M4 3h16',
    // HUD
    dot: 'M12 12h.01',
  };

  function svg(inner, size = 18, sw = 1.8) {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${
      inner.split('|').map(d => `<path d="${d}"/>`).join('')
    }</svg>`;
  }
  function icon(name, size = 18, sw = 1.8) {
    const d = IC[name] || IC.info;
    // filled special-cases
    if (name === 'logo' || name === 'sparkles') {
      return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="currentColor" stroke="none" aria-hidden="true">${
        d.split('|').map(p => `<path d="${p}"/>`).join('')
      }</svg>`;
    }
    if (name === 'play') return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="currentColor" stroke="none"><path d="${d}"/></svg>`;
    return svg(d, size, sw);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 1b · UI LANGUAGE — Persian only (locked)
  // ───────────────────────────────────────────────────────────────────────
  // v1.4.1: the bilingual engine was removed on purpose. Keeping a single
  // language means: no translation tree-walk, no MutationObserver, no
  // dictionary in memory — measurable savings on every page load.
  // The shape is kept so existing call sites keep working.
  // ═══════════════════════════════════════════════════════════════════════
  const i18n = {
    lang: 'fa',
    isEn: false,
    t: (s) => s,
    set: () => {},
    init: () => {},
  };

  // ═══════════════════════════════════════════════════════════════════════
  // 2 · STORAGE — GM_* with graceful fallbacks
  // ═══════════════════════════════════════════════════════════════════════
  const store = {
    get(key, fallback) {
      try { if (typeof GM_getValue === 'function') { const v = GM_getValue(key, undefined); if (v !== undefined) return v; } }
      catch (_) {}
      try { const raw = localStorage.getItem('au:' + key); if (raw !== null) return JSON.parse(raw); } catch (_) {}
      return fallback;
    },
    set(key, value) {
      try { if (typeof GM_setValue === 'function') { GM_setValue(key, value); return true; } } catch (_) {}
      try { localStorage.setItem('au:' + key, JSON.stringify(value)); return true; } catch (_) { return false; }
    },
    del(key) {
      try { if (typeof GM_deleteValue === 'function') { GM_deleteValue(key); } } catch (_) {}
      try { localStorage.removeItem('au:' + key); } catch (_) {}
    },
  };

  // ═══════════════════════════════════════════════════════════════════════
  // 3 · DEFAULT SETTINGS — schema-driven, one object rules everything
  // ═══════════════════════════════════════════════════════════════════════
  const DEFAULTS = {
    // appearance / toolbar
    layout: 'dock',              // dock | cluster | pill
    edge: 'bottom',              // dock anchor edge: bottom | top
    align: 'end',                // dock/layout alignment: start | center | end
    mini: false,                 // collapsed pill
    autoHide: true,              // auto-hide when scrolling down
    opacity: 0.96,
    pos: null,                   // custom free position {x,y} (override layout)
    launcher: true,              // floating launcher when toolbar hidden
    hud: true,                   // status HUD widget
    // collapse
    collapse: true,
    autoCollapse: false,         // auto-collapse new code blocks
    collapseHints: true,         // hover hints on code headers
    collapseShowFooter: true,    // floating per-block collapse rail
    // perf
    perf: false,                 // master switch for optimizer
    perfVisibleMessages: 6,
    perfFlatten: true,
    perfKillTransitions: true,
    perfKillBlurs: true,
    perfContainment: true,
    perfAutoClean: true,
    // copy
    copy: true,
    copyCodeColumn: true,
    copyUser: true,
    copyAi: true,
    copyAiCarousel: false,
    // scroll
    scroll: true,
    scrollStartOn: true,         // stick-to-bottom active by default
    scrollNearPx: 90,
    // font
    font: true,
    fontFaScale: 100,            // %
    fontZoom: 100,               // %
    // prompt
    prompt: true,
    promptText: '',
    promptSelector: '',
    promptAutoSend: false,
    // drag & layout behaviour
    locked: false,               // freeze dock position (no accidental drag)
    snap: true,                  // magnetic edge snapping while dragging
    // professional tools
    draft: true,                 // auto-save composer drafts
    draftAutoRestore: false,     // auto-restore draft when composer is empty
    search: true,                // in-chat search overlay
    quote: true,                 // quote-reply floating button
    tools: true,                 // tools widget on the dock
    // safety / performance governor
    lite: false,                 // force "lite" mode (no per-frame positioning)
    zen: true,
    governor: true,
    // misc
    toolbarHidden: false,        // toolbar tucked into launcher
    outline: true,
    hotkeys: true,
    // UI language is locked to Persian (see 1b)
    lang: 'fa',
    // settings panel placement: right | left | bottom | float
    sheetSide: 'right',
    sheetSize: 430,
    sheetPos: null,
    // ── v1.4.0 labs ──
    exportFormat: 'markdown',
    meter: false,
    voice: false,
    voiceLang: '',
    reading: false,
    export: true,
    library: true,
    bookmarks: true,
    stats: true,
    diff: true,
    vars: true,
    notes: true,
    scrollReArm: true,
    // hidden modules (advanced users can re-enable in settings)
    hiddenModules: [],
  };

  function sanitizeSettings(s) {
    try {
      const vw = innerWidth || 1200, vh = innerHeight || 800;
      // an off-screen saved position = invisible toolbar → reset it
      if (s.pos) {
        const p = s.pos;
        const bad = !p || !isFinite(p.x) || !isFinite(p.y) ||
          p.x < -30 || p.y < -30 || p.x > vw - 40 || p.y > vh - 40;
        if (bad) s.pos = null;
      }
      if (!(s.opacity >= 0.25)) s.opacity = 0.96;         // never invisible by accident
      if (s.toolbarHidden && !s.launcher) s.toolbarHidden = false;
      if (!['dock', 'cluster', 'pill'].includes(s.layout)) s.layout = 'dock';
      s.lang = 'fa';
      if (!['right', 'left', 'bottom', 'float'].includes(s.sheetSide)) s.sheetSide = 'right';
      if (!(s.sheetSize >= 320 && s.sheetSize <= 1100)) s.sheetSize = 430;
      if (s.sheetPos && (!isFinite(s.sheetPos.x) || !isFinite(s.sheetPos.y))) s.sheetPos = null;
      if (!['bottom', 'top'].includes(s.edge)) s.edge = 'bottom';
      if (!['start', 'center', 'end'].includes(s.align)) s.align = 'end';
    } catch (_) {}
    return s;
  }

  function loadSettings() {
    let saved = {};
    try { saved = store.get(STORE_KEY, {}) || {}; } catch (_) {}
    const merged = Object.assign({}, DEFAULTS, typeof saved === 'string' ? safeParse(saved) : saved);
    // dedupe against schema — drop unknown/legacy keys
    for (const k of Object.keys(merged)) if (!(k in DEFAULTS)) delete merged[k];
    return sanitizeSettings(merged);
  }
  function safeParse(s) { try { return JSON.parse(s) || {}; } catch (_) { return {}; } }

  const settings = loadSettings();

  // ═══════════════════════════════════════════════════════════════════════
  // 4 · EVENT BUS — modules talk without knowing each other
  // ═══════════════════════════════════════════════════════════════════════
  const bus = (() => {
    const map = new Map();
    return {
      on(ev, fn) { if (!map.has(ev)) map.set(ev, new Set()); map.get(ev).add(fn); return () => this.off(ev, fn); },
      off(ev, fn) { map.get(ev)?.delete(fn); },
      emit(ev, data) { map.get(ev)?.forEach((fn) => { try { fn(data); } catch (e) { console.warn('[AU] bus error', ev, e); } }); },
    };
  })();

  let _saveTimer = null;
  function saveSettings(patch = null, { silent = false } = {}) {
    if (patch) Object.assign(settings, patch);
    clearTimeout(_saveTimer);
    _saveTimer = setTimeout(() => { store.set(STORE_KEY, settings); if (!silent) bus.emit('settings:saved', settings); }, 120);
  }
  function setSetting(key, value) {
    if (settings[key] === value) return;
    settings[key] = value;
    saveSettings();
    bus.emit('settings:change', { key, value });
  }
  // ═══════════════════════════════════════════════════════════════════════
  // 5 · STYLESHEET — one premium theme, CSS-variable driven
  // ═══════════════════════════════════════════════════════════════════════
  const CSS = `
  /* style pipeline probe — verified at boot */
  #au-probe { position: fixed !important; visibility: hidden !important; width: 1px; height: 1px; left: -9999px; top: -9999px; }

  /* ultra-early badge: proves the script is alive before anything else renders */
  #au-early {
    position: fixed; left: 12px; bottom: 12px; z-index: 2147483600;
    width: 44px; height: 44px; border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    background: linear-gradient(140deg, #f6d79b, #e9c176 45%, #c98d3f);
    color: #241a09; font: 800 13px/1 var(--au-font, system-ui), sans-serif;
    box-shadow: 0 10px 30px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.45);
    pointer-events: none; opacity: .95; letter-spacing: .3px;
  }

  :root {
    --au-accent: #e9c176;
    --au-accent-2: #d99a4e;
    --au-bg: #0c0e13;
    --au-bg-2: #11141b;
    --au-surface: rgba(15, 18, 25, .92);
    --au-surface-2: rgba(22, 26, 36, .96);
    --au-surface-solid: #10151d;
    --au-border: rgba(255, 255, 255, .085);
    --au-border-strong: rgba(255, 255, 255, .16);
    --au-text: #f2ede3;
    --au-text-dim: #a7adba;
    --au-text-faint: #6d7482;
    --au-green: #34d399;
    --au-amber: #fbbf24;
    --au-red: #f87171;
    --au-blue: #7ea6ff;
    --au-radius: 14px;
    --au-shadow: 0 14px 40px rgba(0, 0, 0, .55), 0 2px 10px rgba(0, 0, 0, .35);
    --au-font: "Vazirmatn", "Segoe UI", Tahoma, "Iranian Sans", system-ui, -apple-system, sans-serif;
    --au-mono: ui-monospace, "Cascadia Code", "Segoe UI Mono", Consolas, monospace;
  }

  /* ─────────── root wrappers ─────────── */
  #au-root { position: fixed; inset: 0; z-index: ${Z}; pointer-events: none; font-family: var(--au-font); direction: rtl; }
  #au-root * { box-sizing: border-box; }
  #au-root .au-hit { pointer-events: auto; }
  body.au-noblur #au-root .au-glass,
  body.au-noblur #au-root .au-dock,
  body.au-noblur #au-root .au-menu,
  body.au-noblur #au-root .au-sheet,
  body.au-noblur #au-root .au-chip,
  body.au-noblur #au-root .au-hud {
    backdrop-filter: none !important; -webkit-backdrop-filter: none !important;
    background: var(--au-surface-2) !important;
  }

  /* ─────────── DOCK (main toolbar) ─────────── */
  .au-dock {
    position: fixed; display: flex; align-items: center; gap: 3px;
    padding: 5px 7px; border-radius: 999px;
    background: linear-gradient(var(--au-surface), var(--au-surface)) padding-box,
                linear-gradient(135deg, rgba(233,193,118,.55), rgba(233,193,118,.06) 34%, rgba(126,166,255,.30) 78%, rgba(233,193,118,.35)) border-box;
    border: 1px solid transparent;
    backdrop-filter: blur(10px) saturate(1.15); -webkit-backdrop-filter: blur(10px) saturate(1.15);
    box-shadow: var(--au-shadow);
    color: var(--au-text); direction: ltr; opacity: var(--au-op, 1);
    transition: opacity .22s ease, transform .22s ease, box-shadow .2s ease;
    user-select: none; -webkit-user-select: none; touch-action: none;
    max-width: calc(100vw - 16px);
  }
  .au-dock[data-layout="cluster"] { flex-direction: column; border-radius: 22px; padding: 7px 5px; }
  .au-dock[data-layout="pill"]    { flex-direction: column; border-radius: 999px; padding: 7px 5px; gap: 2px; }
  .au-dock.au-dragging { cursor: grabbing; box-shadow: 0 22px 60px rgba(0,0,0,.65), 0 0 0 1.5px rgba(233,193,118,.45); }
  .au-dock.au-hop { animation: au-hop .32s cubic-bezier(.2,1.6,.4,1); }
  @keyframes au-hop { 0%{transform:scale(1)} 35%{transform:scale(1.075)} 100%{transform:scale(1)} }
  .au-dock.au-autohide { opacity: .16 !important; }
  .au-dock.au-autohide:hover { opacity: var(--au-op, 1) !important; }
  .au-dock pre, .au-dock code { font-family: var(--au-mono); }

  /* brand chip inside dock */
  .au-brand {
    display: flex; align-items: center; justify-content: center; gap: 0;
    width: 34px; height: 30px; border-radius: 9px; margin-right: 1px; cursor: grab;
    color: var(--au-accent); flex: 0 0 auto; position: relative;
  }
  .au-brand:hover { background: rgba(233,193,118,.10); }
  .au-brand:active { cursor: grabbing; }
  .au-brand::after {
    content: ""; position: absolute; right: -4px; top: 4px; bottom: 4px; width: 1px;
    background: linear-gradient(180deg, transparent, var(--au-border-strong), transparent);
  }
  .au-dock[data-layout="cluster"] .au-brand { margin: 0 0 2px 0; }
  .au-dock[data-layout="cluster"] .au-brand::after,
  .au-dock[data-layout="pill"] .au-brand::after {
    right: 5px; left: 5px; top: auto; bottom: -3px; width: auto; height: 1px;
  }
  .au-dock[data-layout="cluster"] .au-sep,
  .au-dock[data-layout="pill"] .au-sep {
    width: 18px; height: 1px; margin: 3px auto;
  }

  /* icon button */
  .au-btn {
    position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 5px;
    min-width: 32px; height: 32px; padding: 0 7px; border-radius: 10px;
    border: 1px solid transparent; background: transparent; color: var(--au-text-dim);
    cursor: pointer; font-family: inherit; flex: 0 0 auto;
    transition: background .14s ease, color .14s ease, border-color .14s ease, transform .1s ease;
    -webkit-tap-highlight-color: transparent;
  }
  .au-btn:hover { background: rgba(255, 255, 255, .075); color: var(--au-text); }
  .au-btn:active { transform: scale(.93); }
  .au-btn:focus-visible { outline: 2px solid var(--au-accent); outline-offset: 1px; }
  .au-btn[data-active="1"] { color: var(--au-accent); background: rgba(233,193,118,.105); border-color: rgba(233,193,118,.22); }
  .au-btn[data-warn="1"] { color: var(--au-amber); }
  .au-btn svg { display: block; }
  .au-btn .au-lab { font-size: 11.5px; font-weight: 600; letter-spacing: .1px; padding-inline-end: 1px; max-width: 92px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .au-btn .au-key { font-size: 9.5px; color: var(--au-text-faint); font-weight: 500; }

  /* state badge dot */
  .au-badge {
    position: absolute; top: 4px; right: 4px; width: 6px; height: 6px; border-radius: 50%;
    background: var(--au-text-faint); opacity: 0; transform: scale(.4); transition: all .18s ease;
    box-shadow: 0 0 7px currentColor;
  }
  .au-btn[data-dot="on"] .au-badge  { opacity: 1; transform: scale(1); background: var(--au-green); color: var(--au-green); }
  .au-btn[data-dot="off"] .au-badge { opacity: 1; transform: scale(1); background: var(--au-amber); color: var(--au-amber); }
  .au-btn[data-dot="busy"] .au-badge { opacity: 1; transform: scale(1); background: var(--au-blue); color: var(--au-blue); animation: au-pulse 1.1s infinite; }
  @keyframes au-pulse { 0%,100%{opacity:1} 50%{opacity:.25} }

  .au-sep { width: 1px; height: 20px; margin: 0 2px; flex: 0 0 auto;
    background: linear-gradient(180deg, transparent, var(--au-border-strong), transparent); }

  /* collapsed pill (mini) */
  .au-dock[data-layout="pill"] .au-lab { display: none; }
  .au-dock[data-layout="pill"] .au-btn { padding: 0 5px; }
  .au-dock.au-mini .au-btn:not(.au-keep) { display: none; }
  .au-dock.au-mini .au-sep { display: none; }
  .au-dock.au-mini { padding: 5px 6px; }

  /* ─────────── LAUNCHER (when toolbar hidden) ─────────── */
  .au-launcher {
    position: fixed; width: 42px; height: 42px; border-radius: 50%;
    display: flex; align-items: center; justify-content: center; cursor: pointer;
    color: #241a09; background: linear-gradient(140deg, #f6d79b, var(--au-accent) 45%, #c98d3f);
    border: 1px solid rgba(255,255,255,.35);
    box-shadow: 0 10px 30px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.45);
    transition: transform .16s ease, box-shadow .16s ease;
  }
  .au-launcher:hover { transform: scale(1.08); box-shadow: 0 14px 38px rgba(0,0,0,.55), 0 0 0 4px rgba(233,193,118,.15); }
  .au-launcher svg { filter: drop-shadow(0 1px 0 rgba(255,255,255,.35)); }

  /* ─────────── generic glass surface ─────────── */
  .au-glass {
    background: var(--au-surface);
    backdrop-filter: blur(12px) saturate(1.2); -webkit-backdrop-filter: blur(12px) saturate(1.2);
    border: 1px solid var(--au-border); border-radius: var(--au-radius);
    box-shadow: var(--au-shadow); color: var(--au-text);
  }

  /* ─────────── MENUS ─────────── */
  .au-menu {
    position: fixed; min-width: 292px; max-width: min(360px, calc(100vw - 16px));
    background: var(--au-surface); backdrop-filter: blur(12px) saturate(1.2); -webkit-backdrop-filter: blur(12px) saturate(1.2);
    border: 1px solid var(--au-border-strong); border-radius: 16px; box-shadow: var(--au-shadow);
    color: var(--au-text); direction: rtl; padding: 8px;
    opacity: 0; transform: translateY(6px) scale(.985); transform-origin: bottom center;
    transition: opacity .16s ease, transform .16s ease; pointer-events: none;
    max-height: min(70vh, 560px); overflow: auto; scrollbar-width: thin;
  }
  .au-menu.au-open { opacity: 1; transform: none; pointer-events: auto; }
  .au-menu[data-pos="top"] { transform-origin: top center; transform: translateY(-6px) scale(.985); }
  .au-menu[data-pos="top"].au-open { transform: none; }
  .au-menu[data-pos="right"] { transform-origin: center right; }
  .au-menu[data-pos="right"].au-open { transform: none; }

  .au-menu-title {
    display: flex; align-items: center; gap: 8px; padding: 7px 10px 9px;
    font-size: 12px; font-weight: 700; letter-spacing: .2px; color: var(--au-text);
  }
  .au-menu-title .au-ic { color: var(--au-accent); }
  .au-menu-title .au-menu-sub { margin-inline-start: auto; font-size: 10px; color: var(--au-text-faint); font-weight: 500; direction: ltr; }
  .au-menu-sec { display: flex; align-items: center; gap: 6px; padding: 9px 10px 4px; font-size: 10px; font-weight: 700;
    letter-spacing: .8px; color: var(--au-text-faint); text-transform: uppercase; }
  .au-menu-sec::after { content: ""; height: 1px; flex: 1; background: var(--au-border); }

  .au-item {
    display: grid; grid-template-columns: 26px 1fr auto; align-items: center; gap: 10px;
    padding: 7px 8px; border-radius: 10px; cursor: pointer; border: 1px solid transparent;
    transition: background .12s ease, border-color .12s ease; min-height: 38px;
  }
  .au-item:hover { background: rgba(255,255,255,.065); }
  .au-item:active { transform: scale(.995); }
  .au-item .au-ic {
    display: flex; align-items: center; justify-content: center; width: 26px; height: 26px;
    border-radius: 7px; background: rgba(255,255,255,.055); color: var(--au-text-dim);
    border: 1px solid rgba(255,255,255,.05);
  }
  .au-item:hover .au-ic { color: var(--au-accent); border-color: rgba(233,193,118,.25); background: rgba(233,193,118,.09); }
  .au-item .au-tx { min-width: 0; }
  .au-item .au-t { font-size: 12.5px; font-weight: 600; color: var(--au-text); line-height: 1.35; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .au-item .au-d { font-size: 10.5px; color: var(--au-text-faint); line-height: 1.35; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 1px; }
  .au-item .au-tip { display: flex; align-items: center; gap: 6px; }
  .au-kbd {
    display: inline-block; padding: 1.5px 6px; border-radius: 5px; font-size: 9.5px; line-height: 1.4;
    color: var(--au-text-dim); background: rgba(255,255,255,.05); border: 1px solid var(--au-border-strong);
    border-bottom-width: 2px; font-family: var(--au-mono); direction: ltr;
  }
  .au-item .au-state { font-size: 11px; font-weight: 700; color: var(--au-text-faint); min-width: 34px; text-align: left; direction: ltr; }
  .au-item[data-on="1"] .au-state { color: var(--au-green); }
  .au-item[data-on="0"] .au-state { color: var(--au-text-faint); }
  .au-item .au-sw { width: 30px; height: 17px; border-radius: 999px; background: rgba(255,255,255,.1); position: relative; transition: background .16s ease; border: 1px solid var(--au-border-strong); }
  .au-item .au-sw::after { content: ""; position: absolute; top: 1.5px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: var(--au-text-dim); transition: all .16s ease; }
  .au-item[data-on="1"] .au-sw { background: rgba(52,211,153,.25); border-color: rgba(52,211,153,.45); }
  .au-item[data-on="1"] .au-sw::after { left: 15px; background: var(--au-green); }

  /* range inside menu */
  .au-range-row { padding: 8px 10px 10px; border-radius: 10px; }
  .au-range-row .au-rl { display: flex; justify-content: space-between; font-size: 11.5px; color: var(--au-text-dim); margin-bottom: 6px; }
  .au-range-row .au-rl b { color: var(--au-accent); font-family: var(--au-mono); font-size: 11px; }
  .au-range { -webkit-appearance: none; appearance: none; width: 100%; height: 4px; border-radius: 99px;
    background: linear-gradient(90deg, var(--au-accent) var(--fill, 50%), rgba(255,255,255,.12) var(--fill, 50%)); outline: none; }
  .au-range::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; border-radius: 50%;
    background: #fff; border: 2.5px solid var(--au-accent); box-shadow: 0 2px 8px rgba(0,0,0,.5); cursor: grab; }
  .au-range::-moz-range-thumb { width: 14px; height: 14px; border-radius: 50%; background: #fff; border: 2.5px solid var(--au-accent); cursor: grab; }

  /* ─────────── TOASTS ─────────── */
  .au-toasts { position: fixed; display: flex; flex-direction: column; align-items: center; gap: 8px; z-index: ${Z + 5}; pointer-events: none; }
  .au-toast {
    display: flex; align-items: center; gap: 9px; padding: 9px 14px; border-radius: 12px;
    background: var(--au-surface-2); border: 1px solid var(--au-border-strong); color: var(--au-text);
    font-size: 12.5px; font-weight: 600; box-shadow: var(--au-shadow); direction: rtl;
    animation: au-toast-in .22s cubic-bezier(.2,1.4,.4,1); max-width: min(480px, 92vw);
    backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
  }
  .au-toast .au-ic { color: var(--au-accent); display: flex; }
  .au-toast[data-kind="success"] .au-ic { color: var(--au-green); }
  .au-toast[data-kind="error"] .au-ic { color: var(--au-red); }
  .au-toast[data-kind="warn"] .au-ic { color: var(--au-amber); }
  .au-toast.au-out { animation: au-toast-out .2s ease forwards; }
  @keyframes au-toast-in { from { opacity: 0; transform: translateY(10px) scale(.96); } }
  @keyframes au-toast-out { to { opacity: 0; transform: translateY(8px) scale(.97); } }

  /* ─────────── CONFIRM ─────────── */
  .au-confirm-bg { position: fixed; inset: 0; background: rgba(4,6,10,.62);
    display: flex; align-items: center; justify-content: center; z-index: ${Z + 6}; animation: au-fade .15s ease; }
  @keyframes au-fade { from { opacity: 0; } }
  .au-confirm { width: min(380px, 92vw); padding: 18px; direction: rtl; animation: au-pop .18s cubic-bezier(.2,1.4,.4,1); }
  @keyframes au-pop { from { opacity: 0; transform: scale(.94); } }
  .au-confirm h4 { margin: 0 0 8px; font-size: 14.5px; }
  .au-confirm p { margin: 0 0 16px; font-size: 12px; color: var(--au-text-dim); line-height: 1.8; }
  .au-confirm .au-actions { display: flex; gap: 8px; justify-content: flex-start; }
  .au-cbtn { flex: 1; height: 36px; border-radius: 10px; cursor: pointer; font-family: inherit;
    font-size: 12.5px; font-weight: 700; border: 1px solid var(--au-border-strong);
    background: rgba(255,255,255,.05); color: var(--au-text); transition: all .14s ease; }
  .au-cbtn:hover { background: rgba(255,255,255,.1); }
  .au-cbtn[data-danger="1"] { background: rgba(248,113,113,.14); border-color: rgba(248,113,113,.45); color: #fecaca; }
  .au-cbtn[data-danger="1"]:hover { background: rgba(248,113,113,.22); }
  .au-cbtn[data-primary="1"] { background: linear-gradient(135deg, #f0cf8d, var(--au-accent-2)); border-color: rgba(233,193,118,.6); color: #241a09; }
  .au-cbtn[data-primary="1"]:hover { filter: brightness(1.07); }

  /* ─────────── SETTINGS SHEET ─────────── */
  .au-sheet-bg { position: fixed; inset: 0; background: rgba(4,6,10,.55);
    z-index: ${Z + 3}; opacity: 0; pointer-events: none; transition: opacity .2s ease; }
  .au-sheet-bg.au-open { opacity: 1; pointer-events: auto; }
  /* v1.3.1 — a closed sheet is REMOVED from the rendering tree.
     A persistent backdrop-filter element forces the browser to re-blur the
     whole page on every paint (streaming chat = total freeze). */
  .au-sheet-bg[hidden], .au-sheet[hidden] { display: none !important; }
  .au-sheet {
    position: fixed; top: 0; bottom: 0; width: min(430px, 94vw); z-index: ${Z + 4};
    /* opaque: visually the same, but zero backdrop passes while open/animating */
    background: var(--au-surface-solid, #0d1117);
    border-inline-start: 1px solid var(--au-border-strong); box-shadow: -20px 0 60px rgba(0,0,0,.55);
    color: var(--au-text); direction: rtl; display: flex; flex-direction: column;
    transition: transform .24s cubic-bezier(.25,.9,.3,1);
    contain: layout paint style;          /* never re-layout the page behind it */
  }
  .au-sheet.au-closing { pointer-events: none; }
  /* ── v1.4.1 · the panel can live on any edge, or float free ── */
  .au-sheet[data-side="bottom"] {
    top: auto; bottom: 0; left: 0; right: 0; width: auto; height: min(74vh, 640px);
    border-inline-start: none; border-top: 1px solid var(--au-border-strong);
    border-radius: 18px 18px 0 0; box-shadow: 0 -20px 60px rgba(0,0,0,.55);
    transform: translateY(105%);
  }
  .au-sheet[data-side="bottom"].au-open { transform: none; }
  .au-sheet[data-side="float"] {
    top: auto; bottom: auto; left: auto; right: auto;
    height: auto; max-height: 82vh; border-radius: 16px;
    border: 1px solid var(--au-border-strong); box-shadow: 0 24px 70px rgba(0,0,0,.62);
    transform: scale(.97); opacity: 0;
  }
  .au-sheet[data-side="float"].au-open { transform: none; opacity: 1; }
  .au-sheet-grip { position: absolute; inset-inline-start: 0; top: 0; bottom: 0; width: 9px;
    cursor: ew-resize; background: transparent; z-index: 2; }
  .au-sheet[data-side="float"] .au-sheet-grip,
  .au-sheet[data-side="bottom"] .au-sheet-grip { display: none; }
  .au-sheet-head { cursor: grab; }
  .au-sheet.au-dragging .au-sheet-head { cursor: grabbing; }
  .au-sheet.au-dragging { transition: none !important; }
  .au-sheet-size { width: 100%; accent-color: #e9c176; }
  .au-sidepick { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .au-sidepick button { background: rgba(255,255,255,.045); border: 1px solid var(--au-border);
    color: var(--au-text); border-radius: 10px; padding: 9px 4px; font: inherit; font-size: 11px;
    cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .au-sidepick button[data-on="1"] { background: rgba(233,193,118,.16); border-color: rgba(233,193,118,.45); color: #f0d9a8; }
  .au-sidepick button span { font-size: 14px; line-height: 1; }
  .au-sheet[data-side="right"] { right: 0; transform: translateX(105%); border-inline-start: none; border-inline-end: 1px solid var(--au-border-strong); }
  .au-sheet[data-side="left"]  { left: 0;  transform: translateX(-105%); }
  .au-sheet.au-open { transform: none; }
  .au-sheet-head { display: flex; align-items: center; gap: 10px; padding: 14px 16px; border-bottom: 1px solid var(--au-border); }
  .au-sheet-head .au-ic { color: var(--au-accent); }
  .au-sheet-head b { font-size: 14px; }
  .au-sheet-head small { color: var(--au-text-faint); font-size: 10.5px; font-family: var(--au-mono); direction: ltr; }
  .au-sheet-close { margin-inline-start: auto; }
  .au-sheet-tabs { display: flex; gap: 4px; padding: 10px 12px 0; overflow-x: auto; scrollbar-width: none; }
  .au-sheet-tabs::-webkit-scrollbar { display: none; }
  .au-tab { flex: 0 0 auto; padding: 6px 12px; border-radius: 999px; font-family: inherit; font-size: 11.5px; font-weight: 600;
    color: var(--au-text-dim); background: transparent; border: 1px solid transparent; cursor: pointer; transition: all .14s ease; }
  .au-tab:hover { color: var(--au-text); background: rgba(255,255,255,.05); }
  .au-tab.au-on { color: #241a09; background: linear-gradient(135deg, #f0cf8d, var(--au-accent-2)); border-color: rgba(233,193,118,.5); }
  .au-sheet-body { flex: 1; overflow-y: auto; padding: 12px 14px 20px; scrollbar-width: thin; }
  .au-section { margin-bottom: 14px; border: 1px solid var(--au-border); border-radius: 14px; background: rgba(255,255,255,.025); overflow: hidden; }
  .au-section-h { display: flex; align-items: center; gap: 9px; padding: 11px 13px; border-bottom: 1px solid var(--au-border);
    font-size: 12px; font-weight: 700; color: var(--au-text); background: rgba(255,255,255,.02); }
  .au-section-h .au-ic { color: var(--au-accent); }
  .au-section-h small { margin-inline-start: auto; font-size: 10px; color: var(--au-text-faint); font-weight: 500; }
  .au-row { display: flex; align-items: center; gap: 10px; padding: 9px 13px; border-bottom: 1px solid rgba(255,255,255,.045); }
  .au-row:last-child { border-bottom: none; }
  .au-row .au-row-t { flex: 1; min-width: 0; }
  .au-row .au-row-t b { display: block; font-size: 11.5px; font-weight: 600; color: var(--au-text); }
  .au-row .au-row-t small { display: block; font-size: 10px; color: var(--au-text-faint); margin-top: 2px; line-height: 1.5; }
  .au-row .au-row-c { flex: 0 0 auto; display: flex; align-items: center; gap: 6px; }
  .au-switch { width: 36px; height: 20px; border-radius: 999px; background: rgba(255,255,255,.1); border: 1px solid var(--au-border-strong);
    position: relative; cursor: pointer; transition: background .16s ease; flex: 0 0 auto; }
  .au-switch::after { content: ""; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%;
    background: var(--au-text-dim); transition: all .18s cubic-bezier(.3,1.4,.5,1); }
  .au-switch[data-on="1"] { background: rgba(52,211,153,.28); border-color: rgba(52,211,153,.5); }
  .au-switch[data-on="1"]::after { left: 18px; background: var(--au-green); }
  .au-num { display: flex; align-items: center; gap: 4px; }
  .au-num button { width: 22px; height: 22px; border-radius: 6px; border: 1px solid var(--au-border-strong); background: rgba(255,255,255,.05);
    color: var(--au-text); cursor: pointer; font-size: 13px; line-height: 1; }
  .au-num b { min-width: 26px; text-align: center; font-family: var(--au-mono); font-size: 11.5px; color: var(--au-accent); }
  .au-textin { width: 100%; border-radius: 10px; border: 1px solid var(--au-border-strong); background: rgba(2,4,10,.5);
    color: var(--au-text); padding: 9px 11px; font-family: inherit; font-size: 12px; line-height: 1.7; resize: vertical; min-height: 96px; }
  .au-textin:focus { outline: none; border-color: var(--au-accent); box-shadow: 0 0 0 3px rgba(233,193,118,.16); }
  .au-textin[dir="ltr"] { direction: ltr; text-align: left; font-family: var(--au-mono); font-size: 11px; min-height: unset; }
  .au-inline-actions { display: flex; gap: 6px; flex-wrap: wrap; padding: 10px 13px; }
  .au-act { display: inline-flex; align-items: center; gap: 5px; height: 30px; padding: 0 11px; border-radius: 9px;
    font-family: inherit; font-size: 11px; font-weight: 700; color: var(--au-text); cursor: pointer;
    border: 1px solid var(--au-border-strong); background: rgba(255,255,255,.05); transition: all .14s ease; }
  .au-act:hover { border-color: rgba(233,193,118,.45); color: var(--au-accent); }
  .au-act[data-primary="1"] { background: linear-gradient(135deg, #f0cf8d, var(--au-accent-2)); border-color: rgba(233,193,118,.55); color: #241a09; }
  .au-act[data-primary="1"]:hover { filter: brightness(1.07); color: #241a09; }
  .au-act[data-danger="1"]:hover { border-color: rgba(248,113,113,.55); color: var(--au-red); }
  .au-sheet-foot { padding: 10px 14px; border-top: 1px solid var(--au-border); display: flex; align-items: center; gap: 8px; font-size: 10px; color: var(--au-text-faint); }
  .au-sheet-foot .au-mono { font-family: var(--au-mono); direction: ltr; }
  .au-dotline { width: 6px; height: 6px; border-radius: 50%; background: var(--au-green); box-shadow: 0 0 8px var(--au-green); }

  /* ─────────── MODAL (shortcuts / about) ─────────── */
  .au-modal-bg { position: fixed; inset: 0; background: rgba(4,6,10,.66);
    z-index: ${Z + 7}; display: flex; align-items: center; justify-content: center; animation: au-fade .16s ease; }
  .au-modal { width: min(640px, 94vw); max-height: 84vh; overflow: auto; direction: rtl; padding: 18px; scrollbar-width: thin; animation: au-pop .2s cubic-bezier(.2,1.4,.4,1); }
  .au-modal h3 { margin: 0 0 4px; font-size: 15px; display: flex; align-items: center; gap: 8px; }
  .au-modal h3 .au-ic { color: var(--au-accent); }
  .au-modal .au-muted { color: var(--au-text-dim); font-size: 11px; margin: 0 0 14px; line-height: 1.8; }
  .au-keys { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 14px; }
  @media (max-width: 560px) { .au-keys { grid-template-columns: 1fr; } }
  .au-keyrow { display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 7px 10px; border-radius: 9px; background: rgba(255,255,255,.03); border: 1px solid rgba(255,255,255,.05); }
  .au-keyrow span { font-size: 11px; color: var(--au-text-dim); }
  .au-keyrow .au-tip { display: flex; gap: 4px; direction: ltr; }

  /* ─────────── HUD ─────────── */
  .au-hud {
    position: fixed; display: flex; align-items: center; gap: 8px; height: 26px; padding: 0 10px;
    border-radius: 999px; background: var(--au-surface); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
    border: 1px solid var(--au-border); box-shadow: 0 6px 18px rgba(0,0,0,.4);
    font-size: 10.5px; color: var(--au-text-dim); direction: ltr; font-family: var(--au-font);
    user-select: none; -webkit-user-select: none; white-space: nowrap; transition: opacity .2s ease;
  }
  .au-hud .au-hseg { display: flex; align-items: center; gap: 4px; }
  .au-hud .au-hseg svg { color: var(--au-text-faint); }
  .au-hud .au-hseg[data-on="1"] svg { color: var(--au-green); }
  .au-hud .au-hseg[data-on="1"] { color: var(--au-green); }
  .au-hud .au-hseg[data-on="0"] svg { color: var(--au-amber); }
  .au-hud .au-hdiv { width: 1px; height: 12px; background: var(--au-border-strong); }
  .au-hud .au-mono { font-family: var(--au-mono); }

  /* ─────────── CODE BLOCK RAIL (collapse + copy chips) ─────────── */
  .au-rail {
    position: absolute; right: 6px; top: 8px; z-index: 30; display: flex; flex-direction: column; align-items: center;
    gap: 4px; padding: 4px 3px; border-radius: 10px;
    background: rgba(12,14,19,.55); border: 1px solid rgba(255,255,255,.07);
    opacity: 0; transform: translateX(4px); transition: opacity .16s ease, transform .16s ease;
    pointer-events: none; direction: ltr;
  }
  .au-rail.au-show { opacity: 1; transform: none; pointer-events: auto; }
  .au-rail-btn {
    display: flex; align-items: center; justify-content: center; width: 26px; height: 26px;
    border-radius: 7px; border: none; background: transparent; color: var(--au-text-dim); cursor: pointer;
    transition: all .13s ease;
  }
  .au-rail-btn:hover { background: rgba(255,255,255,.12); color: #fff; }
  .au-rail-btn[data-copied="1"] { color: var(--au-green); }
  .au-rail-btn svg { pointer-events: none; }

  /* code header interaction (collapse via header click) */
  .au-code-header-fold { cursor: pointer; }
  .au-code-header-fold:hover { background: rgba(255,255,255,.045); }
  .au-fold-hint {
    position: absolute; left: 50%; top: 50%; transform: translate(-50%,-50%);
    display: flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 6px;
    font-family: var(--au-font); font-size: 10.5px; color: rgba(255,255,255,.75);
    background: rgba(10,12,17,.92); border: 1px solid rgba(255,255,255,.12);
    opacity: 0; pointer-events: none; transition: opacity .15s ease; white-space: nowrap; z-index: 5;
  }
  .au-code-header-fold:hover .au-fold-hint { opacity: 1; }
  .au-native-copy-hidden { display: none !important; }

  .au-collapsed-container { display: none !important; }

  /* ─────────── FLOATING MESSAGE COPY CHIP ─────────── */
  .au-chip {
    position: fixed; width: 34px; height: 34px; border-radius: 10px; z-index: ${Z - 10};
    display: flex; align-items: center; justify-content: center; cursor: pointer;
    color: rgba(255,255,255,.75); background: rgba(12,14,19,.82);
    backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
    border: 1px solid rgba(255,255,255,.14); box-shadow: 0 8px 22px rgba(0,0,0,.45);
    opacity: 0; visibility: hidden; transform: scale(.85); transition: all .15s ease;
  }
  .au-chip.au-on { opacity: .85; visibility: visible; transform: none; }
  .au-chip:hover { opacity: 1; border-color: rgba(233,193,118,.55); color: var(--au-accent); transform: scale(1.06); }
  .au-chip[data-kind="user"] { border-color: rgba(126,166,255,.4); }
  .au-chip[data-kind="user"]:hover { color: var(--au-blue); border-color: rgba(126,166,255,.75); }
  .au-chip[data-kind="ai"] { border-color: rgba(196,160,255,.35); }
  .au-chip[data-kind="ai"]:hover { color: #c9a7ff; border-color: rgba(196,160,255,.7); }
  .au-chip[data-ok="1"] { color: #0c1a12; background: var(--au-green); border-color: var(--au-green); opacity: 1; }
  .au-chip svg { pointer-events: none; }

  /* ─────────── OUTLINE (message navigator) ─────────── */
  .au-outline { position: fixed; width: 300px; max-height: 60vh; overflow: auto; z-index: ${Z + 2};
    padding: 8px; direction: rtl; scrollbar-width: thin; }
  .au-outline-item { display: flex; gap: 9px; align-items: flex-start; padding: 8px 9px; border-radius: 10px; cursor: pointer; }
  .au-outline-item:hover { background: rgba(255,255,255,.06); }
  .au-outline-role { flex: 0 0 auto; width: 24px; height: 24px; border-radius: 7px; display: flex; align-items: center; justify-content: center;
    background: rgba(126,166,255,.12); color: var(--au-blue); border: 1px solid rgba(126,166,255,.25); }
  .au-outline-item[data-role="ai"] .au-outline-role { background: rgba(196,160,255,.1); color: #c9a7ff; border-color: rgba(196,160,255,.28); }
  .au-outline-item[data-role="code"] .au-outline-role { background: rgba(233,193,118,.1); color: var(--au-accent); border-color: rgba(233,193,118,.3); }
  .au-outline-text { font-size: 11px; color: var(--au-text-dim); line-height: 1.65;
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .au-outline-item:hover .au-outline-text { color: var(--au-text); }

  /* ─────────── VERDICT PICKER ─────────── */
  .au-verdict { display: inline-flex; align-items: center; gap: 3px; padding: 3px; border-radius: 999px;
    background: rgba(10,12,17,.5); border: 1px solid rgba(255,255,255,.1); direction: ltr; }
  .au-verdict-btn { display: flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 999px;
    border: none; background: transparent; color: var(--au-text-dim); cursor: pointer; transition: all .13s ease; }
  .au-verdict-btn:hover { background: rgba(255,255,255,.12); color: #fff; }
  .au-verdict-btn[data-picked="1"] { background: rgba(233,193,118,.25); color: var(--au-accent); }

  /* ─────────── scroll pause bubble ─────────── */
  .au-pausebub { position: fixed; bottom: 100px; left: 50%; transform: translateX(-50%);
    display: flex; align-items: center; gap: 7px; height: 30px; padding: 0 13px; border-radius: 999px;
    background: rgba(251,191,36,.13); border: 1px solid rgba(251,191,36,.4); color: var(--au-amber);
    font-size: 11px; font-weight: 600; direction: rtl; z-index: ${Z + 2}; cursor: pointer;
    animation: au-toast-in .2s ease; }
  .au-pausebub:hover { background: rgba(251,191,36,.2); }

  /* ─────────── misc ─────────── */
  .au-hidden { display: none !important; }
  .au-mono { font-family: var(--au-mono); direction: ltr; unicode-bidi: embed; }
  .au-hr { height: 1px; background: var(--au-border); margin: 6px 4px; }
  .au-scroll-top-badge { position: fixed; right: 16px; bottom: 108px; width: 34px; height: 34px; border-radius: 50%;
    display: flex; align-items: center; justify-content: center; cursor: pointer; color: var(--au-text-dim);
    background: var(--au-surface); border: 1px solid var(--au-border-strong); box-shadow: var(--au-shadow);
    opacity: 0; visibility: hidden; transition: all .18s ease; z-index: ${Z - 5}; }
  .au-scroll-top-badge.au-on { opacity: .9; visibility: visible; }
  .au-scroll-top-badge:hover { color: var(--au-accent); border-color: rgba(233,193,118,.5); }

  /* ─────────── DRAG SNAP GUIDES ─────────── */
  .au-guide { position: fixed; z-index: ${Z + 8}; pointer-events: none; display: none; }
  .au-guide.au-v { width: 0; border-left: 1.5px dashed rgba(233,193,118,.75); top: 0; bottom: 0; }
  .au-guide.au-h { height: 0; border-top: 1.5px dashed rgba(233,193,118,.75); left: 0; right: 0; }
  .au-guide.au-on { display: block; }

  /* ─────────── ZEN / FOCUS ─────────── */
  html.au-zen aside, html.au-zen nav, html.au-zen [data-sidebar],
  html.au-zen #chat-area > .flex-shrink-0.border-b, html.au-zen header.site-header {
    display: none !important;
  }
  html.au-zen [data-radix-scroll-area-viewport] > div {
    max-width: min(1120px, 96vw) !important; margin-inline: auto !important;
  }
  html.au-zen [data-radix-scroll-area-viewport] { padding-top: 6px; }
  html.au-zen body { background: #07080c; }

  /* ─────────── IN-CHAT SEARCH ─────────── */
  ::highlight(au-search) { background: rgba(233,193,118,.32); color: inherit; }
  ::highlight(au-search-current) { background: rgba(233,193,118,.9); color: #1a1206; }
  .au-mark { background: rgba(233,193,118,.32); border-radius: 3px; color: inherit; }
  .au-mark.au-current { background: rgba(233,193,118,.9); color: #1a1206; }
  .au-search {
    position: fixed; top: 14px; left: 50%; transform: translateX(-50%) translateY(-8px);
    z-index: ${Z + 9}; display: flex; align-items: center; gap: 8px; padding: 7px 9px 7px 12px;
    border-radius: 14px; min-width: 340px; max-width: min(560px, 94vw);
    background: var(--au-surface-2); backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px);
    border: 1px solid var(--au-border-strong); box-shadow: var(--au-shadow);
    direction: rtl; opacity: 0; pointer-events: none; transition: all .16s ease;
  }
  .au-search.au-on { opacity: 1; transform: translateX(-50%); pointer-events: auto; }
  .au-search input {
    flex: 1; background: transparent; border: none; outline: none; color: var(--au-text);
    font-family: inherit; font-size: 12.5px; min-width: 80px;
  }
  .au-search .au-scount { font-family: var(--au-mono); font-size: 10.5px; color: var(--au-text-faint); direction: ltr; white-space: nowrap; }
  .au-search .au-sbtn {
    width: 26px; height: 26px; border-radius: 8px; border: 1px solid var(--au-border);
    background: rgba(255,255,255,.04); color: var(--au-text-dim); display: flex; align-items: center; justify-content: center; cursor: pointer;
  }
  .au-search .au-sbtn:hover { color: var(--au-accent); border-color: rgba(233,193,118,.45); }

  /* ─────────── QUOTE REPLY ─────────── */
  .au-quote {
    position: fixed; z-index: ${Z + 6}; display: none; align-items: center; gap: 5px;
    height: 28px; padding: 0 10px; border-radius: 999px; cursor: pointer;
    background: var(--au-surface-2); border: 1px solid rgba(233,193,118,.45);
    color: var(--au-accent); font: 600 11px var(--au-font); direction: rtl;
    box-shadow: 0 8px 22px rgba(0,0,0,.45); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
    animation: au-pop .14s cubic-bezier(.2,1.4,.4,1);
  }
  .au-quote:hover { background: rgba(233,193,118,.16); }
  .au-quote.au-on { display: inline-flex; }

  /* ─────────── DRAFT CHIP ─────────── */
  .au-draft {
    position: fixed; z-index: ${Z + 2}; display: none; align-items: center; gap: 8px;
    height: 32px; padding: 0 8px 0 12px; border-radius: 999px; direction: rtl;
    background: var(--au-surface-2); border: 1px solid rgba(126,166,255,.4);
    color: var(--au-blue); font: 600 11px var(--au-font); box-shadow: 0 10px 26px rgba(0,0,0,.45);
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  }
  .au-draft.au-on { display: inline-flex; }
  .au-draft button {
    all: unset; cursor: pointer; display: flex; align-items: center; justify-content: center;
    width: 22px; height: 22px; border-radius: 999px; color: var(--au-text-dim);
  }
  .au-draft button:hover { background: rgba(255,255,255,.1); color: #fff; }
  .au-draft .au-dk { padding: 2px 7px; border-radius: 999px; background: rgba(126,166,255,.14); cursor: pointer; color: var(--au-blue); }
  .au-draft .au-dk:hover { background: rgba(126,166,255,.24); }

  /* lite mode hides per-frame decorations */
  body.au-lite .au-rail { transition: none; }

  /* rail shows when hovering the host code block */
  .au-host:hover .au-rail, .au-rail:hover { opacity: 1; transform: none; pointer-events: auto; }

  @media (max-width: 760px) {
    .au-btn .au-lab { display: none; }
    .au-dock { padding: 4px 5px; gap: 1px; }
  }
  @media (prefers-reduced-motion: reduce) {
    #au-root *, #au-root *::before, #au-root *::after { transition: none !important; animation: none !important; }
  }
  /* ─────────── v1.4.0 · LABS ─────────── */
  #au-root[dir="ltr"] { --au-dir: ltr; }
  .au-input { width: 100%; background: rgba(255,255,255,.04); border: 1px solid var(--au-border);
    border-radius: 9px; padding: 8px 10px; color: var(--au-text); font: inherit; font-size: 12.5px;
    outline: none; direction: inherit; }
  .au-input:focus { border-color: rgba(233,193,118,.5); background: rgba(255,255,255,.06); }
  textarea.au-input { resize: vertical; line-height: 1.6; }
  .au-select { background: rgba(255,255,255,.05); border: 1px solid var(--au-border); color: var(--au-text);
    border-radius: 9px; padding: 7px 9px; font: inherit; font-size: 12.5px; outline: none; min-width: 130px; }
  .au-tag { display: inline-block; font-size: 10px; padding: 2px 7px; border-radius: 999px;
    background: rgba(233,193,118,.14); color: #e9c176; border: 1px solid rgba(233,193,118,.22); }
  .au-preview { max-height: 260px; overflow: auto; background: rgba(0,0,0,.32); border: 1px solid var(--au-border);
    border-radius: 10px; padding: 10px 12px; font: 11.5px/1.65 ui-monospace, monospace; color: #cfd6e4;
    white-space: pre-wrap; word-break: break-word; direction: ltr; text-align: left; margin: 8px 0; }
  .au-stats-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 6px 0 12px; }
  .au-stat { background: rgba(255,255,255,.045); border: 1px solid var(--au-border); border-radius: 12px;
    padding: 10px 11px; display: flex; flex-direction: column; gap: 2px; }
  .au-stat b { font-size: 17px; color: #f2ede3; letter-spacing: -.4px; }
  .au-stat span { font-size: 10.5px; color: var(--au-text-dim); }
  .au-stat i { font-size: 9.5px; color: var(--au-text-faint); font-style: normal; }
  .au-stat-bar { height: 6px; border-radius: 999px; background: rgba(255,255,255,.09); overflow: hidden; margin: 4px 0 6px; }
  .au-stat-bar span { display: block; height: 100%; background: linear-gradient(90deg, #e9c176, #b98c3c); }
  .au-stat-legend { display: flex; gap: 14px; font-size: 11px; color: var(--au-text-dim); }
  .au-stat-legend i { display: inline-block; width: 8px; height: 8px; border-radius: 3px; margin-inline-end: 5px; }
  .au-stat-legend i.u { background: #e9c176; } .au-stat-legend i.a { background: #4b5a75; }
  .au-diff-head { margin: 4px 0 10px; }
  .au-diff-bar { display: flex; height: 8px; border-radius: 999px; overflow: hidden; background: rgba(255,255,255,.08); }
  .au-diff-bar .s { background: #4b5a75; } .au-diff-bar .d { background: #e0607a; } .au-diff-bar .i { background: #43c08a; }
  .au-diff-legend { display: flex; flex-wrap: wrap; gap: 10px; font-size: 10.5px; color: var(--au-text-dim); margin-top: 7px; }
  .au-diff-legend i { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-inline-end: 4px; }
  .au-diff-legend i.u { background: #4b5a75; } .au-diff-legend i.d { background: #e0607a; } .au-diff-legend i.i { background: #43c08a; }
  .au-diff-legend b { margin-inline-start: auto; color: #e9c176; }
  .au-diff-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .au-diff-col { background: rgba(0,0,0,.25); border: 1px solid var(--au-border); border-radius: 10px;
    padding: 9px 10px; font-size: 11px; line-height: 1.75; max-height: 300px; overflow: auto; }
  .au-diff-col h4 { margin: 0 0 6px; font-size: 10px; letter-spacing: .06em; color: var(--au-text-dim); text-transform: uppercase; }
  .au-del { background: rgba(224,96,122,.22); color: #ffb3c1; text-decoration: line-through; border-radius: 3px; }
  .au-ins { background: rgba(67,192,138,.2); color: #a8f0cd; border-radius: 3px; }
  .au-lib-card { background: rgba(255,255,255,.035); border: 1px solid var(--au-border); border-radius: 11px;
    padding: 9px 10px; margin-bottom: 8px; }
  .au-lib-head { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; flex-wrap: wrap; }
  .au-lib-head b { font-size: 12.5px; }
  .au-lib-card p { margin: 0 0 7px; font-size: 11.5px; color: var(--au-text-dim); line-height: 1.6; }
  .au-lib-actions { display: flex; gap: 5px; flex-wrap: wrap; }
  .au-lib-editor { display: flex; flex-direction: column; gap: 6px; margin-top: 12px;
    border-top: 1px solid var(--au-border); padding-top: 12px; }

  /* perf meter */
  .au-meter { position: fixed; left: 10px; bottom: 10px; z-index: ${Z + 1}; display: flex; align-items: center; gap: 7px;
    padding: 5px 10px; border-radius: 999px; background: rgba(10,13,18,.9); border: 1px solid var(--au-border);
    font: 10.5px/1 ui-monospace, monospace; color: #cfd6e4; cursor: pointer; user-select: none;
    box-shadow: 0 6px 18px rgba(0,0,0,.45); }
  .au-meter .fps { color: #43c08a; font-weight: 600; }
  .au-meter .fps[data-bad="1"] { color: #e9c176; } .au-meter .fps[data-bad="2"] { color: #e0607a; }
  .au-meter .sep { width: 1px; height: 10px; background: var(--au-border); }

  /* voice chip */
  .au-voice { position: fixed; left: 50%; bottom: 92px; transform: translateX(-50%); z-index: ${Z + 2};
    display: flex; align-items: center; gap: 9px; padding: 8px 14px; border-radius: 999px;
    background: rgba(14,17,24,.96); border: 1px solid rgba(233,193,118,.35); color: #f2ede3;
    font-size: 12px; box-shadow: 0 12px 34px rgba(0,0,0,.55); }
  .au-voice .dot { width: 9px; height: 9px; border-radius: 50%; background: #e0607a; animation: au-rec 1.1s infinite; }
  .au-voice em { font-style: normal; color: var(--au-text-dim); max-width: 320px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .au-voice button { background: rgba(255,255,255,.08); border: 1px solid var(--au-border); color: inherit;
    border-radius: 999px; padding: 3px 10px; font: inherit; cursor: pointer; }
  @keyframes au-rec { 0%,100% { opacity: 1; } 50% { opacity: .25; } }

  /* highlight (CSS Custom Highlight API) */
  ::highlight(au-marks) { background: rgba(233,193,118,.28); color: inherit; }
  .au-flash { animation: au-flash 1.3s ease; }
  @keyframes au-flash { 0% { box-shadow: 0 0 0 2px rgba(233,193,118,.85); } 100% { box-shadow: 0 0 0 2px rgba(233,193,118,0); } }

  /* language switch */
  .au-langs { display: flex; gap: 6px; }
  .au-langs button { flex: 1; background: rgba(255,255,255,.045); border: 1px solid var(--au-border); color: var(--au-text);
    border-radius: 9px; padding: 7px 4px; font: inherit; font-size: 11.5px; cursor: pointer; transition: .16s; }
  .au-langs button[data-on="1"] { background: rgba(233,193,118,.16); border-color: rgba(233,193,118,.45); color: #f0d9a8; }

  @media print { #au-root, .au-toasts, .au-sheet, .au-sheet-bg, .au-modal-bg, .au-confirm-bg { display: none !important; } }
  `;

  // ═══════════════════════════════════════════════════════════════════════
  // STYLE PIPELINE — three independent lanes so a strict CSP can't blank us:
  //   1) GM_addStyle        (extension-injected, bypasses page CSP)
  //   2) <style> element    (works with 'unsafe-inline')
  //   3) adoptedStyleSheets (Constructable Stylesheets — also CSP-proof)
  // Each lane is verified with a live computed-style probe.
  // ═══════════════════════════════════════════════════════════════════════
  const styleState = { lane: 'none', ok: false };

  /** Called by the boot pipeline right after the shell/menus exist. */
  function emergencyRefresh() {
    if (!styleState.emergency) return;
    try { styleState.decorate?.(); } catch (_) {}
  }

  function probeStylesOK() {
    try {
      const host = document.body || document.documentElement;
      if (!host) return false;
      let p = document.getElementById('au-probe');
      if (!p) {
        p = document.createElement('div');
        p.id = 'au-probe';
        p.setAttribute('aria-hidden', 'true');
        host.appendChild(p);
      }
      return getComputedStyle(p).position === 'fixed';
    } catch (_) { return false; }
  }

  function injectCSS(force) {
    if (!force && document.getElementById('au-styles')) { styleState.ok = probeStylesOK(); return styleState.ok; }

    // lane 1 — GM_addStyle (extension-injected → bypasses page CSP)
    if (typeof GM_addStyle === 'function') {
      try {
        if (!styleState.gmDone) {
          const node = GM_addStyle(CSS);
          styleState.gmDone = true;
          if (node && node.id !== 'au-styles') { try { node.id = 'au-styles'; } catch (_) {} }
          if (node && node.isConnected === false) (document.head || document.documentElement).appendChild(node);
        }
        if (probeStylesOK()) { styleState.lane = 'gm'; styleState.ok = true; return true; }
      } catch (_) {}
    }

    // lane 2 — plain <style>
    try {
      if (!styleState.tagDone) {
        const s = document.createElement('style');
        s.id = 'au-styles';
        s.textContent = CSS;
        (document.head || document.documentElement).appendChild(s);
        styleState.tagDone = true;
      }
      if (probeStylesOK()) { styleState.lane = 'style'; styleState.ok = true; return true; }
    } catch (_) {}

    // lane 3 — adoptedStyleSheets (immune to style-src CSP in Chromium)
    try {
      if (typeof CSSStyleSheet !== 'undefined' && 'adoptedStyleSheets' in document) {
        if (!styleState.sheet) {
          styleState.sheet = new CSSStyleSheet();
          styleState.sheet.replaceSync(CSS);
          document.adoptedStyleSheets = [...document.adoptedStyleSheets, styleState.sheet];
        }
        if (probeStylesOK()) { styleState.lane = 'adopted'; styleState.ok = true; return true; }
      }
    } catch (_) {}

    // lane 4 — last resort: inline CSSOM styling of the essential chrome.
    // (CSSOM property writes are never blocked by CSP, unlike <style>/style=)
    try {
      startEmergencyStyles();
      styleState.lane = 'inline';
      styleState.ok = probeStylesOK() || true;
      return true;
    } catch (_) {}

    styleState.lane = 'failed';
    styleState.ok = false;
    return false;
  }

  // ═══════════════════════════════════════════════════════════════════════
  // EMERGENCY STYLES — minimal, functional, CSP-proof.
  // Only engages when every stylesheet lane failed.
  // ═══════════════════════════════════════════════════════════════════════
  function startEmergencyStyles() {
    if (styleState.emergency) return;
    styleState.emergency = true;
    document.documentElement.classList.add('au-nostyle');

    const st = (node, obj) => { if (!node || !node.style) return; for (const k in obj) { try { node.style[k] = obj[k]; } catch (_) {} } };

    const decorate = () => {
      st(document.getElementById('au-root'), {
        position: 'fixed', top: '0', left: '0', right: '0', bottom: '0',
        zIndex: '2147483000', pointerEvents: 'none', fontFamily: 'system-ui, sans-serif',
      });
      const dock = document.querySelector('.au-dock');
      const vertical = dock && (dock.dataset.layout === 'cluster' || dock.dataset.layout === 'pill');
      st(dock, {
        position: 'fixed', zIndex: '2147483001', display: 'flex', flexDirection: vertical ? 'column' : 'row',
        alignItems: 'center', gap: '3px', padding: '6px 8px', borderRadius: '999px',
        background: '#101319', border: '1px solid #e9c176', boxShadow: '0 10px 30px rgba(0,0,0,.5)',
        pointerEvents: 'auto', color: '#f2ede3', flexWrap: 'wrap', maxWidth: '96vw',
      });
      if (dock && !dock.dataset.auEmergPlaced) {
        dock.dataset.auEmergPlaced = '1';
        st(dock, { bottom: '12px', left: '12px' });
      }
      document.querySelectorAll('.au-dock .au-btn, .au-dock .au-brand').forEach((b) => st(b, {
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: '32px',
        height: '32px', padding: '0 6px', borderRadius: '9px', border: '1px solid #2a2f3d',
        background: 'rgba(255,255,255,.04)', color: '#e9e6df', cursor: 'pointer',
      }));
      document.querySelectorAll('.au-menu, .au-modal, .au-confirm').forEach((m) => st(m, {
        position: 'fixed', zIndex: '2147483200', background: '#0e1118', color: '#f2ede3',
        border: '1px solid #2a2f3d', borderRadius: '14px', padding: '10px', boxShadow: '0 18px 50px rgba(0,0,0,.6)',
        maxHeight: '70vh', overflow: 'auto', pointerEvents: 'auto', direction: 'rtl', minWidth: '240px',
      }));
      document.querySelectorAll('.au-menu .au-item, .au-outline-item').forEach((i) => st(i, {
        display: 'grid', gridTemplateColumns: '26px 1fr auto', gap: '8px', alignItems: 'center',
        padding: '7px 8px', borderRadius: '9px', cursor: 'pointer', color: '#e9e6df',
      }));
      document.querySelectorAll('.au-sheet').forEach((sh) => st(sh, {
        position: 'fixed', top: '0', bottom: '0', right: '0', width: 'min(420px, 94vw)',
        zIndex: '2147483200', background: '#0e1118', color: '#f2ede3', borderLeft: '1px solid #2a2f3d',
        overflow: 'auto', direction: 'rtl', padding: '12px', pointerEvents: 'auto',
      }));
      document.querySelectorAll('.au-toast').forEach((t) => st(t, {
        background: '#101319', color: '#f2ede3', border: '1px solid #2a2f3d', borderRadius: '10px',
        padding: '8px 12px', margin: '4px', pointerEvents: 'none',
      }));
      document.querySelectorAll('.au-toasts').forEach((t) => st(t, {
        position: 'fixed', left: '50%', bottom: '70px', transform: 'translateX(-50%)',
        zIndex: '2147483400', display: 'flex', flexDirection: 'column', alignItems: 'center',
      }));
      document.querySelectorAll('.au-chip, .au-rail').forEach((c) => st(c, {
        position: 'fixed', zIndex: '2147482000', background: '#101319', color: '#f2ede3',
        border: '1px solid #2a2f3d', borderRadius: '9px', padding: '4px', pointerEvents: 'auto', cursor: 'pointer',
      }));
      const hud = document.querySelector('.au-hud');
      st(hud, {
        position: 'fixed', left: '12px', bottom: '64px', zIndex: '2147482000', display: 'flex',
        gap: '8px', padding: '4px 10px', borderRadius: '999px', background: '#101319',
        color: '#a7adba', border: '1px solid #2a2f3d', fontSize: '10px', pointerEvents: 'auto',
      });
      const early = document.getElementById('au-early');
      st(early, {
        position: 'fixed', left: '12px', bottom: '12px', zIndex: '2147483600',
        width: '44px', height: '44px', borderRadius: '50%', display: 'flex',
        alignItems: 'center', justifyContent: 'center', background: '#e9c176',
        color: '#241a09', fontWeight: '800', fontSize: '13px',
      });
    };

    styleState.decorate = decorate;
    decorate();
    // Event-driven re-decoration (shell ready / menu opened) keeps the safety
    // net at a lazy 3s instead of a busy 1.2s poll.
    setInterval(() => { if (!document.hidden && !document.hidden) decorate(); }, 3000);
    console.info('%c[AU] emergency (CSP-proof) styles active', 'color:#fbbf24');
  }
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
  // ═══════════════════════════════════════════════════════════════════════
  // 15b · LABS — ten advanced capabilities (v1.4.0)
  //   1 export · 2 prompt library · 3 bookmarks · 4 live stats · 5 answer diff
  //   6 perf meter · 7 voice typing · 8 prompt variables · 9 highlights+notes
  //   10 reading focus
  // ═══════════════════════════════════════════════════════════════════════

  // ── tiny UI kit (the boot sheet has its own; this one is self-contained) ──
  const lab = {
    row(title, desc) {
      const r = elx('div', 'au-row');
      r.innerHTML = `<div class="au-row-t"><b></b>${desc ? '<small></small>' : ''}</div>`;
      r.querySelector('b').textContent = title;
      if (desc) r.querySelector('small').textContent = desc;
      return r;
    },
    btn(label, ic, variant, run) {
      const b = elx('button', 'au-act');
      if (variant) b.dataset[variant] = '1';
      b.innerHTML = `${icon(ic, 13)} <span></span>`;
      b.querySelector('span').textContent = label;
      b.addEventListener('click', run);
      return b;
    },
    actionRow(title, desc, buttons) {
      const r = lab.row(title, desc);
      r.style.flexDirection = 'column';
      r.style.alignItems = 'stretch';
      r.style.gap = '8px';
      const wrap = elx('div');
      wrap.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap';
      buttons.forEach(([l, i, v, fn]) => wrap.appendChild(lab.btn(l, i, v, fn)));
      r.appendChild(wrap);
      return r;
    },
    select(options, value, onChange) {
      const s = elx('select', 'au-select');
      options.forEach(([v, label]) => {
        const o = elx('option');
        o.value = v; o.textContent = label;
        s.appendChild(o);
      });
      s.value = value;
      s.addEventListener('change', () => onChange(s.value));
      return s;
    },
    chip(text) { const c = elx('span', 'au-tag'); c.textContent = text; return c; },
  };

  // ── shared: conversation model ───────────────────────────────────────────
  const AU_CHIP_TEXT = new Set(['کپی', 'کد کپی شد', 'کپی شد', 'Copy', 'Copied', 'Copy code']);
  let convoCache = { at: 0, url: '', list: [] };

  function cleanText(node) {
    // read the rendered text without cloning the subtree
    let t = '';
    try { t = node.innerText || node.textContent || ''; } catch (_) { t = node.textContent || ''; }
    return t.split('\n')
      .filter((ln) => !AU_CHIP_TEXT.has(ln.trim()))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  /** Full conversation (cached 900ms; menus and sheets ask constantly). */
  function convoMessages() {
    const t = Date.now();
    if (t - convoCache.at < 1500 && convoCache.url === location.href) return convoCache.list;
    const out = [];
    try {
      for (const it of outlineMod.actions.collect()) {
        const text = cleanText(it.node);
        if (!text) continue;
        out.push({ role: it.role, text, node: it.node });
      }
    } catch (e) { pushErr(e.message, 'convo'); }
    const seen = new Set();
    const list = out.filter((m) => {
      const k = m.role + '|' + m.text.slice(0, 120);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    convoCache = { at: t, url: location.href, list };
    return list;
  }

  function convoTitle() {
    const t = (document.title || '').replace(/ [-–|]\s*Arena.*$/i, '').trim();
    return t || 'Arena conversation';
  }

  function stamp() {
    const d = new Date(), p = (x) => String(x).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
  }

  function saveFile(name, text, mime = 'text/plain') {
    try {
      const blob = new Blob([text], { type: mime + ';charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = elx('a');
      a.href = url; a.download = name;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1500);
      return true;
    } catch (e) { pushErr(e.message, 'download'); return false; }
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      try {
        const ta = elx('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;opacity:0;left:-9999px';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch (_) { return false; }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 1 · EXPORT — Markdown / JSON / HTML / text
  // ═══════════════════════════════════════════════════════════════════════
  const exportMod = defineModule('export', (() => {
    function toMarkdown() {
      const msgs = convoMessages();
      const head = `# ${convoTitle()}\n\n> Exported from arena.ai · ${new Date().toLocaleString()} · Arena Ultimate v${VERSION}\n\n---\n\n`;
      return head + msgs.map((m) => `### ${m.role === 'user' ? '🧑 You' : '🤖 Assistant'}\n\n${m.text}\n`).join('\n');
    }
    function toJson() {
      return JSON.stringify({
        title: convoTitle(),
        url: location.href,
        exportedAt: new Date().toISOString(),
        version: VERSION,
        messages: convoMessages().map((m) => ({ role: m.role, text: m.text })),
      }, null, 2);
    }
    function toHtml() {
      const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
      const rows = convoMessages().map((m) => `
        <article class="msg ${m.role}">
          <h3>${m.role === 'user' ? 'You' : 'Assistant'}</h3>
          <pre>${esc(m.text)}</pre>
        </article>`).join('');
      return `<!doctype html><html dir="auto"><meta charset="utf-8"><title>${esc(convoTitle())}</title>
<style>
 body{font:15px/1.7 system-ui,sans-serif;max-width:880px;margin:36px auto;padding:0 18px;background:#0f1115;color:#e8e5df}
 h1{font-size:20px} h3{margin:0 0 6px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#c8a24a}
 .msg{margin:0 0 18px;padding:14px 16px;border-radius:12px;background:#151a22;border:1px solid #232a36}
 .msg.user{background:#1b2230;border-color:#2b3648}
 pre{white-space:pre-wrap;word-break:break-word;margin:0;font:13.5px/1.65 ui-monospace,monospace}
 footer{margin-top:28px;color:#6b7280;font-size:12px;text-align:center}
</style>
<h1>${esc(convoTitle())}</h1>${rows}
<footer>Exported ${new Date().toLocaleString()} · Arena Ultimate v${VERSION}</footer></html>`;
    }
    function toText() {
      return convoMessages().map((m) => `${m.role === 'user' ? 'YOU' : 'AI'}:\n${m.text}\n`).join('\n');
    }
    const FORMATS = {
      markdown: { label: 'Markdown (.md)', make: toMarkdown, ext: 'md', mime: 'text/markdown' },
      json: { label: 'JSON (.json)', make: toJson, ext: 'json', mime: 'application/json' },
      html: { label: 'HTML (.html)', make: toHtml, ext: 'html', mime: 'text/html' },
      text: { label: 'Plain text (.txt)', make: toText, ext: 'txt', mime: 'text/plain' },
    };
    const fmt = () => (FORMATS[settings.exportFormat] ? settings.exportFormat : 'markdown');

    async function copy() {
      const f = FORMATS[fmt()];
      const ok = await copyText(f.make());
      toast(ok ? 'مکالمه کپی شد' : 'کپی نشد', ok ? 'success' : 'error');
    }
    function download() {
      const f = FORMATS[fmt()];
      const name = `${convoTitle().replace(/[^\w\u0600-\u06FF-]+/g, '-').slice(0, 60)}-${stamp()}.${f.ext}`;
      const ok = saveFile(name, f.make(), f.mime);
      toast(ok ? 'فایل ساخته شد' : 'دانلود نشد', ok ? 'success' : 'error');
    }
    return {
      init() {}, onSettle() {}, onSettings() {},
      actions: {
        copy, download,
        copyMarkdown: async () => { const ok = await copyText(toMarkdown()); toast(ok ? 'مکالمه کپی شد' : 'کپی نشد', ok ? 'success' : 'error'); },
        formats: FORMATS,
      },
      status: () => String(convoMessages().length),
    };
  })());

  // ═══════════════════════════════════════════════════════════════════════
  // 2 · PROMPT LIBRARY — named reusable snippets
  // ═══════════════════════════════════════════════════════════════════════
  const libraryMod = defineModule('library', (() => {
    const KEY = 'library_v1';
    let items = null;

    function load() {
      if (items) return items;
      const raw = store.get(KEY, null);
      items = Array.isArray(raw) ? raw.filter((x) => x && x.text) : [
        { id: 'sum', title: 'خلاصه‌سازی دقیق', text: 'پاسخ را خلاصه کن و فقط نکات کلیدی را در ۵ بولت بیاور.', tags: ['خلاصه'] },
        { id: 'fa', title: 'ترجمه به فارسی', text: 'پاسخ را به فارسی روان و دقیق ترجمه کن. اصطلاحات فنی را انگلیسی نگه دار.', tags: ['ترجمه'] },
        { id: 'code', title: 'بازبینی کد', text: 'این کد را بازبینی کن: باگ‌ها، مسائل امنیتی و بهبودهای کارایی را فهرست کن و نسخهٔ اصلاح‌شده را بده.', tags: ['کد'] },
        { id: 'eli5', title: 'ساده‌سازی (ELI5)', text: 'همین مطلب را خیلی ساده و با مثال توضیح بده، انگار به یک نوجوان توضیح می‌دهی.', tags: ['آموزش'] },
        { id: 'table', title: 'جدول‌بندی', text: 'همهٔ اطلاعات بالا را در یک جدول Markdown منظم با ستون‌های منطقی ارائه بده.', tags: ['ساختار'] },
      ];
      return items;
    }
    function save() { store.set(KEY, items); bus.emit('library:change'); }
    const uid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

    return {
      init() { load(); },
      onSettle() {}, onSettings() {},
      actions: {
        all: () => load(),
        add({ title, text, tags = [] }) {
          const it = { id: uid(), title: (title || '').trim() || 'بدون عنوان', text: String(text || '').trim(), tags };
          if (!it.text) return null;
          load().unshift(it); save(); toast('پرامپت ذخیره شد', 'success', 1600); return it;
        },
        update(id, patch) {
          const it = load().find((x) => x.id === id);
          if (!it) return false;
          Object.assign(it, patch); save(); return true;
        },
        remove(id) { items = load().filter((x) => x.id !== id); save(); },
        duplicate(id) {
          const it = load().find((x) => x.id === id);
          if (!it) return null;
          const copy = { ...it, id: uid(), title: it.title + ' (کپی)' };
          load().unshift(copy); save(); return copy;
        },
        insert(id) {
          const it = load().find((x) => x.id === id);
          if (!it) return;
          promptMod.actions.insert({ text: it.text });
        },
        exportJson() { return JSON.stringify(load(), null, 2); },
        importJson(raw) {
          try {
            const arr = JSON.parse(raw);
            if (!Array.isArray(arr)) return false;
            const clean = arr.filter((x) => x && x.text).map((x) => ({
              id: uid(), title: String(x.title || 'Imported').slice(0, 80), text: String(x.text).slice(0, 8000),
              tags: Array.isArray(x.tags) ? x.tags.slice(0, 6).map(String) : [],
            }));
            items = [...clean, ...load()];
            save();
            toast(`${clean.length} پرامپت اضافه شد`, 'success');
            return clean.length;
          } catch (_) { toast('JSON نامعتبر', 'error'); return false; }
        },
        search(q) {
          const t = String(q || '').trim().toLowerCase();
          if (!t) return load();
          return load().filter((x) => (x.title + ' ' + x.text + ' ' + (x.tags || []).join(' ')).toLowerCase().includes(t));
        },
      },
      status: () => String(load().length),
    };
  })());

  // ═══════════════════════════════════════════════════════════════════════
  // 3 · BOOKMARKS — mark a spot in the conversation, jump back later
  // ═══════════════════════════════════════════════════════════════════════
  const bookmarkMod = defineModule('bookmarks', (() => {
    const KEY = 'bookmarks_v1';
    let store_ = null;
    const convKey = () => (location.pathname || '/') + '|' + (convoTitle() || '').slice(0, 60);

    function load() {
      if (!store_) store_ = store.get(KEY, {}) || {};
      return store_;
    }
    const list = () => load()[convKey()] || [];

    function messageAtViewport() {
      // the message whose middle is closest to the viewport centre
      const msgs = convoMessages();
      if (!msgs.length) return null;
      const mid = (innerHeight || 800) / 2;
      let best = null, bestD = Infinity;
      for (const m of msgs) {
        const r = m.node.getBoundingClientRect();
        if (!r.height) continue;                 // unmeasurable (pre-paint / jsdom)
        const d = Math.abs((r.top + r.bottom) / 2 - mid);
        if (d < bestD) { bestD = d; best = m; }
      }
      // nothing measurable → the newest message is the sensible target
      return best || msgs[msgs.length - 1] || null;
    }

    function add() {
      const m = messageAtViewport();
      if (!m) { toast('پیامی برای نشان‌گذاری نیست', 'warn'); return; }
      const arr = list();
      const entry = {
        id: 'b' + Date.now().toString(36),
        role: m.role,
        text: m.text.slice(0, 220),
        hash: m.text.slice(0, 80),
        ts: Date.now(),
      };
      arr.unshift(entry);
      const db = load();
      db[convKey()] = arr.slice(0, 100);
      store.set(KEY, db);
      bus.emit('bookmarks:change');
      toast('نشانک ذخیره شد', 'success', 1500);
      return entry;
    }
    function jump(entry) {
      const m = convoMessages().find((x) => x.text.slice(0, 80) === entry.hash);
      if (!m) { toast('این پیام در صفحه نیست', 'warn'); return false; }
      try {
        m.node.scrollIntoView({ behavior: 'smooth', block: 'center' });
        m.node.classList.add('au-flash');
        setTimeout(() => m.node.classList.remove('au-flash'), 1400);
        return true;
      } catch (_) { return false; }
    }
    function remove(id) {
      const db = load();
      db[convKey()] = list().filter((x) => x.id !== id);
      store.set(KEY, db);
      bus.emit('bookmarks:change');
    }
    return {
      init() { load(); }, onSettle() {}, onSettings() {},
      actions: { add, jump, remove, list, clear: () => { const db = load(); delete db[convKey()]; store.set(KEY, db); bus.emit('bookmarks:change'); } },
      status: () => String(list().length),
    };
  })());
  hotkey('alt+b', () => bookmarkMod.actions.add());

  // ═══════════════════════════════════════════════════════════════════════
  // 4 · STATS — conversation analytics & token estimate
  // ═══════════════════════════════════════════════════════════════════════
  const statsMod = defineModule('stats', (() => {
    function tokens(text) {
      // cheap multilingual estimate: ASCII ≈ 4 chars/token, Persian ≈ 2.2 chars/token
      const latin = (text.match(/[\x20-\x7E]/g) || []).length;
      const other = text.length - latin;
      return Math.round(latin / 4 + other / 2.2);
    }
    function compute() {
      const msgs = convoMessages();
      const s = {
        messages: msgs.length, user: 0, ai: 0, words: 0, chars: 0, tokens: 0,
        codeBlocks: 0, codeLines: 0, links: 0, lists: 0, readingMinutes: 0,
        persianChars: 0, latinChars: 0, longest: 0, perRole: { user: { words: 0, tokens: 0 }, ai: { words: 0, tokens: 0 } },
      };
      for (const m of msgs) {
        const t = m.text;
        if (m.role === 'user') s.user++; else s.ai++;
        const words = (t.match(/[^\s]+/g) || []).length;
        s.words += words;
        s.chars += t.length;
        const tk = tokens(t);
        s.tokens += tk;
        s.perRole[m.role === 'user' ? 'user' : 'ai'].words += words;
        s.perRole[m.role === 'user' ? 'user' : 'ai'].tokens += tk;
        s.persianChars += (t.match(/[\u0600-\u06FF]/g) || []).length;
        s.latinChars += (t.match(/[A-Za-z]/g) || []).length;
        s.links += (t.match(/https?:\/\//g) || []).length;
        s.lists += (t.match(/^\s*(?:[-*•]|\d+\.)\s/gm) || []).length;
        s.longest = Math.max(s.longest, words);
      }
      const codes = $$('.au-codeblock, ' + SEL.codeBlock);
      s.codeBlocks = codes.length;
      for (const c of codes.slice(0, 400)) {
        const pre = c.querySelector('pre');
        if (pre) s.codeLines += (pre.innerText || '').split('\n').length;
      }
      s.readingMinutes = Math.max(1, Math.round(s.words / 200));
      return s;
    }
    const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

    function render(host) {
      const s = compute();
      host.innerHTML = '';
      const grid = elx('div', 'au-stats-grid');
      const cell = (label, value, sub) => {
        const c = elx('div', 'au-stat');
        c.innerHTML = `<b>${value}</b><span>${label}</span>${sub ? `<i>${sub}</i>` : ''}`;
        grid.appendChild(c);
      };
      cell('پیام', fmt(s.messages), `${s.user} شما · ${s.ai} AI`);
      cell('کلمه', fmt(s.words), `~${fmt(s.tokens)} توکن`);
      cell('کاراکتر', fmt(s.chars), `فارسی ${Math.round((s.persianChars / Math.max(1, s.chars)) * 100)}٪`);
      cell('بلاک کد', fmt(s.codeBlocks), `${fmt(s.codeLines)} خط`);
      cell('زمان خواندن', `~${s.readingMinutes}′`, '۲۰۰ کلمه/دقیقه');
      cell('بلندترین پیام', fmt(s.longest), 'کلمه');
      host.appendChild(grid);

      const bar = elx('div', 'au-stat-bar');
      const total = Math.max(1, s.perRole.user.tokens + s.perRole.ai.tokens);
      bar.innerHTML = `<span style="width:${(s.perRole.user.tokens / total) * 100}%"></span>`;
      host.appendChild(bar);
      const legend = elx('div', 'au-stat-legend');
      legend.innerHTML = `<span><i class="u"></i>شما ~${fmt(s.perRole.user.tokens)} توکن</span><span><i class="a"></i>AI ~${fmt(s.perRole.ai.tokens)} توکن</span>`;
      host.appendChild(legend);
      return s;
    }

    return {
      init() {}, onSettle() {}, onSettings() {},
      actions: { compute, render },
      status: () => String(convoMessages().length),
    };
  })());

  // ═══════════════════════════════════════════════════════════════════════
  // 5 · ANSWER DIFF — compare the two answers in battle / side-by-side
  // ═══════════════════════════════════════════════════════════════════════
  const diffMod = defineModule('diff', (() => {
    function tokenize(t) {
      return String(t).replace(/\s+/g, ' ').trim().split(' ');
    }
    /** LCS word diff → [{op:'='|'-'|'+', text}] */
    function diffWords(a, b) {
      const A = tokenize(a), B = tokenize(b);
      const n = A.length, m = B.length;
      if (n * m > 400000) return [{ op: '=', text: '(too large to diff)' }];
      const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
      for (let i = n - 1; i >= 0; i--) {
        for (let j = m - 1; j >= 0; j--) {
          dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
      const out = [];
      let i = 0, j = 0;
      const push = (op, text) => {
        if (out.length && out[out.length - 1].op === op) out[out.length - 1].text += ' ' + text;
        else out.push({ op, text });
      };
      while (i < n && j < m) {
        if (A[i] === B[j]) { push('=', A[i]); i++; j++; }
        else if (dp[i + 1][j] >= dp[i][j + 1]) { push('-', A[i]); i++; }
        else { push('+', B[j]); j++; }
      }
      while (i < n) push('-', A[i++]);
      while (j < m) push('+', B[j++]);
      return out;
    }

    function answers() {
      const msgs = convoMessages().filter((m) => m.role === 'ai');
      return msgs.slice(-2);
    }

    function render(host) {
      const pair = answers();
      host.innerHTML = '';
      if (pair.length < 2) {
        host.innerHTML = '<p class="au-muted" style="padding:10px 2px;font-size:12.5px">برای مقایسه، به دو پاسخ AI در یک صفحه نیاز است (حالت بتل یا کنارهم).</p>';
        return null;
      }
      const [a, b] = pair;
      const ops = diffWords(a.text, b.text);
      const same = ops.filter((o) => o.op === '=').reduce((n, o) => n + o.text.split(' ').length, 0);
      const plus = ops.filter((o) => o.op === '+').reduce((n, o) => n + o.text.split(' ').length, 0);
      const minus = ops.filter((o) => o.op === '-').reduce((n, o) => n + o.text.split(' ').length, 0);
      const total = Math.max(1, same + plus + minus);

      const head = elx('div', 'au-diff-head');
      head.innerHTML = `
        <div class="au-diff-bar"><span class="s" style="width:${(same / total) * 100}%"></span><span class="d" style="width:${(minus / total) * 100}%"></span><span class="i" style="width:${(plus / total) * 100}%"></span></div>
        <div class="au-diff-legend">
          <span><i class="u"></i>مشترک ${same}</span>
          <span><i class="d"></i>فقط پاسخ اول ${minus}</span>
          <span><i class="i"></i>فقط پاسخ دوم ${plus}</span>
          <b>${Math.round((same / total) * 100)}٪ شباهت</b>
        </div>`;
      host.appendChild(head);

      const outs = elx('div', 'au-diff-cols');
      const colA = elx('div', 'au-diff-col');
      const colB = elx('div', 'au-diff-col');
      colA.innerHTML = '<h4>پاسخ ۱</h4>'; colB.innerHTML = '<h4>پاسخ ۲</h4>';
      for (const o of ops) {
        if (o.op === '=') {
          colA.appendChild(document.createTextNode(o.text + ' '));
          colB.appendChild(document.createTextNode(o.text + ' '));
        } else if (o.op === '-') {
          const s = elx('span', 'au-del'); s.textContent = o.text + ' '; colA.appendChild(s);
        } else {
          const s = elx('span', 'au-ins'); s.textContent = o.text + ' '; colB.appendChild(s);
        }
      }
      outs.append(colA, colB);
      host.appendChild(outs);
      return { same, plus, minus, similarity: Math.round((same / total) * 100) };
    }
    return {
      init() {}, onSettle() {}, onSettings() {},
      actions: { diffWords, render, answers },
      status: () => String(answers().length),
    };
  })());

  // ═══════════════════════════════════════════════════════════════════════
  // 6 · PERF METER — live FPS / DOM / memory pill
  // ═══════════════════════════════════════════════════════════════════════
  const meterMod = defineModule('meter', (() => {
    const st = { el: null, raf: 0, frames: 0, last: 0, fps: 0, longTasks: 0, timer: null, observer: null };
    function build() {
      if (st.el && st.el.isConnected) return st.el;
      const el = elx('div', 'au-meter au-hit');
      el.innerHTML = `<span class="fps">–</span><span class="sep"></span><span class="nodes">–</span><span class="sep"></span><span class="mem">–</span>`;
      el.title = 'FPS · DOM nodes · memory (click to hide)';
      el.addEventListener('click', () => meterMod.actions.off());
      ensureRoot().appendChild(el);
      st.el = el;
      return el;
    }
    function tick(ts) {
      if (!moduleEnabled('meter')) return;
      if (!st.last) st.last = ts;
      st.frames++;
      if (ts - st.last >= 1000) {
        st.fps = Math.round((st.frames * 1000) / (ts - st.last));
        st.frames = 0; st.last = ts;
        paint();
      }
      st.raf = raf(tick);
    }
    function paint() {
      if (!st.el) return;
      const nodes = document.getElementsByTagName('*').length;
      const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
      const f = st.el.querySelector('.fps');
      f.textContent = st.fps + ' fps';
      f.dataset.bad = st.fps < 30 ? '2' : st.fps < 50 ? '1' : '0';
      st.el.querySelector('.nodes').textContent = nodes > 1000 ? (nodes / 1000).toFixed(1) + 'k' : nodes;
      st.el.querySelector('.mem').textContent = mem != null ? mem + 'MB' : '—';
    }
    function start() {
      if (st.raf) return;
      build().style.display = '';
      st.last = 0; st.frames = 0;
      st.raf = raf(tick);
      // long-task counter (Chrome)
      try {
        st.observer = new PerformanceObserver((l) => { st.longTasks += l.getEntries().length; });
        st.observer.observe({ entryTypes: ['longtask'] });
      } catch (_) {}
    }
    function stop() {
      if (st.raf) cancelAnimationFrame(st.raf);
      st.raf = 0;
      try { st.observer?.disconnect(); } catch (_) {}
      st.observer = null;
      if (st.el) st.el.isConnected ? (st.el.style.display = 'none') : st.el.remove();
    }
    return {
      init() { if (moduleEnabled('meter') || settings.meter) start(); },
      onSettle() {}, onSettings() { moduleEnabled('meter') ? start() : stop(); },
      actions: {
        on() { setSetting('meter', true); start(); toast('متر کارایی روشن شد', 'success', 1500); },
        off() { setSetting('meter', false); stop(); toast('متر کارایی خاموش شد', 'warn', 1500); },
        toggle() { moduleEnabled('meter') ? this.off() : this.on(); },
        get fps() { return st.fps; },
        get longTasks() { return st.longTasks; },
      },
      status: () => (moduleEnabled('meter') ? st.fps + 'fps' : 'OFF'),
    };
  })());

  // ═══════════════════════════════════════════════════════════════════════
  // 7 · VOICE TYPING — Web Speech API into the composer
  // ═══════════════════════════════════════════════════════════════════════
  const voiceMod = defineModule('voice', (() => {
    const st = { rec: null, on: false, interim: '', base: '' };
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

    function supported() { return !!SR; }

    function start() {
      if (!SR) { toast('مرورگر از تشخیص گفتار پشتیبانی نمی‌کند', 'error'); return false; }
      if (st.on) return true;
      try {
        const rec = new SR();
        rec.lang = settings.voiceLang || (i18n.lang === 'fa' ? 'fa-IR' : 'en-US');
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (e) => {
          let finalText = '', interim = '';
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const r = e.results[i];
            if (r.isFinal) finalText += r[0].transcript;
            else interim += r[0].transcript;
          }
          if (finalText) {
            st.base = (st.base + ' ' + finalText).trim();
            promptMod.actions.insert({ text: finalText.trim() + ' ', silent: true });
            paintChip();
          }
          st.interim = interim;
          paintChip();
        };
        rec.onerror = (e) => {
          if (e.error === 'not-allowed') toast('دسترسی میکروفون رد شد', 'error');
          else if (e.error !== 'no-speech') toast('خطای صدا: ' + e.error, 'warn');
        };
        rec.onend = () => {
          if (st.on) { try { rec.start(); } catch (_) {} }
          else { st.rec = null; paintChip(); }
        };
        rec.start();
        st.rec = rec; st.on = true;
        paintChip();
        toast('گوش می‌دهم… (Alt+V برای توقف)', 'success', 2200);
        return true;
      } catch (e) {
        pushErr(e.message, 'voice.start');
        toast('شروع نشد: ' + e.message, 'error');
        return false;
      }
    }
    function stop() {
      st.on = false;
      try { st.rec?.stop(); } catch (_) {}
      st.rec = null; st.interim = '';
      paintChip();
      toast('ضبط صدا متوقف شد', 'warn', 1500);
    }
    function toggle() { st.on ? stop() : start(); }

    let chip = null;
    function paintChip() {
      if (!st.on) { chip?.remove(); chip = null; return; }
      if (!chip || !chip.isConnected) {
        chip = elx('div', 'au-voice au-hit');
        chip.innerHTML = `<span class="dot"></span><b>در حال شنیدن</b><em></em><button>توقف</button>`;
        chip.querySelector('button').addEventListener('click', stop);
        ensureRoot().appendChild(chip);
      }
      chip.querySelector('em').textContent = st.interim.slice(-40);
    }
    return {
      init() { if (settings.voice) { /* armed but not auto-started */ } },
      onSettle() {}, onSettings() { if (!moduleEnabled('voice') && st.on) stop(); },
      actions: { start, stop, toggle, supported, get on() { return st.on; } },
      status: () => (st.on ? 'REC' : supported() ? 'IDLE' : 'N/A'),
      dot: () => (st.on ? 'busy' : null),
    };
  })());
  hotkey('alt+v', () => voiceMod.actions.toggle());

  // ═══════════════════════════════════════════════════════════════════════
  // 8 · PROMPT VARIABLES — {{date}} {{selection}} {{lastAnswer}} …
  // ═══════════════════════════════════════════════════════════════════════
  const varsMod = defineModule('vars', (() => {
    const LIST = [
      ['{{date}}', 'تاریخ امروز (YYYY-MM-DD)'],
      ['{{time}}', 'ساعت الان (HH:MM)'],
      ['{{datetime}}', 'تاریخ و ساعت کامل'],
      ['{{title}}', 'عنوان صفحه'],
      ['{{url}}', 'آدرس صفحه'],
      ['{{lang}}', 'زبان رابط'],
      ['{{messages}}', 'تعداد پیام‌های گفتگو'],
      ['{{lastAnswer}}', 'متن آخرین پاسخ AI (۱۵۰۰ کاراکتر آخر)'],
      ['{{selection}}', 'متنی که انتخاب کرده‌ای'],
    ];
    return {
      init() {}, onSettle() {}, onSettings() {},
      actions: {
        list: () => LIST,
        expand: (text) => promptMod.actions.expand(text),
        async insertVar(v) {
          const editor = await kit.awaitComposer(1200);
          if (!editor) return false;
          const cur = (editor.value != null ? editor.value : editor.innerText) || '';
          return (await kit.writeComposer(editor, cur + v)).ok;
        },
      },
      status: () => String(LIST.length),
    };
  })());

  // ═══════════════════════════════════════════════════════════════════════
  // 9 · HIGHLIGHTS + NOTES — CSS Custom Highlight API (no DOM mutation)
  // ═══════════════════════════════════════════════════════════════════════
  const notesMod = defineModule('notes', (() => {
    const KEY = 'notes_v1';
    const supported = () => !!(window.CSS && CSS.highlights && window.Highlight);
    const convKey = () => (location.pathname || '/') + '|' + (convoTitle() || '').slice(0, 60);
    let db = null;
    const load = () => (db = db || store.get(KEY, {}) || {});
    // NOTE: must be the *stored* array — unshifting into a throw-away [] is
    // the classic "it said saved but nothing was saved" bug.
    function arr() {
      const d0 = load();
      const k = convKey();
      if (!Array.isArray(d0[k])) d0[k] = [];
      return d0[k];
    }
    const list = () => arr().slice();

    function save() { store.set(KEY, load()); bus.emit('notes:change'); }

    /** Highlight the current selection inside the conversation (no DOM writes). */
    function mark() {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) { toast('اول یک متن را انتخاب کن', 'warn', 1800); return false; }
      const text = sel.toString().trim();
      if (text.length < 3) { toast('انتخاب خیلی کوتاه است', 'warn'); return false; }
      const item = { id: 'n' + Date.now().toString(36), text: text.slice(0, 1200), note: '', ts: Date.now() };
      arr().unshift(item);
      save();
      repaint();
      toast('هایلایت ثبت شد (Alt+N برای یادداشت)', 'success', 1800);
      return item;
    }

    /** Re-apply all highlights for this conversation via the Highlight registry. */
    function repaint() {
      if (!supported()) return;
      try {
        const terms = list().map((n) => n.text).filter(Boolean);
        if (!terms.length) { CSS.highlights.delete('au-marks'); return; }
        const ranges = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
          acceptNode(n) {
            if (!n.nodeValue || n.nodeValue.length < 3) return NodeFilter.FILTER_REJECT;
            if (n.parentElement?.closest('#au-root')) return NodeFilter.FILTER_REJECT;
            return NodeFilter.FILTER_ACCEPT;
          },
        });
        let node;
        const budget = { n: 0 };
        while ((node = walker.nextNode()) && budget.n < 4000) {
          budget.n++;
          const v = node.nodeValue;
          for (const t of terms) {
            const probe = t.slice(0, 60);
            const i = v.indexOf(probe);
            if (i >= 0) {
              const r = document.createRange();
              r.setStart(node, i);
              r.setEnd(node, Math.min(v.length, i + t.length));
              ranges.push(r);
              break;
            }
          }
        }
        if (ranges.length) CSS.highlights.set('au-marks', new Highlight(...ranges.slice(0, 500)));
        else CSS.highlights.delete('au-marks');
      } catch (e) { pushErr(e.message, 'notes.paint'); }
    }

    function remove(id) { const d0 = load(); d0[convKey()] = list().filter((n) => n.id !== id); save(); repaint(); }
    function setNote(id, note) {
      const it = arr().find((n) => n.id === id);
      if (!it) return;
      it.note = note;
      save();
    }
    return {
      init() { load(); setTimeout(repaint, 1500); },
      onSettle() { /* repaint is guarded by the 4k-node budget and called rarely */ },
      onSettings() {},
      actions: { mark, list, remove, setNote, repaint, supported },
      status: () => String(list().length),
    };
  })());
  hotkey('alt+n', () => notesMod.actions.mark());

  // ═══════════════════════════════════════════════════════════════════════
  // 10 · READING FOCUS — dim everything except the message you are reading
  // ═══════════════════════════════════════════════════════════════════════
  const readingMod = defineModule('reading', (() => {
    const st = { on: false, el: null, hover: null };
    function ensureStyle() {
      if (document.getElementById('au-reading-style')) return;
      const s = elx('style');
      s.id = 'au-reading-style';
      s.textContent = `
        body.au-reading ol.flex-col-reverse > * { opacity: .32; transition: opacity .18s ease; }
        body.au-reading ol.flex-col-reverse > *.au-reading-focus { opacity: 1; }
        body.au-reading .au-reading-veil { position: fixed; inset: 0; pointer-events: none; z-index: 1;
          background: radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 40%, rgba(0,0,0,.42) 100%); }
      `;
      (document.head || document.documentElement).appendChild(s);
    }
    function focusAt(clientY) {
      const containers = $$('ol.flex-col-reverse > *');
      let best = null, bestD = Infinity;
      for (const c of containers) {
        const r = c.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) continue;
        const d = Math.abs(r.top + r.height / 2 - clientY);
        if (d < bestD) { bestD = d; best = c; }
      }
      if (!best) return;
      if (st.hover === best) return;
      st.hover?.classList.remove('au-reading-focus');
      best.classList.add('au-reading-focus');
      st.hover = best;
    }
    function on() {
      st.on = true;
      ensureStyle();
      document.body.classList.add('au-reading');
      const v = elx('div', 'au-reading-veil');
      ensureRoot().appendChild(v);
      st.el = v;
      window.addEventListener('pointermove', onMove, { passive: true });
      focusAt(innerHeight / 2);
      toast('حالت مطالعه روشن شد — پیام زیر نشانگر پررنگ می‌ماند', 'success', 2200);
    }
    function off() {
      st.on = false;
      document.body.classList.remove('au-reading');
      st.hover?.classList.remove('au-reading-focus');
      st.hover = null;
      st.el?.remove(); st.el = null;
      window.removeEventListener('pointermove', onMove);
    }
    const onMove = debounce((e) => focusAt(e.clientY), 90);
    function toggle() { st.on ? off() : on(); }
    return {
      init() {}, onSettle() {}, onSettings() { if (!moduleEnabled('reading') && st.on) off(); },
      actions: { on, off, toggle, get on() { return st.on; } },
      get isOn() { return st.on; },
      status: () => (st.on ? 'ON' : 'OFF'),
      dot: () => (st.on ? 'on' : null),
    };
  })());
  hotkey('alt+r', () => readingMod.actions.toggle());

  // ═══════════════════════════════════════════════════════════════════════
  // WIDGETS — one "Labs" hub + a few first-class ones
  // ═══════════════════════════════════════════════════════════════════════

  addWidget({
    id: 'labs', icon: 'flask', tooltip: 'آزمایشگاه: صادرات، کتابخانه، نشانک، آمار، مقایسه', weight: 45,
    build(mm) {
      const lib = libraryMod.actions.all();
      mm.addTitle('flask', 'آزمایشگاه آرسنا', `v${VERSION}`);
      mm.addSection('خواندن و خروجی');
      mm.addItem({ icon: 'download', title: 'صادرات مکالمه', desc: 'Markdown، JSON، HTML، متن', run: () => { Menu.closeCurrent(); Sheet.open('export'); } });
      mm.addItem({ icon: 'message', title: 'آمار گفتگو', desc: 'کلمه، توکن، بلاک کد، زمان خواندن', run: () => { Menu.closeCurrent(); Sheet.open('stats'); } });
      mm.addItem({ icon: 'trophy', title: 'مقایسهٔ دو پاسخ', desc: 'تفاوت کلمه‌به‌کلمه در بتل/کنارهم', run: () => { Menu.closeCurrent(); Sheet.open('diff'); } });
      mm.addSection('کار کردن');
      mm.addItem({ icon: 'clipboardList', title: 'کتابخانهٔ پرامپت', desc: `${lib.length} پرامپت آماده`, run: () => { Menu.closeCurrent(); Sheet.open('library'); } });
      mm.addItem({ icon: 'pin', title: 'نشانک‌ها', desc: 'این لحظه از گفتگو را نشان کن', kbd: 'Alt+B', run: () => bookmarkMod.actions.add() });
      mm.addItem({ icon: 'save', title: 'پیش‌نویس‌های من', run: () => { Menu.closeCurrent(); Sheet.open('notes'); } });
      mm.addItem({ icon: 'flag', title: 'هایلایت و یادداشت', desc: 'روی متن انتخاب‌شده', kbd: 'Alt+N', run: () => notesMod.actions.mark() });
      mm.addSection('ابزار زنده');
      mm.addItem({
        icon: 'bolt', title: 'متر کارایی', switch: true, on: moduleEnabled('meter'), keepOpen: true,
        run: () => meterMod.actions.toggle(), dot: () => (moduleEnabled('meter') ? 'busy' : null),
      });
      mm.addItem({
        icon: 'play', title: 'دیکتهٔ صوتی', switch: true, on: voiceMod.actions.on, keepOpen: true,
        desc: voiceMod.actions.supported() ? 'گفتار → کادر نوشتن' : 'مرورگر پشتیبانی نمی‌کند',
        run: () => voiceMod.actions.toggle(),
      });
      mm.addItem({
        icon: 'eye', title: 'حالت مطالعه', switch: true, on: readingMod.actions.on, keepOpen: true,
        desc: 'فقط پیام زیر نشانگر پررنگ', run: () => readingMod.actions.toggle(), kbd: 'Alt+R',
      });
      mm.addSection('پرامپت پویا');
      mm.addItem({ icon: 'info', title: 'متغیرهای پرامپت', desc: '{{date}} {{selection}} {{lastAnswer}}…', keepOpen: true, run: () => { Menu.closeCurrent(); Sheet.open('vars'); } });
    },
  });

  addWidget({
    id: 'export', icon: 'download', tooltip: 'صادرات مکالمه (Markdown / JSON / HTML)', weight: 44,
    build(mm) {
      mm.addTitle('download', 'صادرات مکالمه', settings.exportFormat || 'markdown');
      for (const [id, f] of Object.entries(exportMod.actions.formats)) {
        mm.addItem({
          icon: id === 'markdown' ? 'codeCopy' : id === 'json' ? 'codeCopy' : id === 'html' ? 'external' : 'textAa',
          title: f.label, on: settings.exportFormat === id, switch: true, keepOpen: true,
          run: () => setSetting('exportFormat', id),
        });
      }
      mm.addSeparator();
      mm.addItem({ icon: 'copies', title: 'کپی در کلیپ‌بورد', run: () => exportMod.actions.copy() });
      mm.addItem({ icon: 'download', title: 'ذخیرهٔ فایل', desc: 'با تاریخ و عنوان گفتگو', run: () => exportMod.actions.download() });
    },
  });

  // ═══════════════════════════════════════════════════════════════════════
  // SHEET TABS
  // ═══════════════════════════════════════════════════════════════════════

  // ── EXPORT ──
  Sheet.registerTab({
    id: 'export', title: 'صادرات',
    render(body) {
      const sec = lab.row('قالب خروجی', 'فایل یا کلیپ‌بورد');
      const sel = lab.select(
        Object.entries(exportMod.actions.formats).map(([k, v]) => [k, v.label]),
        settings.exportFormat || 'markdown',
        (v) => { setSetting('exportFormat', v); preview(); },
      );
      sec.appendChild(sel);
      body.appendChild(sec);

      const prev = elx('pre', 'au-preview');
      prev.style.maxHeight = '220px';
      prev.textContent = '(برای ساخت پیش‌نمایش، دکمه را بزن)';
      body.appendChild(prev);

      const info = elx('div');
      body.appendChild(info);
      body.appendChild(lab.actionRow('خروجی', 'کپی یا ذخیره با همان قالب', [
        ['کپی', 'copies', 'primary', () => exportMod.actions.copy()],
        ['ذخیرهٔ فایل', 'download', null, () => exportMod.actions.download()],
      ]));
      body.appendChild(lab.actionRow('پیش‌نمایش', 'فقط وقتی بخواهی ساخته می‌شود', [
        ['ساخت پیش‌نمایش', 'external', null, () => {
          const f = exportMod.actions.formats[settings.exportFormat] || exportMod.actions.formats.markdown;
          const txt = f.make();
          prev.textContent = txt.slice(0, 1200) + (txt.length > 1200 ? '\n\n…' : '');
        }],
      ]));
      info.innerHTML = '<p class="au-muted" style="font-size:11.5px;padding:2px 2px 6px">…</p>';
      // count lazily: opening the sheet must never wait for a full export pass
      (window.requestIdleCallback || setTimeout)(() => {
        const n = convoMessages().length;
        info.firstElementChild.textContent = `${n} پیام در این گفتگو`;
      }, { timeout: 900 });
    },
  });

  // ── STATS ──
  Sheet.registerTab({
    id: 'stats', title: 'آمار',
    render(body) {
      const host = elx('div');
      body.appendChild(host);
      statsMod.actions.render(host);
      body.appendChild(lab.actionRow('به‌روزرسانی', 'آمار در لحظه محاسبه می‌شود', [
        ['محاسبهٔ دوباره', 'reset', 'primary', () => statsMod.actions.render(host)],
      ]));
    },
  });

  // ── DIFF ──
  Sheet.registerTab({
    id: 'diff', title: 'مقایسه',
    render(body) {
      const host = elx('div');
      body.appendChild(host);
      diffMod.actions.render(host);
      body.appendChild(lab.actionRow('مقایسهٔ پاسخ‌ها', 'دو پاسخ آخر AI کلمه‌به‌کلمه مقایسه می‌شوند', [
        ['مقایسهٔ دوباره', 'reset', 'primary', () => diffMod.actions.render(host)],
      ]));
    },
  });

  // ── LIBRARY ──
  Sheet.registerTab({
    id: 'library', title: 'کتابخانه',
    render(body) {
      const search = elx('input', 'au-input');
      search.placeholder = 'جستجو در پرامپت‌ها…';
      search.style.marginBottom = '10px';
      body.appendChild(search);

      const listHost = elx('div');
      body.appendChild(listHost);

      const editor = elx('div', 'au-lib-editor');
      editor.innerHTML = `
        <input class="au-input t" placeholder="عنوان"/>
        <textarea class="au-input x" rows="3" placeholder="متن پرامپت…"></textarea>
        <div class="au-lib-actions"></div>`;
      const tIn = editor.querySelector('.t');
      const xIn = editor.querySelector('.x');
      const acts = editor.querySelector('.au-lib-actions');
      acts.append(
        lab.btn('ذخیره', 'save', 'primary', () => {
          if (!xIn.value.trim()) return;
          libraryMod.actions.add({ title: tIn.value, text: xIn.value });
          tIn.value = ''; xIn.value = '';
          paint();
        }),
        lab.btn('پاک کردن', 'eraser', null, () => { tIn.value = ''; xIn.value = ''; }),
      );
      body.appendChild(editor);

      function paint() {
        const q = search.value;
        const items = libraryMod.actions.search(q);
        listHost.innerHTML = '';
        if (!items.length) {
          listHost.innerHTML = '<p class="au-muted" style="font-size:12px;padding:8px 2px">چیزی پیدا نشد</p>';
          return;
        }
        for (const it of items) {
          const card = elx('div', 'au-lib-card');
          const head = elx('div', 'au-lib-head');
          const b = elx('b'); b.textContent = it.title;
          head.appendChild(b);
          (it.tags || []).forEach((tg) => head.appendChild(lab.chip(tg)));
          const p = elx('p'); p.textContent = it.text.slice(0, 160);
          const row = elx('div', 'au-lib-actions');
          row.append(
            lab.btn('درج', 'sendPlus', 'primary', () => libraryMod.actions.insert(it.id)),
            lab.btn('ویرایش', 'sliders', null, () => { tIn.value = it.title; xIn.value = it.text; xIn.focus(); }),
            lab.btn('کپی', 'copies', null, async () => { await copyText(it.text); toast('کپی شد', 'success', 1200); }),
            lab.btn('حذف', 'trash', 'danger', () => { libraryMod.actions.remove(it.id); paint(); }),
          );
          card.append(head, p, row);
          listHost.appendChild(card);
        }
      }
      search.addEventListener('input', debounce(paint, 120));
      paint();
    },
  });

  // ── BOOKMARKS + NOTES ──
  Sheet.registerTab({
    id: 'notes', title: 'نشانک‌ها',
    render(body) {
      const bHost = elx('div');
      const nHost = elx('div');
      const head1 = elx('div', 'au-section-h');
      head1.innerHTML = `<span class="au-ic">${icon('pin', 14)}</span><span>نشانک‌های این گفتگو</span>`;
      const head2 = elx('div', 'au-section-h');
      head2.style.marginTop = '14px';
      head2.innerHTML = `<span class="au-ic">${icon('flag', 14)}</span><span>هایلایت و یادداشت</span>`;
      body.append(head1, bHost, head2, nHost);

      function paintB() {
        const items = bookmarkMod.actions.list();
        bHost.innerHTML = '';
        if (!items.length) {
          bHost.innerHTML = '<p class="au-muted" style="font-size:12px;padding:6px 2px">هنوز نشانکی نیست — Alt+B</p>';
          return;
        }
        for (const it of items) {
          const card = elx('div', 'au-lib-card');
          const p = elx('p'); p.textContent = `${it.role === 'user' ? '🧑' : '🤖'} ${it.text.slice(0, 150)}`;
          const row = elx('div', 'au-lib-actions');
          row.append(
            lab.btn('پرش', 'arrowDown', 'primary', () => bookmarkMod.actions.jump(it)),
            lab.btn('حذف', 'trash', 'danger', () => { bookmarkMod.actions.remove(it.id); paintB(); }),
          );
          card.append(p, row);
          bHost.appendChild(card);
        }
      }
      function paintN() {
        const items = notesMod.actions.list();
        nHost.innerHTML = '';
        if (!notesMod.actions.supported()) {
          nHost.innerHTML = '<p class="au-muted" style="font-size:12px;padding:6px 2px">این مرورگر از هایلایت پشتیبانی نمی‌کند؛ یادداشت‌ها ذخیره می‌شوند.</p>';
        }
        if (!items.length) {
          nHost.innerHTML += '<p class="au-muted" style="font-size:12px;padding:6px 2px">متنی را انتخاب کن و Alt+N بزن</p>';
          return;
        }
        for (const it of items) {
          const card = elx('div', 'au-lib-card');
          const p = elx('p'); p.textContent = it.text.slice(0, 160);
          const ta = elx('textarea', 'au-input');
          ta.rows = 2; ta.placeholder = 'یادداشت…'; ta.value = it.note || '';
          ta.addEventListener('input', debounce(() => notesMod.actions.setNote(it.id, ta.value), 400));
          const row = elx('div', 'au-lib-actions');
          row.append(lab.btn('حذف', 'trash', 'danger', () => { notesMod.actions.remove(it.id); paintN(); }));
          card.append(p, ta, row);
          nHost.appendChild(card);
        }
      }
      paintB(); paintN();
      bus.on('bookmarks:change', paintB);
      bus.on('notes:change', paintN);
    },
  });

  // ── VARS ──
  Sheet.registerTab({
    id: 'vars', title: 'متغیرها',
    render(body) {
      body.appendChild(lab.row('متغیرهای پویا', 'در متن پرامپت هر جا لازم بود بنویس'));
      for (const [token, desc] of varsMod.actions.list()) {
        const r = lab.row(token, desc);
        r.style.cursor = 'copy';
        r.addEventListener('click', async () => {
          await copyText(token);
          toast('متغیر کپی شد', 'success', 1200);
        });
        body.appendChild(r);
      }
      body.appendChild(lab.actionRow('آزمایش', 'نتیجهٔ همین حالا روی پرامپت ذخیره‌شده', [
        ['نمایش خروجی', 'flask', 'primary', () => {
          const out = varsMod.actions.expand(settings.promptText || '');
          const pre = elx('pre', 'au-preview');
          pre.textContent = out || '(پرامپت خالی است)';
          body.appendChild(pre);
        }],
      ]));
    },
  });

  // ═══════════════════════════════════════════════════════════════════════
  // PALETTE COMMANDS + GLOBAL HOTKEYS
  // ═══════════════════════════════════════════════════════════════════════
  try {
    palette.registerAll([
      { title: 'صادرات مکالمه', icon: 'download', keywords: 'export md json', run: () => Sheet.open('export') },
      { title: 'آمار گفتگو', icon: 'message', keywords: 'stats tokens words', run: () => Sheet.open('stats') },
      { title: 'مقایسهٔ دو پاسخ', icon: 'trophy', keywords: 'diff compare', run: () => Sheet.open('diff') },
      { title: 'کتابخانهٔ پرامپت', icon: 'clipboardList', keywords: 'library prompt', run: () => Sheet.open('library') },
      { title: 'نشانک‌گذاری اینجا', icon: 'pin', keywords: 'bookmark mark', run: () => bookmarkMod.actions.add() },
      { title: 'هایلایت متن انتخابی', icon: 'flag', keywords: 'highlight note', run: () => notesMod.actions.mark() },
      { title: 'متر کارایی', icon: 'bolt', keywords: 'fps perf meter', run: () => meterMod.actions.toggle() },
      { title: 'دیکتهٔ صوتی', icon: 'play', keywords: 'voice speech', run: () => voiceMod.actions.toggle() },
      { title: 'حالت مطالعه', icon: 'eye', keywords: 'reading focus', run: () => readingMod.actions.toggle() },
      { title: 'متغیرهای پرامپت', icon: 'info', keywords: 'variables template', run: () => Sheet.open('vars') },
    ]);
  } catch (_) {}
  // ═══════════════════════════════════════════════════════════════════════
  // 16 · SETTINGS SHEET — tab builders (schema-driven, live-applied)
  // ═══════════════════════════════════════════════════════════════════════
  const ui = {
    section(title, iconName, sub) {
      const s = elx('div', 'au-section');
      const h = elx('div', 'au-section-h');
      h.innerHTML = `<span class="au-ic">${icon(iconName, 14)}</span><span>${title}</span>${sub ? `<small>${sub}</small>` : ''}`;
      const body = elx('div');
      s.appendChild(h); s.appendChild(body);
      return { root: s, body };
    },
    rowSwitch({ title, desc, get, set }) {
      const row = elx('div', 'au-row');
      row.innerHTML = `<div class="au-row-t"><b>${title}</b>${desc ? `<small>${desc}</small>` : ''}</div>`;
      const c = elx('div', 'au-row-c');
      const sw = elx('div', 'au-switch');
      sw.setAttribute('role', 'switch');
      sw.tabIndex = 0;
      const paint = () => { sw.dataset.on = get() ? '1' : '0'; };
      const flip = () => { set(!get()); paint(); };
      sw.addEventListener('click', flip);
      sw.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
      paint();
      c.appendChild(sw); row.appendChild(c);
      return row;
    },
    rowRange({ title, desc, min, max, step, get, set, format }) {
      const row = elx('div', 'au-row');
      row.style.flexDirection = 'column';
      row.style.alignItems = 'stretch';
      row.style.gap = '7px';
      row.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
        <div class="au-row-t"><b>${title}</b>${desc ? `<small>${desc}</small>` : ''}</div>
        <b class="au-mono" style="color:var(--au-accent);font-size:11px">${format(get())}</b></div>`;
      const input = elx('input', 'au-range');
      input.type = 'range'; input.min = min; input.max = max; input.step = step || 1; input.value = get();
      const label = row.querySelector('.au-mono');
      const paint = (v) => {
        input.style.setProperty('--fill', ((v - min) / (max - min) * 100) + '%');
        label.textContent = format(+v);
      };
      paint(get());
      input.addEventListener('input', () => { paint(+input.value); set(+input.value); });
      row.appendChild(input);
      return row;
    },
    rowNum({ title, desc, min, max, get, set }) {
      const row = elx('div', 'au-row');
      row.innerHTML = `<div class="au-row-t"><b>${title}</b>${desc ? `<small>${desc}</small>` : ''}</div>`;
      const c = elx('div', 'au-row-c');
      const wrap = elx('div', 'au-num');
      const btnM = elx('button'); btnM.textContent = '−';
      const val = elx('b'); val.textContent = get();
      const btnP = elx('button'); btnP.textContent = '+';
      btnM.addEventListener('click', () => { const v = clamp(get() - 1, min, max); set(v); val.textContent = v; });
      btnP.addEventListener('click', () => { const v = clamp(get() + 1, min, max); set(v); val.textContent = v; });
      wrap.append(btnM, val, btnP);
      c.appendChild(wrap); row.appendChild(c);
      return row;
    },
    rowAction({ title, desc, buttons }) {
      const row = elx('div', 'au-row');
      row.style.flexDirection = 'column';
      row.style.alignItems = 'stretch';
      row.style.gap = '8px';
      row.innerHTML = `<div class="au-row-t"><b>${title}</b>${desc ? `<small>${desc}</small>` : ''}</div>`;
      const wrap = elx('div');
      wrap.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap';
      buttons.forEach(([label, ic, variant, run]) => {
        const b = elx('button', 'au-act');
        if (variant) b.dataset[variant] = '1';
        b.innerHTML = `${icon(ic, 13)} ${label}`;
        b.addEventListener('click', run);
        wrap.appendChild(b);
      });
      row.appendChild(wrap);
      return row;
    },
    rowCustom(node) { const r = elx('div', 'au-row'); r.style.display = 'block'; r.appendChild(node); return r; },
  };

  function afterChange() { bus.emit('settings:change', { key: '*', value: null }); }

  // ─────────────────────────────────────────────────────────────────────
  // TAB: ظاهر و چیدمان
  // ─────────────────────────────────────────────────────────────────────
  Sheet.registerTab({
    id: 'appearance', title: 'ظاهر و چیدمان',
    render(body) {
      const t1 = ui.section('چیدمان نوار', 'layout');
      // ── settings panel placement (v1.4.1) ──
      const tSide = ui.section('جای پنل تنظیمات', 'panel', 'این پنل را بکش یا جای پیش‌فرضش را انتخاب کن');
      const pick = elx('div', 'au-sidepick');
      const SIDES = [
        ['right', 'راست', '▐'],
        ['left', 'چپ', '▌'],
        ['bottom', 'پایین', '▄'],
        ['float', 'شناور', '◱'],
      ];
      const paintPick = () => {
        pick.querySelectorAll('button').forEach((b) => (b.dataset.on = b.dataset.side === settings.sheetSide ? '1' : '0'));
      };
      SIDES.forEach(([val, label, glyph]) => {
        const b = elx('button');
        b.dataset.side = val;
        b.innerHTML = `<span>${glyph}</span>${label}`;
        b.addEventListener('click', () => {
          saveSettings({ sheetSide: val, sheetPos: null });
          settings.sheetPos = null;
          Sheet.applyPlacement();
          paintPick();
          toast('جای پنل عوض شد', 'success', 1400);
        });
        pick.appendChild(b);
      });
      tSide.body.append(ui.rowCustom(pick));
      paintPick();
      const sizeRow = elx('input', 'au-range au-sheet-size');
      sizeRow.type = 'range';
      sizeRow.min = 320; sizeRow.max = 780; sizeRow.step = 10;
      sizeRow.value = settings.sheetSize || 430;
      sizeRow.addEventListener('input', () => {
        settings.sheetSize = +sizeRow.value;
        Sheet.applyPlacement();
      });
      sizeRow.addEventListener('change', () => saveSettings({ sheetSize: +sizeRow.value }));
      const sizeWrap = elx('div');
      sizeWrap.style.padding = '4px 0 2px';
      sizeWrap.appendChild(sizeRow);
      tSide.body.append(
        ui.rowCustom(sizeWrap),
        ui.rowCustom((() => {
          const d = elx('div');
          d.style.cssText = 'font-size:11px;color:var(--au-text-dim);line-height:1.7;padding:2px 2px 0';
          d.textContent = 'راهنما: نوار بالای پنل را بگیر و بکش تا شناور شود · لبهٔ کنار را بکش تا عرض عوض شود';
          return d;
        })()),
      );
      body.appendChild(tSide.root);

      t1.body.append(
        ui.rowCustom((() => {
          const wrap = elx('div');
          wrap.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:7px;padding:10px 0 4px';
          const opts = [
            ['dock', 'ردیف افقی', 'dockBottom', 'یک ردیف کامل — پیش‌فرض'],
            ['cluster', 'ستون شیشه‌ای', 'cluster', 'عمودی، کنار لبه'],
            ['pill', 'قرص باریک', 'pill', 'فقط آیکون‌ها'],
          ];
          opts.forEach(([id, name, ic, desc]) => {
            const card = elx('div');
            card.className = 'au-card-opt';
            card.style.cssText = 'cursor:pointer;border:1px solid var(--au-border-strong);border-radius:12px;padding:12px 8px;text-align:center;transition:all .15s ease;background:rgba(255,255,255,.02)';
            card.innerHTML = `<div style="color:${settings.layout === id ? 'var(--au-accent)' : 'var(--au-text-dim)'};display:flex;justify-content:center">${icon(ic, 22)}</div>
              <b style="display:block;font-size:11px;margin-top:6px">${name}</b>
              <small style="font-size:9px;color:var(--au-text-faint);display:block;margin-top:2px;line-height:1.5">${desc}</small>`;
            if (settings.layout === id) { card.style.borderColor = 'rgba(233,193,118,.55)'; card.style.background = 'rgba(233,193,118,.07)'; }
            card.addEventListener('click', () => {
              saveSettings({ layout: id, pos: null });
              wrap.querySelectorAll('.au-card-opt').forEach((c) => { c.style.borderColor = ''; c.style.background = 'rgba(255,255,255,.02)'; });
              card.style.borderColor = 'rgba(233,193,118,.55)'; card.style.background = 'rgba(233,193,118,.07)';
              rerenderAll(); Sheet.close(); toast('چیدمان تغییر کرد', 'success', 1400);
            });
            wrap.appendChild(card);
          });
          return wrap;
        })())
      );
      t1.body.append(
        ui.rowSwitch({ title: 'حالت کوچک', desc: 'نوار به نشان کوچک جمع می‌شود', get: () => settings.mini, set: (v) => { setSetting('mini', v); renderDock(); bindDockDrag(); } }),
        ui.rowSwitch({ title: 'محو شدن هنگام اسکرول', desc: 'برای خواندن راحت‌تر، نوار کمرنگ می‌شود', get: () => settings.autoHide, set: (v) => setSetting('autoHide', v) }),
        ui.rowSwitch({ title: 'نمایش نوار وضعیت (HUD)', desc: 'وضعیت اسکرول، پیام‌ها و… گوشه‌ی صفحه', get: () => settings.hud, set: (v) => { setSetting('hud', v); HUD.refresh(); } }),
        ui.rowSwitch({ title: 'نشان طلایی وقتی نوار پنهان است', get: () => settings.launcher, set: (v) => { setSetting('launcher', v); applyToolbarVisibility(); } }),
        ui.rowRange({ title: 'شفافیت نوار', min: 30, max: 100, step: 2, get: () => Math.round(settings.opacity * 100), set: (v) => { setSetting('opacity', v / 100); if (state.dockEl) state.dockEl.style.opacity = v / 100; }, format: (v) => v + '٪' }),
        ui.rowAction({
          title: 'بازگردانی موقعیت', desc: 'نوار به گوشه‌ی پیش‌فرض برگردد',
          buttons: [
            ['ری‌دک وسط', 'dockBottom', '', () => { saveSettings({ pos: null, edge: 'bottom', align: 'center' }); rerenderAll(); }],
            ['گوشه راست', 'pin', '', () => { saveSettings({ pos: null, edge: 'bottom', align: 'end' }); rerenderAll(); }],
            ['نوار پنهان', 'eyeOff', 'danger', () => { state.toolbarHidden = true; saveSettings({ toolbarHidden: true }); applyToolbarVisibility(); }],
          ],
        }),
      );

      const t2 = ui.section('ماژول‌ها', 'layers', 'روشن/خاموش');
      const mods = [
        ['collapse', 'کدهای جمع‌شونده', 'fold'],
        ['copy', 'کپی سریع', 'copies'],
        ['scroll', 'اسکرول خودکار', 'scroll'],
        ['perf', 'حالت سبک', 'bolt'],
        ['font', 'تایپوگرافی فارسی', 'fontFa'],
        ['prompt', 'پرامپت خلاصه', 'sparkles'],
        ['outline', 'مسیر گفتگو', 'outline'],
        ['tools', 'ابزارهای حرفه‌ای', 'sparkles'],
        ['zen', 'حالت تمرکز', 'eyeOff'],
        ['search', 'جستجوی درون‌گفتگو', 'search'],
        ['draft', 'پیش‌نویس خودکار', 'save'],
        ['quote', 'نقل قول', 'message'],
        ['governor', 'نگهبان کارایی', 'bolt'],
      ];
      for (const [id, name, ic] of mods) {
        t2.body.append(ui.rowSwitch({
          title: name,
          get: () => moduleEnabled(id),
          set: (v) => { setSetting(id, v); modules[id]?.onSettings?.(); },
        }));
      }
      t2.body.append(ui.rowAction({
        title: 'ابزارهای پیشرفته',
        buttons: [
          ['عیب‌یابی', 'bolt', '', () => openDiag()],
          ['میانبرها', 'keyboard', '', () => openShortcuts()],
          ['پالت فرمان', 'search', '', () => { Sheet.close(); setTimeout(() => palette.open(), 120); }],
        ],
      }));

      body.append(t1.root, t2.root);
    },
  });

  // ─────────────────────────────────────────────────────────────────────
  // TAB: کدها (collapse + copy rails)
  // ─────────────────────────────────────────────────────────────────────
  Sheet.registerTab({
    id: 'code', title: 'کدها',
    render(body) {
      const t1 = ui.section('بلاک‌های کد', 'fold');
      t1.body.append(
        ui.rowSwitch({ title: 'فعال بودن جمع‌شدن کدها', get: () => moduleEnabled('collapse'), set: (v) => { setSetting('collapse', v); collapseMod.onSettings(); } }),
        ui.rowSwitch({ title: 'جمع‌کردن خودکار کدهای جدید', desc: 'همه‌ی بلاک‌های تازه جمع می‌شوند', get: () => settings.autoCollapse, set: (v) => { setSetting('autoCollapse', v); if (v) collapseMod.actions.collapseAll(); } }),
        ui.rowSwitch({ title: 'راهنمای شناور روی هدر', get: () => settings.collapseHints, set: (v) => setSetting('collapseHints', v) }),
        ui.rowSwitch({ title: 'ریل ابزار کنار بلاک', desc: 'دکمه‌های جمع‌کردن و کپی کنار کد', get: () => settings.collapseShowFooter, set: (v) => { setSetting('collapseShowFooter', v); blockKit.refreshAll(); } }),
        ui.rowAction({
          title: 'عملیات سریع',
          buttons: [
            ['جمع همه', 'collapseAll', '', () => collapseMod.actions.collapseAll()],
            ['باز کردن همه', 'expandAll', '', () => collapseMod.actions.expandAll()],
          ],
        }),
      );
      const t2 = ui.section('کپی', 'copies');
      t2.body.append(
        ui.rowSwitch({ title: 'دکمه کپی کنار کدها', get: () => settings.copyCodeColumn, set: (v) => { setSetting('copyCodeColumn', v); blockKit.refreshAll(); } }),
        ui.rowSwitch({ title: 'کپی پیام کاربر', get: () => settings.copyUser, set: (v) => { setSetting('copyUser', v); copyMod.onSettings(); } }),
        ui.rowSwitch({ title: 'کپی پاسخ AI', get: () => settings.copyAi, set: (v) => { setSetting('copyAi', v); copyMod.onSettings(); } }),
        ui.rowSwitch({ title: 'در حالت مقایسه/بتل', desc: 'به‌طور پیش‌فرض مخفی است تا شلوغ نشود', get: () => settings.copyAiCarousel, set: (v) => { setSetting('copyAiCarousel', v); copyMod.onSettings(); } }),
      );
      body.append(t1.root, t2.root);
    },
  });

  // ─────────────────────────────────────────────────────────────────────
  // TAB: اسکرول
  // ─────────────────────────────────────────────────────────────────────
  Sheet.registerTab({
    id: 'scroll', title: 'اسکرول',
    render(body) {
      const t = ui.section('اسکرول خودکار', 'scroll');
      t.body.append(
        ui.rowSwitch({ title: 'فعال باشد', get: () => moduleEnabled('scroll'), set: (v) => { setSetting('scroll', v); scrollMod.onSettings(); } }),
        ui.rowSwitch({ title: 'هنگام باز شدن صفحه روشن باشد', get: () => settings.scrollStartOn, set: (v) => setSetting('scrollStartOn', v) }),
        ui.rowRange({ title: 'حساسیت ته بودن', desc: 'فاصله‌ی مجاز از انتهای چت', min: 30, max: 260, step: 10, get: () => settings.scrollNearPx, set: (v) => setSetting('scrollNearPx', v), format: (v) => v + 'px' }),
        ui.rowAction({
          title: 'عملیات',
          buttons: [
            ['رفتن به ته', 'arrowDown', '', () => scrollMod.actions.bottom()],
            ['توقف / ادامه', 'pause', '', () => scrollMod.actions.toggle()],
          ],
        }),
        ui.rowCustom((() => { const p = elx('div'); p.style.cssText = 'padding:10px 0;font-size:10.5px;color:var(--au-text-faint);line-height:1.9'; p.innerHTML = 'میان‌برها: <span class="au-kbd">End</span> چسبیدن به ته · <span class="au-kbd">Alt+S</span> روشن/خاموش · اسکرول به بالا = مکث خودکار<br>در همه‌ی حالت‌ها (چت مستقیم، ایجنت، بتل، کنار‌هم) کار می‌کند.'; return p; })())
      );
      body.append(t.root);
    },
  });

  // ─────────────────────────────────────────────────────────────────────
  // TAB: تایپوگرافی
  // ─────────────────────────────────────────────────────────────────────
  Sheet.registerTab({
    id: 'font', title: 'تایپوگرافی',
    render(body) {
      const t = ui.section('فونت فارسی', 'fontFa', 'Segoe UI ویندوز');
      t.body.append(
        ui.rowSwitch({ title: 'فعال باشد', get: () => moduleEnabled('font'), set: (v) => { setSetting('font', v); fontMod.onSettings(); } }),
        ui.rowRange({ title: 'اندازه فارسی', desc: 'مستقل از انگلیسی', min: 80, max: 160, step: 5, get: () => settings.fontFaScale, set: (v) => fontMod.actions.setFa(v), format: (v) => v + '٪' }),
        ui.rowRange({ title: 'اندازه کلی / انگلیسی', desc: 'زوم صفحه (مانند Ctrl+=)', min: 80, max: 160, step: 5, get: () => settings.fontZoom, set: (v) => fontMod.actions.setZoom(v), format: (v) => v + '٪' }),
        ui.rowAction({
          title: 'ریست', buttons: [['بازگشت به ۱۰۰٪', 'reset', '', () => fontMod.actions.reset()]],
        }),
        ui.rowCustom((() => { const p = elx('div'); p.style.cssText = 'padding:10px 0;font-size:10.5px;color:var(--au-text-faint);line-height:1.9'; p.innerHTML = 'فارسی با فونت <b style="color:var(--au-text-dim)">Segoe UI</b> خود ویندوز رندر می‌شود و انگلیسی فونت سایت می‌ماند. میان‌برها: <span class="au-kbd">Alt</span> <span class="au-kbd">=</span>/<span class="au-kbd">−</span> اندازه کلی · <span class="au-kbd">Alt+Shift</span> <span class="au-kbd">=</span>/<span class="au-kbd">−</span> فارسی · <span class="au-kbd">Alt+0</span> ریست'; return p; })())
      );
      body.append(t.root);
    },
  });

  // ─────────────────────────────────────────────────────────────────────
  // TAB: پرامپت
  // ─────────────────────────────────────────────────────────────────────
  Sheet.registerTab({
    id: 'prompt', title: 'پرامپت',
    render(body) {
      const t = ui.section('پرامپت خلاصه', 'sparkles', 'ذخیره‌ی محلی');
      const ta = elx('textarea', 'au-textin');
      ta.placeholder = 'مثلاً: پاسخ را خلاصه و به فارسی بنویس…';
      ta.value = settings.promptText || '';
      const counter = elx('div');
      counter.style.cssText = 'font-size:10px;color:var(--au-text-faint);text-align:left;padding:4px 0;direction:ltr';
      const paint = () => (counter.textContent = `${ta.value.length} chars`);
      paint();
      ta.addEventListener('input', paint);
      const save = elx('div');
      save.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;padding-top:8px';
      const b1 = elx('button', 'au-act'); b1.dataset.primary = '1'; b1.innerHTML = `${icon('save', 13)} ذخیره`;
      const b2 = elx('button', 'au-act'); b2.innerHTML = `${icon('sendPlus', 13)} درج در کادر`;
      const b3 = elx('button', 'au-act'); b3.dataset.danger = '1'; b3.innerHTML = `${icon('eraser', 13)} پاک کردن`;
      b1.addEventListener('click', () => { setSetting('promptText', ta.value); toast('پرامپت ذخیره شد', 'success'); });
      b2.addEventListener('click', () => { setSetting('promptText', ta.value); promptMod.actions.insert(); });
      b3.addEventListener('click', () => { ta.value = ''; paint(); setSetting('promptText', ''); });
      save.append(b1, b2, b3);
      t.body.append(ui.rowCustom((() => { const w = elx('div'); w.append(ta, counter, save); return w; })()));

      const sel = elx('input', 'au-textin');
      sel.setAttribute('dir', 'ltr');
      sel.placeholder = 'textarea.composer-input  (اختیاری)';
      sel.value = settings.promptSelector || '';
      sel.addEventListener('change', () => setSetting('promptSelector', sel.value.trim()));
      t.body.append(ui.rowCustom((() => {
        const w = elx('div');
        w.innerHTML = '<div style="font-size:11px;color:var(--au-text-dim);padding:4px 0 6px">سلکتور سفارشی کادر نوشتن (اگر تشخیص خودکار نگرفت)</div>';
        w.appendChild(sel);
        return w;
      })()));
      t.body.append(
        ui.rowSwitch({ title: 'ارسال خودکار پس از درج', desc: 'در صورت فعال بودن، دکمه ارسال هم زده می‌شود', get: () => settings.promptAutoSend, set: (v) => setSetting('promptAutoSend', v) }),
      );
      body.append(t.root);
    },
  });

  // ─────────────────────────────────────────────────────────────────────
  // TAB: کارایی
  // ─────────────────────────────────────────────────────────────────────
  Sheet.registerTab({
    id: 'perf', title: 'کارایی',
    render(body) {
      const t = ui.section('حالت سبک (DOM Optimizer)', 'bolt', 'برای چت‌های سنگین');
      t.body.append(
        ui.rowSwitch({ title: 'فعال باشد', desc: 'پیشنهاد: فقط وقتی اسکرول کند شد روشن کن', get: () => moduleEnabled('perf'), set: (v) => perfMod.actions.enable(v) }),
        ui.rowSwitch({ title: 'پنهان‌سازی پیام‌های قدیمی', get: () => settings.perfAutoClean, set: (v) => setSetting('perfAutoClean', v) }),
        ui.rowNum({ title: 'تعداد پیام‌های نمایان', min: 2, max: 40, get: () => settings.perfVisibleMessages, set: (v) => { setSetting('perfVisibleMessages', v); perfMod.onSettings(); } }),
        ui.rowSwitch({ title: 'فشرده‌سازی کد Shiki', desc: 'حذف هزاران span رنگی از پیام‌های قدیمی', get: () => settings.perfFlatten, set: (v) => setSetting('perfFlatten', v) }),
        ui.rowSwitch({ title: 'حذف ترنزیشن‌های سنگین', get: () => settings.perfKillTransitions, set: (v) => { setSetting('perfKillTransitions', v); perfMod.onSettings(); } }),
        ui.rowSwitch({ title: 'حذف بلورهای GPU', desc: 'روی کارت‌های ضعیف مؤثر است', get: () => settings.perfKillBlurs, set: (v) => { setSetting('perfKillBlurs', v); perfMod.onSettings(); } }),
        ui.rowSwitch({ title: 'Containment (جداسازی لایه‌ها)', get: () => settings.perfContainment, set: (v) => { setSetting('perfContainment', v); perfMod.onSettings(); } }),
        ui.rowAction({ title: 'عملیات', buttons: [['پاک‌سازی فوری', 'broom', '', () => perfMod.actions.clean()], ['نمایش همه پیام‌ها', 'eye', '', () => perfMod.actions.showAll()]] }),
      );
      body.append(t.root);
    },
  });

  // ─────────────────────────────────────────────────────────────────────
  // TAB: ابزارهای حرفه‌ای
  // ─────────────────────────────────────────────────────────────────────
  Sheet.registerTab({
    id: 'pro', title: 'ابزارهای حرفه‌ای',
    render(body) {
      const t1 = ui.section('تمرکز و پیمایش', 'eyeOff');
      t1.body.append(
        ui.rowSwitch({ title: 'حالت تمرکز (Zen)', desc: 'سایدبار و کروم سایت پنهان می‌شود؛ گفتگو در مرکز', get: () => zenMod.actions.on, set: (v) => zenMod.actions.set(v) }),
        ui.rowSwitch({ title: 'جستجو در گفتگو', desc: `میان‌بر ${MOD}+F — با هایلایت و پیمایش نتایج`, get: () => moduleEnabled('search'), set: (v) => setSetting('search', v) }),
        ui.rowAction({ title: 'اجرای سریع', buttons: [
          ['باز کردن جستجو', 'search', '', () => { Sheet.close(); setTimeout(() => searchMod.actions.open(), 150); }],
          ['تمرکز روشن/خاموش', 'eyeOff', '', () => zenMod.actions.toggle()],
        ] }),
      );
      const t2 = ui.section('نوشتن', 'message');
      t2.body.append(
        ui.rowSwitch({ title: 'ذخیرهٔ خودکار پیش‌نویس', desc: 'متن کادر نوشتن بعد از رفرش گم نمی‌شود', get: () => moduleEnabled('draft'), set: (v) => setSetting('draft', v) }),
        ui.rowSwitch({ title: 'بازیابی خودکار پیش‌نویس', desc: 'اگر کادر خالی بود، خودکار پر شود', get: () => settings.draftAutoRestore, set: (v) => setSetting('draftAutoRestore', v) }),
        ui.rowSwitch({ title: 'نقل قول با انتخاب متن', desc: 'متن را انتخاب کن → چیپ «نقل قول» → داخل کادر', get: () => moduleEnabled('quote'), set: (v) => setSetting('quote', v) }),
        ui.rowAction({ title: 'پیش‌نویس', buttons: [
          ['بازیابی همین حالا', 'reset', '', () => draftMod.actions.restore()],
          ['حذف پیش‌نویس', 'trash', 'danger', () => { draftMod.actions.clear(); toast('پیش‌نویس پاک شد', 'info'); }],
        ] }),
      );
      const t3 = ui.section('کارایی و پایداری', 'bolt');
      t3.body.append(
        ui.rowSwitch({ title: 'نگهبان کارایی (Governor)', desc: 'صفحهٔ سنگین → حالت سبک خودکار؛ سبک شد → ترمیم', get: () => moduleEnabled('governor'), set: (v) => setSetting('governor', v) }),
        ui.rowSwitch({ title: 'حالت سبک اجباری', desc: 'برای سیستم‌های ضعیف: حذف تزئینات و انیمیشن‌های سنگین', get: () => !!settings.lite, set: (v) => { setSetting('lite', v); modules.governor?.actions?.auto(v, 'manual'); } }),
        ui.rowCustom((() => {
          const p = elx('div');
          p.style.cssText = 'padding:10px 0;font-size:10.5px;color:var(--au-text-faint);line-height:1.9';
          const s0 = modules.governor?.actions?.stats?.() || {};
          p.innerHTML = `وضعیت فعلی: نودهای صفحه <b class="au-mono" style="color:var(--au-accent)">${s0.nodeCount || '—'}</b>
            · حالت سبک: <b style="color:${s0.autoLite ? 'var(--au-green)' : 'var(--au-text-faint)'}">${s0.autoLite ? 'روشن' : 'خاموش'}</b>
            <br>موتور این نسخه هیچ اسکن کامل DOM و هیچ حلقهٔ خودبیدارشونده‌ای ندارد؛ در تب پس‌زمینه هم کاملاً می‌خوابد.`;
          return p;
        })())
      );
      body.append(t1.root, t2.root, t3.root);
    },
  });

  // ─────────────────────────────────────────────────────────────────────
  // TAB: درباره / میان‌برها
  // ─────────────────────────────────────────────────────────────────────
  Sheet.registerTab({
    id: 'about', title: 'درباره',
    render(body) {
      const t = ui.section('Arena Ultimate', 'logo', `v${VERSION}`);
      const intro = elx('div');
      intro.style.cssText = 'padding:12px 0 4px;font-size:11px;color:var(--au-text-dim);line-height:2';
      intro.innerHTML = `
        سوئیت یکپارچه‌ای که ۶ اسکریپت جدا را در <b style="color:var(--au-text)">یک نوار ابزار شیک</b> ادغام می‌کند:
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;margin-top:8px;font-size:10.5px">
          <span>🪄 کدهای جمع‌شونده</span><span>⚡ بهینه‌ساز DOM</span>
          <span>⧉ کپی شناور</span><span>⬇ اسکرول خودکار</span>
          <span>ف Segoe UI فارسی</span><span>✧ پرامپت خلاصه</span>
        </div>
        <div style="margin-top:10px">همه‌ی تنظیمات در حافظه‌ی Tampermonkey ذخیره می‌شود و روی همه‌ی صفحات <b style="color:var(--au-text)">arena.ai</b> اعمال می‌گردد.</div>`;
      t.body.append(ui.rowCustom(intro));
      t.body.append(ui.rowAction({
        title: 'میان‌برها و ابزارها',
        buttons: [
          ['راهنمای میان‌برها', 'keyboard', '', () => openShortcuts()],
          ['عیب‌یابی', 'bolt', '', () => openDiag()],
          ['پنهان‌کردن نوار', 'eyeOff', 'danger', () => { state.toolbarHidden = true; saveSettings({ toolbarHidden: true }); applyToolbarVisibility(); Sheet.close(); }],
        ],
      }));
      body.append(t.root);
    },
  });

  // ═══════════════════════════════════════════════════════════════════════
  // 17 · PALETTE COMMANDS — every meaningful action in one registry
  // ═══════════════════════════════════════════════════════════════════════
  function registerPalette() {
    const C = (c) => palette.register(c);
    // navigation
    Sheet.tabs.forEach((t) => C({ title: 'تنظیمات: ' + t.title, icon: 'sliders', hint: 'مرکز کنترل', keywords: 'settings ' + t.id, run: () => Sheet.open(t.id) }));
    C({ title: 'عیب‌یابی و وضعیت موتور', icon: 'bolt', kbd: '', run: () => openDiag() });
    C({ title: 'راهنمای میان‌برهای صفحه‌کلید', icon: 'keyboard', run: () => openShortcuts() });
    C({ title: 'پنهان‌کردن نوار ابزار', icon: 'eyeOff', run: () => { state.toolbarHidden = true; saveSettings({ toolbarHidden: true }); applyToolbarVisibility(); } });
    C({ title: 'ری‌دک نوار (وسط-پایین)', icon: 'dockBottom', run: () => { saveSettings({ pos: null, edge: 'bottom', align: 'center', layout: 'dock', mini: false }); rerenderAll(); } });
    C({ title: 'چیدمان: ستون شیشه‌ای', icon: 'cluster', run: () => { saveSettings({ layout: 'cluster', pos: null, mini: false }); rerenderAll(); } });
    C({ title: 'حالت کوچک نوار', icon: 'mini', run: () => { setSetting('mini', !settings.mini); renderDock(); bindDockDrag(); } });
    // collapse
    C({ title: 'جمع کردن همه‌ی کدها', icon: 'collapseAll', kbd: 'Alt+C', keywords: 'code collapse', run: () => collapseMod.actions.collapseAll() });
    C({ title: 'باز کردن همه‌ی کدها', icon: 'expandAll', kbd: 'Alt+X', keywords: 'code expand', run: () => collapseMod.actions.expandAll() });
    C({ title: 'جمع‌کردن خودکار کدها: روشن/خاموش', icon: 'fold', run: () => setSetting('autoCollapse', !settings.autoCollapse) });
    // copy
    C({ title: 'کپی آخرین پاسخ AI', icon: 'clipboardList', keywords: 'copy markdown', run: () => {
      const list = $$('.bg-surface-primary').filter((n) => kit.isAIMessage(n));
      const last = list[list.length - 1];
      if (!last) return toast('پاسخی پیدا نشد', 'warn');
      kit.copyText(messageMarkdown(last, false)).then((ok) => toast(ok ? 'کپی شد' : 'کپی نشد', ok ? 'success' : 'error'));
    } });
    // scroll
    C({ title: 'اسکرول خودکار: روشن/خاموش', icon: 'scroll', kbd: 'Alt+S', run: () => scrollMod.actions.toggle() });
    C({ title: 'رفتن به ته چت', icon: 'arrowDown', run: () => scrollMod.actions.bottom() });
    C({ title: 'رفتن به بالای چت', icon: 'scroll', run: () => scrollMod.actions.top() });
    // professional tools
    C({ title: 'حالت تمرکز (Zen): روشن/خاموش', icon: 'eyeOff', kbd: 'Alt+Z', keywords: 'focus zen', run: () => zenMod.actions.toggle() });
    C({ title: 'جستجو در گفتگو', icon: 'search', kbd: `${MOD}+F`, keywords: 'find search', run: () => searchMod.actions.open() });
    C({ title: 'بازیابی پیش‌نویس', icon: 'reset', keywords: 'draft restore', run: () => draftMod.actions.restore() });
    C({ title: 'حذف پیش‌نویس', icon: 'trash', keywords: 'draft clear', run: () => { draftMod.actions.clear(); toast('پیش‌نویس پاک شد', 'info'); } });
    C({ title: 'قفل/آزاد کردن نوار (Drag lock)', icon: 'pin', keywords: 'lock drag', run: () => { setSetting('locked', !settings.locked); toast(settings.locked ? 'نوار قفل شد (Alt+درگ برای جابه‌جایی)' : 'قفل نوار باز شد', 'success'); } });
    C({ title: 'حالت سبک اجباری: روشن/خاموش', icon: 'bolt', keywords: 'lite performance', run: () => modules.governor?.actions?.toggle?.() });
    // perf
    C({ title: 'حالت سبک: روشن/خاموش', icon: 'bolt', keywords: 'performance optimizer', run: () => perfMod.actions.enable(!moduleEnabled('perf')) });
    C({ title: 'پاک‌سازی فوری DOM', icon: 'broom', run: () => perfMod.actions.clean() });
    // font
    C({ title: 'فونت فارسی بزرگ‌تر', icon: 'zoomIn', kbd: 'Alt+Shift+=', run: () => fontMod.actions.setFa(settings.fontFaScale + 5) });
    C({ title: 'فونت فارسی کوچک‌تر', icon: 'zoomOut', kbd: 'Alt+Shift+−', run: () => fontMod.actions.setFa(settings.fontFaScale - 5) });
    C({ title: 'ریست اندازه‌ها (۱۰۰٪)', icon: 'reset', kbd: 'Alt+0', run: () => fontMod.actions.reset() });
    // prompt
    C({ title: 'درج پرامپت خلاصه در کادر', icon: 'sendPlus', kbd: 'Alt+P', run: () => promptMod.actions.insert() });
    C({ title: 'ویرایش پرامپت خلاصه', icon: 'sliders', run: () => Sheet.open('prompt') });

  }
  registerPalette();

  // ═══════════════════════════════════════════════════════════════════════
  // 18 · GLOBAL HOTKEYS (suite level)
  // ═══════════════════════════════════════════════════════════════════════
  hotkey('alt+t', () => Sheet.toggle());
  // alt+1…6 = quick-open widget menus
  hotkey('alt+1', () => openMenuById('collapse'));
  hotkey('alt+2', () => openMenuById('copy'));
  hotkey('alt+3', () => openMenuById('scroll'));
  hotkey('alt+4', () => openMenuById('perf'));
  hotkey('alt+5', () => openMenuById('font'));
  hotkey('alt+6', () => openMenuById('prompt'));
  function openMenuById(id) {
    const b = state.dockEl?.querySelector(`[data-widget="${id}"]`);
    b?.click();
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 19 · SETTINGS FAN-OUT — one change, everyone listens
  // ═══════════════════════════════════════════════════════════════════════
  // Which settings keys each module actually reacts to.
  const MODULE_DEPS = {
    collapse: ['collapse', 'autoCollapse', 'collapseHints', 'collapseShowFooter', 'copy', 'copyCodeColumn'],
    copy: ['copy', 'copyUser', 'copyAi', 'copyAiCarousel', 'copyCodeColumn'],
    scroll: ['scroll', 'scrollStartOn', 'scrollNearPx'],
    perf: ['perf', 'perfVisibleMessages', 'perfFlatten', 'perfKillTransitions', 'perfKillBlurs', 'perfContainment', 'perfAutoClean'],
    font: ['font', 'fontFaScale', 'fontZoom'],
    prompt: ['prompt', 'promptText', 'promptSelector', 'promptAutoSend'],
    draft: ['draft', 'draftAutoRestore'],
    quote: ['quote'],
    search: ['search'],
    zen: ['zen'],
    governor: ['governor', 'lite'],
    outline: ['outline'],
    // v1.4.0 labs
    meter: ['meter'],
    voice: ['voice', 'voiceLang'],
    reading: ['reading'],
    export: ['exportFormat'],
    library: ['library'],
    bookmarks: ['bookmarks'],
    stats: ['stats'],
    diff: ['diff'],
    vars: ['vars'],
    notes: ['notes'],
  };

  const dirty = new Set();
  let flushTimer = null;

  function markDirty(key) {
    const global = ['layout', 'mini', 'opacity', 'hud', 'toolbarHidden', 'launcher', 'pos', 'edge', 'align', 'locked', 'snap', 'hotkeys', 'hiddenModules'];
    if (key === '*' || global.includes(key)) {
      Object.keys(MODULE_DEPS).forEach((m) => dirty.add(m));
      return;
    }
    for (const m in MODULE_DEPS) if (MODULE_DEPS[m].includes(key)) dirty.add(m);
  }

  function flushDirty() {
    const list = [...dirty];
    dirty.clear();
    if (!list.length) return;
    for (const name of list) {
      try { modules[name]?.onSettings?.(); }
      catch (e) { console.warn('[AU] module settings error', name, e); pushErr(e.message, 'onSettings:' + name); }
    }
    if (state.dockEl) {
      state.dockEl.dataset.layout = settings.layout;
      state.dockEl.classList.toggle('au-mini', !!settings.mini);
      applyToolbarVisibility();
      applyDockPosition();
    }
    HUD.refresh();
  }

  bus.on('settings:change', ({ key }) => {
    markDirty(key || '*');
    clearTimeout(flushTimer);
    flushTimer = setTimeout(flushDirty, 140);   // coalesce bursts (slider drags)
  });

  // ═══════════════════════════════════════════════════════════════════════
  // 20 · REACTIVITY — one MutationObserver + one rAF frame loop
  // ═══════════════════════════════════════════════════════════════════════
  let settleTimer = null;
  let lastUrl = location.href;

  /**
   * ═══ OVERLAY JANITOR (v1.4.0) ═══════════════════════════════════════════
   * A full-screen AU overlay that stayed mounted and interactive is the most
   * destructive failure mode there is: it swallows every wheel event (so the
   * page "can't scroll any more") and every click. Users hit this after long
   * sessions where a menu/sheet/palette was closed by a route change instead
   * of by its own handler.
   *
   * The janitor reconciles overlays with their owning state every 1.6s and
   * force-removes anything that is not logically open.
   * ═══════════════════════════════════════════════════════════════════════ */
  const janitorStats = { swept: 0, last: 0, runs: 0 };

  /**
   * Overlay janitor — deliberately CHEAP.
   * Every tick does only two property reads; the expensive full-screen scan
   * (getComputedStyle + rects) runs at most once every 5th tick and only while
   * something is actually open. Idle cost: ~2 string compares.
   */
  function sweepOverlays(deep = false) {
    try {
      const root = document.getElementById('au-root');
      if (!root) return;

      // ── cheap invariants (always) ──────────────────────────────────────
      if (root.style.pointerEvents !== 'none') root.style.pointerEvents = 'none';

      const sheet = document.querySelector('.au-sheet');
      const sheetOpen = !!(sheet && sheet.classList.contains('au-open'));
      const menuOpen = !!state.openMenu;
      const modalOpen = !!state.paletteOpen || !!document.querySelector('.au-modal-bg');
      const anyOpen = sheetOpen || menuOpen || modalOpen;
      janitorStats.runs++;

      // fast path: nothing open → nothing can be orphaned
      if (!anyOpen && !deep) {
        const orphan = document.querySelector('#au-root .au-menu, #au-root .au-modal-bg');
        if (!orphan) return;                       // ← the common case: 2 reads, done
      }

      // ── orphan removal ────────────────────────────────────────────────
      if (!state.paletteOpen) {
        document.querySelectorAll('#au-root .au-modal-bg').forEach((bg) => {
          if (bg.querySelector('.au-palette') && state.paletteOpen) return;
          if (bg.dataset.auKeep === '1') return;
          bg.remove(); janitorStats.swept++;
        });
      }
      document.querySelectorAll('#au-root .au-menu').forEach((m) => {
        if (state.openMenu && state.openMenu.el === m) return;
        if (m.classList.contains('au-open')) return;
        m.remove(); janitorStats.swept++;
      });
      if (sheet && !sheetOpen && !sheet.hidden) { sheet.hidden = true; janitorStats.swept++; }
      const sheetBg = document.querySelector('.au-sheet-bg');
      if (sheetBg && !sheetOpen && !sheetBg.hidden) { sheetBg.hidden = true; janitorStats.swept++; }

      // ── deep scan: only every 5th tick while an overlay is open ───────
      if (!deep || (janitorStats.runs % 5 !== 0)) return;
      document.querySelectorAll('#au-root .au-hit').forEach((el) => {
        const cs = getComputedStyle(el);
        if (cs.pointerEvents === 'none') return;
        const r = el.getBoundingClientRect();
        const covers = r.width * r.height > innerWidth * innerHeight * 0.8;
        const invisible = (cs.opacity !== '' && +cs.opacity === 0) || cs.visibility === 'hidden' || cs.display === 'none';
        const owned = el.classList.contains('au-open') ||
          (state.openMenu && state.openMenu.el === el) ||
          (state.paletteOpen && el.classList.contains('au-palette')) ||
          el.closest('.au-sheet.au-open') || el.closest('.au-modal-bg');
        if (covers && invisible && !owned) { el.style.pointerEvents = 'none'; janitorStats.swept++; }
      });
      janitorStats.last = Date.now();
    } catch (e) { pushErr(e.message, 'janitor'); }
  }

  function startJanitor() {
    // 4s cadence: overlays are also swept on every close + route change, which
    // catches 99% of orphans immediately. The timer is only a safety net.
    setInterval(() => {
      if (!alive() || document.hidden) return;
      if (Date.now() - lastInput() > 8000) return;   // idle page → skip
      sweepOverlays(true);
    }, 4000);
    ['popstate', 'hashchange'].forEach((ev) => window.addEventListener(ev, () => setTimeout(() => sweepOverlays(true), 150)));
    // immediate sweep right after any menu/sheet closes (the real orphan source)
    bus.on('overlay:closed', () => setTimeout(() => sweepOverlays(true), 240));
    setTimeout(() => sweepOverlays(true), 1200);
  }

  function overlayOpen() {
    return !!(state.openMenu ||
      document.querySelector('.au-menu.au-open, .au-sheet.au-open, .au-modal-bg, .au-confirm-bg'));
  }

  function runSettle() {
    if (!alive() || !state.started) return;
    if (overlayOpen()) { state._settleWhileOpen = true; return; }  // never fight the user's menu
    const t0 = performance.now();
    try {
      if (!document.getElementById('au-root')) rebuildUI();
      // NOTE: 'scroll' MUST be here. It used to be woken only by the text
      // ticker (characterData), so messages inserted as new nodes (childList)
      // never re-pinned the view — the "auto-scroll dies after a while" bug.
      for (const name of ['scroll', 'collapse', 'copy', 'perf', 'draft']) {
        try { modules[name]?.onSettle?.(); } catch (e) { console.warn('[AU] settle error', name, e); }
      }
      // incremental: only new code blocks; full reconcile at most every 6s
      try { blockKit.scanNew(); } catch (_) {}
    } finally {
      // two-strike budget → shed decorations; 5 fast passes → recover
      const cost = performance.now() - t0;
      const g = modules.governor?.actions;
      if (!g) return;
      if (cost > 45) {
        state._slow = (state._slow || 0) + 1;
        state._fast = 0;
        if (state._slow >= 2) { g.auto(true, `settle ${cost.toFixed(0)}ms`); state._slow = 0; }
      } else if (cost < 12) {
        state._fast = (state._fast || 0) + 1;
        state._slow = 0;
        if (state._fast >= 5 && g.lite && !settings.lite) { g.auto(false, 'recovered'); state._fast = 0; }
      }
    }
  }

  function scheduleSettle() {
    if (!alive()) return;                            // page torn down / bfcache
    if (document.hidden) return;                     // never work in background tabs
    if (overlayOpen()) { state._settleWhileOpen = true; return; }

    // avalanche protector: >12 settles / 3s → exponential back-off
    const t = Date.now();
    state._settleTimes = (state._settleTimes || []).filter((x) => t - x < 3000);
    state._settleTimes.push(t);
    const storm = state._settleTimes.length;
    const delay = storm > 12 ? Math.min(4000, 220 * Math.pow(2, Math.min(5, storm - 12))) : 220;

    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      (window.requestIdleCallback || setTimeout)(() => runSettle(), { timeout: 900 });
    }, delay);
  }

  /** After any overlay closes, flush the work we intentionally deferred. */
  function resumeAfterOverlay() {
    if (!state._settleWhileOpen) return;
    state._settleWhileOpen = false;
    state._settleTimes = [];
    scheduleSettle();
  }

  // frame loop (scroll / resize) — runs only on real input & only while visible
  let frameQueued = false;
  let lastFrameAt = 0;
  function onFrame() {
    if (frameQueued || document.hidden || !state.started) return;
    const t = performance.now();
    if (t - lastFrameAt < 16) return;               // hard cap ~60fps
    frameQueued = true;
    raf(() => {
      frameQueued = false;
      lastFrameAt = performance.now();
      if (document.hidden) return;
      const lite = document.body.classList.contains('au-lite');
      try { modules.copy?.onFrame?.(); } catch (_) {}     // chips are light; keep them
      if (!lite) try { modules.collapse?.onFrame?.(); } catch (_) {}  // rails need rects
      autoHideTick();
    });
  }

  // hide-on-scroll
  let hideTimer = null, lastVpTop = 0;
  function autoHideTick() {
    if (!settings.autoHide || !state.dockEl || state.openMenu || state.hoverToolbar) return;
    const vp = kit.getScrollViewport();
    const top = vp ? vp.scrollTop : window.scrollY;
    const delta = top - lastVpTop;
    lastVpTop = top;
    if (delta > 8) state.dockEl.classList.add('au-autohide');
    else if (delta < -8) state.dockEl.classList.remove('au-autohide');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => state.dockEl?.classList.remove('au-autohide'), 900);
  }

  function bindGlobalListeners() {
    // scroll: cheap — invalidate cached geometry + schedule ONE rAF (no DOM scans)
    window.addEventListener('scroll', () => {
      kit.invalidateZone();
      onFrame();
    }, { passive: true, capture: true });
    window.addEventListener('resize', () => {
      kit.invalidateZone();
      onFrame(); applyDockPosition(); HUD.refresh();
    }, { passive: true });

    document.addEventListener('pointerdown', () => {}, true);
    document.addEventListener('pointerenter', () => {}, true);

    // hover state (dock de-autohides)
    document.addEventListener('pointerover', (e) => {
      const over = !!e.target.closest?.('.au-dock, .au-menu');
      if (over !== state.hoverToolbar) {
        state.hoverToolbar = over;
        if (over) state.dockEl?.classList.remove('au-autohide');
      }
    }, true);

    // SPA navigation watcher
    setInterval(() => {
      if (!alive()) return;
      if (location.href !== lastUrl) {
        lastUrl = location.href;
        logEvent('nav ' + lastUrl.slice(0, 80));
        scheduleSettle();
      }
    }, 900);

    // error guard — never let a module kill the page
    window.addEventListener('error', (e) => {
      if (String(e?.message || '').includes('AU_')) logEvent('err ' + e.message);
    });
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 21 · BOOT — bullet-proof, zero-dependency on the composer
  // ───────────────────────────────────────────────────────────────────────
  // v1.0.1 lesson learned: the old boot waited for `form textarea` to appear.
  // If Arena's composer changed shape (or is rendered late), the whole suite
  // silently never started. New model:
  //
  //   Phase 1 · SHELL  — the instant <body> exists: inject CSS + build the
  //                      toolbar inside our own #au-root. ALWAYS happens.
  //   Phase 2 · MODULES— only when the tab is visible (hydration safety):
  //                      start observers, rails, chips, etc.
  //   Phase 3 · WATCHDOG — every 2s: if React (or anything) removed our root
  //                      or dock, rebuild it. If modules never started, retry.
  // ═══════════════════════════════════════════════════════════════════════
  const bootState = {
    shellStarted: false,
    modulesStarted: false,
    hotkeysInstalled: false,
    listenersBound: false,
    watchdog: null,
  };

  function ensureBodyThen(fn) {
    if (document.body) return fn();
    const mo = new MutationObserver(() => {
      if (document.body) { mo.disconnect(); fn(); }
    });
    mo.observe(document.documentElement, { childList: true });
    // DOMContentLoaded safety net (some engines fire it before our observer)
    document.addEventListener('DOMContentLoaded', () => {
      try { mo.disconnect(); } catch (_) {}
      if (document.body) fn();
    }, { once: true });
  }

  // ── ultra-early badge: visible proof the script is alive (<50ms) ──
  function ensureEarlyBadge() {
    try {
      if (document.getElementById('au-early')) return;
      const b = document.createElement('div');
      b.id = 'au-early';
      b.textContent = 'AU';
      b.title = 'Arena Ultimate — در حال بارگذاری…';
      // CSSOM inline (CSP-proof) so the badge is ALWAYS visible, stylesheet or not
      const st = (k, v) => { try { b.style[k] = v; } catch (_) {} };
      st('position', 'fixed'); st('left', '12px'); st('bottom', '12px'); st('zIndex', '2147483600');
      st('width', '44px'); st('height', '44px'); st('borderRadius', '50%');
      st('display', 'flex'); st('alignItems', 'center'); st('justifyContent', 'center');
      st('background', '#e9c176'); st('color', '#241a09'); st('fontWeight', '800');
      st('fontSize', '13px'); st('fontFamily', 'system-ui, sans-serif');
      st('boxShadow', '0 8px 26px rgba(0,0,0,.5)'); st('opacity', '0.95'); st('pointerEvents', 'none');
      st('letterSpacing', '.3px');
      (document.body || document.documentElement).appendChild(b);
    } catch (_) {}
  }
  function removeEarlyBadge() { try { document.getElementById('au-early')?.remove(); } catch (_) {} }

  function phase(p) {
    try { document.documentElement.setAttribute('data-au-phase', p); } catch (_) {}
  }

  function buildShell() {
    ensureRoot();
    renderDock();
    bindDockDrag();
    applyToolbarVisibility();
    HUD.refresh();
    applyDockPosition();
    try { emergencyRefresh(); } catch (_) {}   // CSP lane can style the new shell immediately
    removeEarlyBadge();
    phase('shell');
  }

  function rebuildUI() {
    setTimeout(() => { try { emergencyRefresh(); } catch (_) {} }, 0);
    ensureRoot();
    renderDock();
    bindDockDrag();
    applyToolbarVisibility();
    HUD.refresh();
    applyDockPosition();
  }

  /** True when a node belongs to our own UI (prevents observer self-loops). */
  function isOurs(node) {
    const elNode = node.nodeType === 1 ? node : node.parentElement;
    if (!elNode) return false;
    return !!(elNode.closest && elNode.closest('#au-root, .au-toasts, .au-menu, .au-sheet, .au-quote, .au-draft, .au-search, .au-guide'));
  }

  function startObservers() {
    // ONE observer for the whole suite. Key anti-freeze rules:
    //  · our own mutations are ignored  → no feedback loop
    //  · text-only stream updates collapse into one throttled settle (not per token)
    if (state._mo) return;
    state._mo = new MutationObserver((muts) => {
      let relevant = false;
      for (const m of muts) {
        if (m.type === 'childList') {
          for (const n of m.addedNodes) {
            if (n.nodeType === 1 && !isOurs(n)) { relevant = true; break; }
          }
          if (!relevant) {
            for (const n of m.removedNodes) {
              if (n.nodeType === 1 && !isOurs(n)) { relevant = true; break; }
            }
          }
        } else if (m.type === 'characterData') {
          // streaming text — handled by the throttled ticker, not per-token
          state._textDirty = true;
        }
        if (relevant) break;
      }
      if (relevant) scheduleSettle();
    });
    state._mo.observe(document.body, { childList: true, subtree: true, characterData: true });

    // streaming ticker: cheap, 1×/sec, only while visible & enabled
    setInterval(() => {
      if (!alive() || document.hidden) return;
      if (!state._textDirty) return;
      state._textDirty = false;
      modules.scroll?.onSettle?.();          // keep "stick to bottom" accurate
      if (!document.body.classList.contains('au-lite')) modules.copy?.onFrame?.();
    }, 1000);

    // initial settle passes (hydration ladder — cheap, idempotent)
    scheduleSettle();
    setTimeout(scheduleSettle, 1200);
    setTimeout(scheduleSettle, 3200);
  }

  function startModules() {
    for (const name of Object.keys(modules)) {
      try { modules[name].init?.(); logEvent('init ' + name); }
      catch (e) { console.warn('[AU] init error', name, e); logEvent('init-error ' + name); }
    }
    // HUD segments (Map registry → idempotent)
    HUD.register('scroll', () => ({
      html: `${icon(scrollMod.actions.stick ? 'scroll' : 'pause', 13)}<span>${scrollMod.actions.stick ? 'اسکرول' : 'مکث'}</span>`,
      on: scrollMod.actions.stick,
      title: 'اسکرول خودکار — کلیک = تغییر',
      onClick: () => scrollMod.actions.toggle(),
    }));
    HUD.register('perf', () => {
      if (!moduleEnabled('perf')) return null;
      return {
        html: `${icon('bolt', 13)}<span class="au-mono">${perfMod.status()}</span>`,
        on: true,
        title: 'پیام‌های نمایان / کل — کلیک = پاک‌سازی',
        onClick: () => perfMod.actions.clean(),
      };
    });
    HUD.register('cmd', () => ({ html: `<span class="au-mono">${MOD}+K</span>`, title: 'پالت فرمان', onClick: () => palette.open() }));
    HUD.refresh();
  }

  function startModulesPhase() {
    if (bootState.modulesStarted) return;
    if (!isVisibleTab()) { state.pendingStart = true; return; }
    bootState.modulesStarted = true;
    state.started = true;
    startModules();
    startObservers();
    startJanitor();
    logEvent('modules started');
    console.info('%c[AU] modules ready', 'color:#34d399');
  }

  function startWatchdog() {
    if (bootState.watchdog) return;
    bootState.watchdog = setInterval(() => {
      try {
        if (!alive()) return;
        const root = document.getElementById('au-root');
        // 0) root exists but was re-parented / body swapped → re-home it
        try { rehomeRoot(); } catch (_) {}
        // 1) our root got wiped (React full re-render / SPA shell swap)
        if (!root) {
          console.warn('[AU] root missing — rebuilding');
          bootState.shellStarted = false;
          bootSuite();
          return;
        }
        // 2) dock missing but should be visible
        if (!state.toolbarHidden && !root.querySelector('.au-dock')) {
          renderDock(); bindDockDrag(); applyToolbarVisibility();
        }
        // 2b) dock exists but lost its drag handlers (React adopted nodes)
        const dock = root.querySelector('.au-dock');
        if (dock && !dock.dataset.auDragBound) bindDockDrag();
        // 3) hidden toolbar but launcher lost
        if (state.toolbarHidden && settings.launcher && !root.querySelector('.au-launcher')) {
          applyToolbarVisibility();
        }
        // 4) modules never started (tab was hidden at boot)
        if (!bootState.modulesStarted && isVisibleTab()) startModulesPhase();
      } catch (e) { console.warn('[AU] watchdog', e); }
    }, 2000);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 21.5 · HEALTH CHECK + RESCUE PANEL
  // ═══════════════════════════════════════════════════════════════════════
  function dockVisible() {
    const d = document.querySelector('.au-dock');
    if (!d || !d.isConnected) return false;
    try {
      const cs = getComputedStyle(d);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      if (parseFloat(cs.opacity) < 0.03) return false;
      const r = d.getBoundingClientRect();
      // zero-size rect = "layout not measurable" (headless / pre-paint), NOT hidden
      if (!r.width || !r.height) return true;
      return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
    } catch (_) { return true; }
  }

  function health() {
    return {
      version: VERSION,
      url: location.href.slice(0, 120),
      phase: document.documentElement.getAttribute('data-au-phase') || '—',
      styles: { lane: styleState.lane, ok: styleState.ok },
      root: !!document.getElementById('au-root'),
      dock: !!document.querySelector('.au-dock'),
      dockVisible: dockVisible(),
      launcher: !!document.querySelector('.au-launcher'),
      modules: bootState.modulesStarted,
      widgets: document.querySelectorAll('.au-dock .au-btn').length,
      codeBlocks: document.querySelectorAll('[data-code-block="true"]').length,
      composer: !!document.querySelector('form textarea, form [contenteditable="true"]'),
      errors: errBuf.slice(-6),
    };
  }

  function row(ok, label, hint) {
    return `<div class="au-keyrow" style="direction:rtl">
      <span>${ok ? '✅' : '❌'} ${label}</span>
      <b style="font-size:10px;color:${ok ? 'var(--au-green)' : 'var(--au-red)'};font-family:var(--au-mono)">${hint || (ok ? 'OK' : 'FAIL')}</b>
    </div>`;
  }

  function openRescue(reason) {
    try {
      const h = health();
      const errs = h.errors.map((e) => `${e.t} ${e.what}`).join('\n') || '—';
      const report = `Arena Ultimate v${VERSION} — health report\n${JSON.stringify({ ...h, errors: undefined }, null, 2)}\n\nErrors:\n${errs}`;
      const { el: m } = modal(`
        <h3><span class="au-ic">${icon('bolt', 18)}</span>مرکز نجات و سلامت — v${VERSION}</h3>
        <p class="au-muted">
          اگر این پنجره را می‌بینی، یعنی اسکریپت <b>اجرا شده</b>. این چک‌لیست دقیقاً می‌گوید کجا گیر کرده.
          ${reason ? `<br><b style="color:var(--au-amber)">دلیل باز شدن: ${reason}</b>` : ''}
        </p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:11px">
          ${row(!!h.styles.ok, 'استایل‌ها', h.styles.lane)}
          ${row(h.root, 'ریشه UI', h.root ? 'ok' : 'missing')}
          ${row(h.dock, 'نوار ابزار', h.dock ? `${h.widgets} دکمه` : 'missing')}
          ${row(h.dockVisible, 'قابل دیدن بودن', h.dockVisible ? 'visible' : 'hidden/offscreen')}
          ${row(h.modules, 'ماژول‌ها', h.modules ? 'running' : 'not started')}
          ${row(h.composer, 'کادر چت', h.composer ? 'found' : 'not found (بعضی صفحات ندارند)')}
        </div>
        <h4 style="margin:14px 0 6px;font-size:12px">خطاهای اخیر</h4>
        <div style="font-family:var(--au-mono);font-size:10px;direction:ltr;color:var(--au-text-dim);max-height:110px;overflow:auto;line-height:1.7;white-space:pre-wrap">${errs}</div>
        <div class="au-inline-actions" style="padding:14px 0 0">
          <button class="au-act" data-act="fix">${icon('reset', 13)} تعمیر فوری</button>
          <button class="au-act" data-act="rebuild">${icon('layers', 13)} بازسازی کامل</button>
          <button class="au-act" data-act="safe">${icon('eyeOff', 13)} حالت ایمن</button>
          <button class="au-act" data-act="copy">${icon('copy', 13)} کپی گزارش</button>
          <button class="au-act" data-act="reset" data-danger="1">${icon('trash', 13)} ریست تنظیمات</button>
        </div>
        <p class="au-muted" style="margin-top:10px;font-size:10px">
          میان‌بر این پنل: <span class="au-kbd">Alt</span>+<span class="au-kbd">Shift</span>+<span class="au-kbd">D</span>
          · از کنسول: <span class="au-mono">ArenaUltimate.health()</span>
        </p>`, {});
      m.querySelector('[data-act="fix"]').addEventListener('click', () => { quickFix(); m.parentElement.remove(); });
      m.querySelector('[data-act="rebuild"]').addEventListener('click', () => { hardRebuild(); m.parentElement.remove(); });
      m.querySelector('[data-act="safe"]').addEventListener('click', () => { safeMode(); m.parentElement.remove(); });
      m.querySelector('[data-act="reset"]').addEventListener('click', () => { store.del(STORE_KEY); location.reload(); });
      m.querySelector('[data-act="copy"]').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(report); toast('گزارش کپی شد', 'success'); }
        catch (_) { console.log(report); toast('در کنسول چاپ شد', 'info'); }
      });
    } catch (e) {
      console.error('[AU] rescue panel failed', e);
      alert('Arena Ultimate v' + VERSION + '\nhealth=' + JSON.stringify(health()));
    }
  }

  /** Non-destructive repair: reset position/visibility, re-inject styles, rebuild. */
  function quickFix() {
    saveSettings({ pos: null, edge: 'bottom', align: 'end', layout: 'dock', mini: false, toolbarHidden: false, opacity: 0.96, launcher: true });
    injectCSS(true);
    hardRebuild();
    setTimeout(() => {
      if (!dockVisible()) openRescue('پس از تعمیر سریع هنوز دیده نمی‌شود');
      else toast('نوار بازیابی شد', 'success');
    }, 500);
  }

  /** Nuclear repair: rebuild every node from scratch (with loop protection). */
  function hardRebuild() {
    const t = Date.now();
    state._rebuilds = (state._rebuilds || []).filter((x) => t - x < 15000);
    if (state._rebuilds.length >= 3) {
      pushErr('rebuild-loop stopped', 'hardRebuild');
      openRescue('بازسازی مکرر متوقف شد تا حلقه ایجاد نشود');
      return false;
    }
    state._rebuilds.push(t);
    try {
      document.getElementById('au-root')?.remove();
      ROOT = null;
      bootState.shellStarted = false;
      bootState.hotkeysInstalled = bootState.hotkeysInstalled; // hotkeys stay bound once
      injectCSS(true);
      bootSuite();
      bindDockDrag();
      phase('ready');
      toast('UI بازسازی شد', 'success', 1800);
      return true;
    } catch (e) { pushErr(e.stack || e.message, 'hardRebuild'); openRescue('خرابی در بازسازی'); return false; }
  }

  /** Safe mode: only the toolbar + settings, all optional modules off. */
  function safeMode() {
    const optional = ['perf', 'font', 'scroll', 'copy', 'quote', 'draft', 'search', 'tools', 'governor', 'outline'];
    saveSettings({ hiddenModules: [...new Set([...(settings.hiddenModules || []), ...optional])], lite: true, toolbarHidden: false, pos: null, mini: false, opacity: 1 });
    optional.forEach((k) => { try { settings[k] = false; } catch (_) {} });
    hardRebuild();
    toast('حالت ایمن فعال شد — فقط نوار و تنظیمات', 'warn', 3000);
  }

  /** Post-boot verification: guarantees a visible toolbar or explains why not. */
  function verifyBoot() {
    try {
      if (!bootState.shellStarted) { bootSuite(); }
      if (settings.toolbarHidden) { /* user hid it on purpose — launcher must exist */ }
      let tries = 0;
      const check = () => {
        tries++;
        const okNow = settings.toolbarHidden
          ? !!document.querySelector('.au-launcher')
          : dockVisible();
        if (okNow) { phase('ready'); return; }
        if (tries === 1) {                       // silent self-heal: position/visibility only
          console.warn('[AU] self-heal: resetting position state');
          saveSettings({ pos: null, edge: 'bottom', align: 'end', mini: false, toolbarHidden: false, opacity: 0.96 });
          applyDockPosition();
          setTimeout(check, 500);
        } else if (tries === 2) {
          console.warn('[AU] self-heal round 2 → rebuild');
          if (hardRebuild() !== false) setTimeout(check, 700);
        } else {
          openRescue('نوار پس از سه تلاش خودکار دیده نشد');
        }
      };
      setTimeout(check, 600);
    } catch (e) { pushErr(e.stack || e.message, 'verifyBoot'); }
  }

  // register the overlay→settle bridge once
  _resumeCb = resumeAfterOverlay;

  function bootSuite() {
    if (bootState.shellStarted) return;
    bootState.shellStarted = true;
    phase('booting');

    try {
      const ok = injectCSS(true);
      phase(ok ? 'styled' : 'style-failed');
      if (!ok) pushErr('style pipeline failed (CSP?)', 'injectCSS');
    } catch (e) { console.warn('[AU] css inject failed', e); pushErr(e.message, 'injectCSS'); }

    try { buildShell(); }
    catch (e) {
      // last-resort: raw fallback pill so the user always sees *something*
      console.error('[AU] shell build failed', e);
      try {
        const f = elx('div', 'au-launcher au-hit');
        f.innerHTML = '<b style="font:700 13px system-ui">AU</b>';
        f.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483647;width:42px;height:42px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#e9c176;color:#241a09;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.5)';
        f.title = 'Arena Ultimate — بازسازی نوار';
        f.onclick = () => { bootState.shellStarted = false; f.remove(); bootSuite(); };
        document.body.appendChild(f);
      } catch (_) {}
    }

    try {
      if (!bootState.hotkeysInstalled) { installHotkeys(); bootState.hotkeysInstalled = true; }
    } catch (e) { console.warn('[AU] hotkeys failed', e); }

    try {
      if (!bootState.listenersBound) { bindGlobalListeners(); bootState.listenersBound = true; }
    } catch (e) { console.warn('[AU] listeners failed', e); }

    document.documentElement.setAttribute('data-au', VERSION);
    console.info(`%c[AU] shell ready · v${VERSION} · dock=${!!document.querySelector('.au-dock')}`, 'color:#e9c176;font-weight:bold');

    // attention pulse + one-time welcome toast so the user instantly spots the toolbar
    try {
      const d = document.querySelector('.au-dock');
      if (d) { d.classList.add('au-hop'); setTimeout(() => d.classList.remove('au-hop'), 600); }
      if (d && !bootState.seenWelcome) {
        bootState.seenWelcome = true;
        setTimeout(() => toast('Arena Ultimate فعال شد — نوار پایین صفحه ⤓', 'success', 3200), 600);
      }
    } catch (_) {}

    startModulesPhase();
    startWatchdog();
    verifyBoot();
  }

  // tab visibility: modules may only touch React-managed DOM while visible
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (state.pendingStart && !bootState.modulesStarted) {
      state.pendingStart = false;
      startModulesPhase();
    }
    if (!bootState.shellStarted) bootSuite();
  });

  // manual rescue — type ArenaUltimate.boot() in the console
  function manualBoot() {
    bootState.shellStarted = false;
    bootSuite();
    return 'booted';
  }

  // ── entry ────────────────────────────────────────────────────────────
  // document-start: html exists but body is usually still null. We can
  // already inject styles and show the early badge, so the user gets visual
  // feedback within milliseconds of the page starting to load.
  try {
    injectCSS(false);
    ensureEarlyBadge();
    phase('early');
  } catch (_) {}

  const bootEntry = () => {
    bootSuite();
    // ultra-early safety: if the SPA nukes <body> content on route change
    setTimeout(() => {
      if (document.body && !document.getElementById('au-root')) { bootState.shellStarted = false; bootSuite(); }
    }, 3000);
    // late re-verify (slow networks / late hydration)
    setTimeout(verifyBoot, 4000);
  };

  if (IN_FRAME) {
    // never boot the suite inside ad/utility iframes — but DO boot if this
    // frame actually hosts the arena app (composer shows up).
    let guard = 0;
    const t = setInterval(() => {
      guard++;
      if (!IN_FRAME || document.querySelector('form textarea, form [contenteditable="true"]')) {
        clearInterval(t);
        ensureBodyThen(bootEntry);
      } else if (guard > 20) {
        clearInterval(t);
      }
    }, 500);
  } else {
    ensureBodyThen(bootEntry);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 22 · PUBLIC API — for power users & debugging
  // ═══════════════════════════════════════════════════════════════════════
  const api = {
    version: VERSION,
    loaded: false,
    get settings() { return { ...settings }; },
    set: (k, v) => { if (k in DEFAULTS) { setSetting(k, v); return true; } return false; },
    toggleModule: (id) => { setSetting(id, !settings[id]); modules[id]?.onSettings?.(); return settings[id]; },
    openSettings: (tab) => Sheet.open(tab),
    i18n: { get lang() { return 'fa'; }, get isEn() { return false; }, t: (s) => s },
    // v1.4.0 labs surface (handy from the console)
    exportConvo: (fmt) => { if (fmt) setSetting('exportFormat', fmt); return exportMod.actions.download(); },
    composerDebug: () => kit.composerDebug(),
    composerTest: async () => {
      const ed = kit.getComposer();
      if (!ed) return { ok: false, reason: 'no composer found' };
      const res = await kit.writeComposer(ed, (ed.value ?? ed.textContent ?? '') .toString());
      return { ok: res.ok, strategy: res.strategy, tag: ed.tagName, editable: ed.getAttribute('contenteditable') };
    },
    palette: () => palette.open(),
    toast,
    diag: openDiag,
    shortcuts: openShortcuts,
    modules,
    actions: {
      collapseAll: () => collapseMod.actions.collapseAll(),
      expandAll: () => collapseMod.actions.expandAll(),
      copyLastAI: () => {
        const list = $$('.bg-surface-primary').filter((n) => kit.isAIMessage(n));
        const last = list[list.length - 1];
        if (!last) return toast('پاسخی پیدا نشد', 'warn');
        kit.copyText(messageMarkdown(last, false)).then((ok) => toast(ok ? 'کپی شد' : 'کپی نشد', ok ? 'success' : 'error'));
      },
      scrollToggle: () => scrollMod.actions.toggle(),
      scrollBottom: () => scrollMod.actions.bottom(),
      insertPrompt: () => promptMod.actions.insert(),
      perfEnable: (v) => perfMod.actions.enable(v !== false),
    },
    boot: manualBoot,
    health,
    rescue: () => openRescue('دستی'),
    safeMode,
    quickFix,
    rebuild: hardRebuild,
    hideToolbar() { state.toolbarHidden = true; saveSettings({ toolbarHidden: true }); applyToolbarVisibility(); },
    showToolbar() { state.toolbarHidden = false; saveSettings({ toolbarHidden: false }); applyToolbarVisibility(); },
    _debug: Object.assign(() => ({ settings, modules, state, blocks: blockKit.map.size }), {
      sheetOpen: (t) => Sheet.open(t),
      sheetClose: () => Sheet.close(),
    }),
  };
  // IMPORTANT: assign the object itself. Object.assign would flatten live
  // getters (api.settings / api.modules) into stale snapshots — that bug made
  // safe-mode / settings look like they never applied.
  try { api.loaded = true; W.ArenaUltimate = api; } catch (_) {}

  console.log(`%c[AU] Arena Ultimate v${VERSION} loaded`, 'color:#e9c176;font-weight:bold');

  } catch (__fatal) {
    // ═════════════════════════════════════════════════════════════════════
    // LAST LINE OF DEFENCE — nothing may fail silently.
    // ═════════════════════════════════════════════════════════════════════
    try { window.__AU_FATAL__ = __fatal; } catch (_) {}
    try { console.error('%c[AU] FATAL — Arena Ultimate crashed on load', 'color:#f87171;font-weight:bold', __fatal); } catch (_) {}

    try {
      // red badge instead of an invisible failure
      let b = document.getElementById('au-early');
      if (!b) {
        b = document.createElement('div');
        b.id = 'au-early';
        b.textContent = 'AU!';
        (document.body || document.documentElement).appendChild(b);
      } else {
        b.textContent = 'AU!';
      }
      b.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483600;width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#f87171;color:#1a0505;font:800 12px system-ui,sans-serif;box-shadow:0 8px 26px rgba(0,0,0,.5);cursor:pointer';
      const msg = (__fatal && (__fatal.stack || __fatal.message)) || String(__fatal);
      b.title = 'Arena Ultimate crashed:\n' + msg + '\n\n(click = copy the report)';
      b.addEventListener('click', () => {
        const txt = 'Arena Ultimate FATAL (v1.2.1)\n' + msg;
        try { navigator.clipboard.writeText(txt); } catch (_) {}
        console.log(txt);
      });
    } catch (_) {}

    // minimal API so console rescue still works
    try {
      const w = (typeof unsafeWindow !== 'undefined') ? unsafeWindow : window;
      w.ArenaUltimate = w.ArenaUltimate || {};
      w.ArenaUltimate.version = '1.2.1';
      w.ArenaUltimate.loaded = false;
      w.ArenaUltimate.fatal = { message: String((__fatal && __fatal.message) || __fatal), stack: String((__fatal && __fatal.stack) || '') };
      w.ArenaUltimate.health = () => ({ booted: false, fatal: w.ArenaUltimate.fatal });
      w.ArenaUltimate.rescue = () => { try { alert('Arena Ultimate FATAL:\n' + w.ArenaUltimate.fatal.stack); } catch (_) {} };
      w.ArenaUltimate.boot = () => { try { location.reload(); } catch (_) {} };
    } catch (_) {}
  }
})();
