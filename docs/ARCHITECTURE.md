# Architecture

A one-page map for anyone reading the source. The script is deliberately **not** bundled: seven files are concatenated in order into one `release/Arena-Ultimate.user.js` that stays readable.

```
                    ┌──────────────────────────────────────────────┐
 src/01-header.js   │ metadata · storage · defaults · sanitizer    │  no DOM
 src/02-css.js      │ one stylesheet + four injection lanes        │  no logic
 src/03-core.js     │ UI kernel: root · toasts · menus · sheet     │  DOM only
                    │ palette · dock · HUD · hotkeys               │
 src/04-modules.js  │ collapse · copy · scroll · perf · font       │  features
                    │ prompt · outline  (+ composer engine, kit)   │
 src/05-pro.js      │ zen · search · draft · quote · governor      │  extras
 src/05b-labs.js    │ export · library · bookmarks · stats · diff  │  v1.4
                    │ meter · voice · vars · notes · reading       │
 src/06-boot.js     │ phases · watchdog · health · rescue · janitor│  lifecycle
                    └──────────────────────────────────────────────┘
```

## Boot phases

`data-au-phase` on `<html>` tells you exactly how far boot got:

```
early  → the script was evaluated (badge AU visible)
booting→ body exists, shell is being built
styled → a CSS lane succeeded (probe verified)
shell  → dock + HUD are mounted
ready  → modules initialised, observers running
```

Because the script runs at `document-start`, `document.body` may be `null`. `ensureRoot()` therefore mounts on `<html>` and `rehomeRoot()` moves it into `<body>` as soon as one exists (and again after every SPA body swap).

## The four style lanes

A style that silently fails makes the whole toolbar invisible, so `injectCSS()` walks a ladder and **verifies each rung with a probe element**:

| lane | mechanism | survives |
|---|---|---|
| `gm` | `GM_addStyle` | normal pages |
| `style` | injected `<style>` tag | pages that block GM APIs |
| `adopted` | `document.adoptedStyleSheets` | pages that strip `<style>` |
| `inline` | CSSOM property writes on each node | strict `style-src` CSP |

`startEmergencyStyles()` keeps the inline lane warm (lazy re-decoration, event-driven) so a CSP change can never hide the UI.

## Module contract

```js
defineModule('name', {
  init()            // once, after <body> exists — NEVER at module top level
  onSettle()        // called after DOM activity (debounced, idle-scheduled)
  onSettings()      // called only when a key this module depends on changed
  actions: { ... }  // callable from menus, palette and the console API
  status() / dot()  // tiny strings for the HUD and badge dots
})
```

`MODULE_DEPS` in `06-boot.js` maps settings keys → modules, so flipping one switch never re-runs the other ten modules (that fan-out was the v1.3.0 freeze).

## Settings pipeline

```
setSetting(key, value)
   → sanitizeSettings()      (a visible toolbar is guaranteed)
   → persist (GM_setValue)
   → bus.emit('settings:change', {key})
   → markDirty(key)          (MODULE_DEPS lookup)
   → debounce 140 ms
   → flushDirty()            (only affected modules + dock/HUD)
```

## Scroll correctness (v1.4.2)

Three rules that took four releases to get right:

1. **Only real scrollers count.** `isScrollable()` requires `overflow-y: auto|scroll|overlay` *and* more than 40 px of overflow. The document element usually cannot scroll on arena.ai — treating it as a scroller made "distance to bottom" always `0`, which is why a pause silently un-paused itself.
2. **A pause is sticky.** `st.userPaused` blocks every automatic path (settle, watchdog, mutation tick). Only an explicit user action clears it.
3. **Never move the page.** Scroll writes go to `element.scrollTop`, never `window.scrollTo`.

## Composer correctness (v1.4.2)

```
composerCandidates()  → scored: visible +120 · send-form +90 · width · low on screen
                                · placeholder words +55 · focused +45 · editable +28
                                · input[type=text] −15 · tiny −40
getComposer()         → best candidate (never null on a real page)
writeComposer()       → insertText → insertText-retry → paste → input events → DOM
                        every rung VERIFIED by reading the editor back
```

Rich editors (TipTap / ProseMirror / Lexical) own their document model: a plain DOM write is reverted on their next transaction. That is why the ladder starts with the only path the browser treats as real typing, and why every step is verified instead of assumed.

## Self-healing layers

| layer | cadence | repairs |
|---|---|---|
| watchdog | 1.5 s | missing root, wiped shell, SPA body swap, wedge |
| janitor | 4 s + on overlay close | orphan menus, backdrops, invisible click-eaters |
| scroll guardian | 0.9 s | wedged rAF lock, stale target cache |
| fatal guard | — | anything: red `AU!` badge + `window.__AU_FATAL__` |

## Testing philosophy

Every suite boots **the shipped artefact** in jsdom and asserts observable behaviour. `test/budget.js` instruments `getComputedStyle`, `getBoundingClientRect`, `querySelectorAll` and `requestAnimationFrame` *before* the script runs, so "does this hurt the page?" is a test result, not an opinion.
