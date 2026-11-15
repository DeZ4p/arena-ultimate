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
