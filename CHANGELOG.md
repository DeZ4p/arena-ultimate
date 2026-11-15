# Changelog

All notable changes. The format loosely follows [Keep a Changelog](https://keepachangelog.com/);
versions follow [SemVer](https://semver.org/).

## [1.4.2] — 2026-11-15

### Fixed
- **Composer writing (the "prompt never lands" bug).** The editor was chosen as *the first editable inside a form*, which on modern pages is a hidden helper `<textarea>` — text was written into an invisible box. The composer is now **scored** (visible, inside the form that owns the send button, large, low on screen, phrasal placeholder, focused) and the write path is verified by reading the editor back after every rung: `insertText` → retry after a focus tick → synthetic paste → input events → DOM write.
- An empty prompt no longer dead-ends into the settings tab: a sensible default text is inserted and saved.
- **Auto-scroll could not be paused.** `nearBottom()` treated the document element as a scroller; on arena.ai it is not one, so "distance to bottom" was always `0` → the watchdog re-armed auto-scroll every 900 ms. Targets must now pass `isScrollable()` (`overflow-y: auto|scroll|overlay` + >40 px overflow).
- **The page itself jumped down.** `window.scrollTo(0, scrollHeight)` replaced with `element.scrollTop` on real scrollers only.
- A pause is now **sticky** (`userPaused`): no timer, settle pass or heuristic may resume it. Only `End`, the resume action, or manually reaching the bottom clears it.

### Added
- `ArenaUltimate.composerDebug()` and a one-click **"تست کادر نوشتن"** entry in the prompt menu that scores the candidates, performs a verified test write and copies a JSON report.

## [1.4.1] — 2026-11-14

### Added
- **Settings panel placement**: right / left / bottom / free-floating, with drag-by-header and drag-to-resize; the position is remembered and sanitised (the panel can never end up off-screen).
- Interaction-aware idle tracking (`lastInput`) so timers stay quiet on an untouched page.

### Changed
- Persian UI locked (per request). The translation engine and its 24 KB dictionary were removed from the bundle: one less `MutationObserver`, zero translation work.
- HUD renders incrementally from a pooled node set (also removed a bug where a separator element leaked into the DOM on every refresh).
- Janitor: fast path with two property reads, heavy scan at most every 5th tick, plus event-driven sweeps on overlay close and route change.
- Scroll guardian: no layout reads while the page is quiet; badge timer 800 → 1200 ms; emergency style lane 1.2 → 3 s (event-driven).
- Every timer is guarded by `alive()` — a torn-down document no longer throws once per tick.

### Testing
- New `test/budget.js` (33 assertions): idle cost, streaming cost, hidden-tab cost, startup cost, DOM growth, side effects.

## [1.4.0] — 2026-11-14

### Added
Ten new capabilities: conversation **export** (MD/JSON/HTML/text), **prompt library**, **bookmarks** (`Alt+B`), **stats** with token estimation, word-level **answer diff**, **FPS meter**, **voice typing** (`Alt+V`), **prompt variables** (`{{date}}`, `{{selection}}`, …), **highlights & notes** via the CSS Custom Highlight API (`Alt+N`), and **reading mode** (`Alt+R`).

### Fixed
- Prompt insertion into rich editors (five-strategy composer engine with verification).
- Auto-scroll did not follow messages inserted as new nodes (`scroll` was missing from the settle pipeline).
- A `requestAnimationFrame` that never fired could leave the scroll loop permanently locked.
- Stale scroll targets after an SPA viewport swap.

## [1.3.1] — 2026-11-14

### Fixed
- **Settings panel froze the page after closing.** The panel stayed mounted off-screen with `backdrop-filter: blur(24px)`; a live backdrop layer forces the browser to re-blur the whole page on every paint. Closed panels are now hidden from the render tree, the surface is opaque, `contain: layout paint style` is set, and the three full-viewport dim overlays lost their blur.

## [1.3.0] — 2026-11-14

### Fixed
- **Every settings change or menu open stalled the page.** `fontMod.onSettle()` rewrote `@font-face` on every pass (re-laying out every Shiki node) and a fan-out re-ran all eleven modules for any key. Now: static font style injected once, `@font-face` rebuilt only when the Persian scale actually changes, and a `MODULE_DEPS` router with 140 ms coalescing.
- False "scroll paused" bubbles from the suite's own programmatic scrolling.

### Added
- Incremental code-block scanning, settle suspension while an overlay is open, mutation-storm back-off, HUD signature guard.

## [1.2.1] — 2026-11-14

### Fixed
- **The script could die before it existed.** A top-level `HUD.register('zen')` ran during evaluation, before `<body>` existed, and `document.body.appendChild` threw — killing the whole IIFE, so `ArenaUltimate` was never defined. `ensureRoot()` is now body-safe (mounts on `<html>`, re-homes later), `HUD` never throws, and the entire suite sits inside a fatal guard that shows a red `AU!` badge with the error instead of failing silently.
- `Object.assign` flattened live getters on the public API (settings looked frozen).

### Testing
- New `test/docstart.js` — evaluates the script with `document.body === null`.

## [1.2.0] — 2026-11-14

### Added
- Early "AU" badge, four style lanes with live probe verification, rescue & health centre (`openRescue`, `quickFix`, `hardRebuild`, `safeMode`), boot-phase marker, self-healing watchdog.

## [1.1.0] — 2026-11-13

### Fixed
- Freezes caused by full-DOM scans, observer self-loops and rAF thrash.

### Added
- Command palette, layouts, hotkey engine, diagnostics.

## [1.0.0] — 2026-11-13

### Added
- First release: one toolbar merging six separate scripts (collapsible code, DOM optimizer, floating copy, auto-scroll, Persian typography, summary prompt).
