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
