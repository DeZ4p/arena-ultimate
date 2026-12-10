<div align="center">

<img src="docs/banner.svg" alt="Arena Ultimate — one draggable toolbar for arena.ai" width="100%">

**A single Tampermonkey userscript that turns [arena.ai](https://arena.ai) into a professional workspace.**

[![Version](https://img.shields.io/badge/version-1.4.2-e9c176?style=flat-square)](CHANGELOG.md)
[![License](https://img.shields.io/badge/license-MIT-3fb950?style=flat-square)](LICENSE)
[![Tests](https://img.shields.io/badge/tests-224%20passing-3fb950?style=flat-square)](#-quality-gate)
[![Dependencies](https://img.shields.io/badge/runtime%20deps-0-blue?style=flat-square)](#-privacy--performance)
[![Language](https://img.shields.io/badge/UI-فارسی%20%7C%20Persian-e9c176?style=flat-square)](#-language)

[**فارسی**](README.fa.md) · [Install](#-install) · [Features](#-features) · [Shortcuts](#-keyboard-shortcuts) · [Architecture](docs/ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md)

</div>

---

## ✨ Why

arena.ai gives you a great chat box and nothing else: no code folding, no copy button on each message, no "stay at the bottom" while it streams, no Persian typography, no export. Arena Ultimate fixes that with **one small toolbar** you can drag anywhere — and it never gets in the way, never freezes the page, and heals itself if a site update breaks a selector.

<details>
<summary><b>TL;DR — what you get</b></summary>

- 🧩 **20 tools** in one draggable, recolourable, relocatable row
- 🛡 **Self-healing**: a watchdog rebuilds the UI, a CSP-proof style lane keeps it visible, a fatal guard shows a red `AU!` badge instead of dying silently
- 🇮🇷 **Persian-first**: Segoe UI typography with independent sizing, full RTL UI
- ⚡ **Proven cheap**: measured at **5 `getComputedStyle` calls and 1 rect read per 4 s of idle time** (see [`test/budget.js`](test/budget.js))
- 📦 **Zero runtime dependencies**, ~376 KB of readable, commented source
</details>

---

## 📥 Install

**1. Install a userscript manager**

| Browser | Manager |
|---|---|
| Chrome / Edge / Brave / Opera | [Tampermonkey](https://www.tampermonkey.net/) |
| Firefox | [Tampermonkey](https://addons.mozilla.org/firefox/addon/tampermonkey/) or [Violentmonkey](https://violentmonkey.github.io/) |
| Safari | [Tampermonkey for Safari](https://apps.apple.com/app/tampermonkey/id1482490089) |

**2. Install the script** — pick one:

- **From this repo (auto-updating):** open
  `https://raw.githubusercontent.com/DeZ4p/arena-ultimate/main/release/Arena-Ultimate.user.js`
  → Tampermonkey asks to install → **Install**.
- **From a release:** go to [Releases](https://github.com/DeZ4p/arena-ultimate/releases) → download `Arena-Ultimate.user.js` → drag it into the browser.

**3. Open [arena.ai](https://arena.ai) and refresh.** A gold **AU** badge appears in the bottom-left corner, then the toolbar docks at the bottom centre.

> If nothing shows up, open DevTools (F12) → Console → type `ArenaUltimate.health()` and send the output to the issue tracker. The suite is built to *tell you* what is wrong instead of failing silently.

---

## 🧰 Features

### Core (always on)

| | Tool | What it does |
|---|---|---|
| 🗂 | **Code folding** | Collapse/expand every code block, auto-collapse new ones, per-block rail |
| 📋 | **Smart copy** | One-click copy for code, user messages and AI answers; drag a chip to drop Markdown |
| ⬇️ | **Auto-scroll** | Sticks to the bottom while the answer streams; pauses the instant *you* scroll up and **stays paused** until you say otherwise |
| ⚡ | **DOM optimizer** | Hides old messages, flattens Shiki spans, strips heavy transitions/blurs |
| 🔤 | **Persian typography** | Segoe UI for Persian (independent size), site font kept for Latin, page zoom |
| ✨ | **Summary prompt** | Insert a reusable prompt into the composer (with `{{variables}}`) |
| 🧭 | **Outline** | Jump through messages and code blocks |
| ⌘ | **Command palette** | `Ctrl/⌘ + K` to run *any* command by name |

### Laboratory (v1.4)

| | Tool | What it does |
|---|---|---|
| 📤 | **Export** | Whole conversation → Markdown / JSON / HTML / text, copy or download |
| 📚 | **Prompt library** | Named snippets, tags, search, import/export JSON |
| 🔖 | **Bookmarks** | `Alt+B` marks your spot in the conversation; jump back in one click |
| 📊 | **Stats** | Messages, words, **token estimate**, code lines, reading time, you-vs-AI ratio |
| 🥊 | **Answer diff** | Word-level diff of the last two AI answers (battle / side-by-side) with similarity % |
| 📈 | **FPS meter** | Live FPS · DOM nodes · JS heap |
| 🎙 | **Voice typing** | `Alt+V` dictation straight into the composer (fa/en) |
| 🏷 | **Prompt variables** | `{{date}} {{time}} {{title}} {{url}} {{lang}} {{messages}} {{lastAnswer}} {{selection}}` |
| 🖍 | **Highlights & notes** | `Alt+N` highlights your selection via the CSS Custom Highlight API — zero DOM mutation |
| 📖 | **Reading mode** | `Alt+R` dims everything except the message under your cursor |

### Interface

- 4 toolbar layouts (dock / glass column / pill / compact badge), free drag with magnetic snapping
- Settings panel can live on the **right, left, bottom** or **float anywhere** (drag its header; the position is remembered)
- Light "safe mode" that disables every optional module but keeps the toolbar
- Fully Persian (RTL) UI, Persian typography on by default

---

## ⌨️ Keyboard shortcuts

| Keys | Action |
|---|---|
| `Alt + T` | Settings / control centre |
| `Ctrl / ⌘ + K` | Command palette |
| `Ctrl / ⌘ + F` | Search inside the conversation |
| `Alt + S` | Toggle auto-scroll |
| `End` | Jump to the bottom **and** re-arm auto-scroll |
| `Alt + Z` | Focus (Zen) mode |
| `Alt + P` | Insert the summary prompt |
| `Alt + B` | Bookmark this spot |
| `Alt + N` | Highlight the selection |
| `Alt + V` | Voice dictation |
| `Alt + R` | Reading mode |
| `Alt + Shift + D` | Rescue / health panel |

---

## 🛡 Reliability

Three independent safety nets — the reason this script can be trusted on a page you actually work in:

1. **Fatal guard** — the whole suite runs inside a `try/catch`. If anything throws, you get a red **AU!** badge (click = copy the report), `window.__AU_FATAL__`, and a minimal recovery API. It can *never* fail silently again.
2. **Watchdog** — every 1.5 s it re-homes the root if the SPA swaps `<body>`, rebuilds the UI if it was wiped, and re-arms auto-scroll if a frame got wedged.
3. **Four style lanes** — `GM_addStyle` → `<style>` → `adoptedStyleSheets` → CSP-proof inline CSSOM, verified live by a probe element. A strict CSP cannot make the toolbar invisible.

## 🔒 Privacy & performance

- **No network requests.** The script never contacts any server; everything is local (`GM_setValue`/`localStorage`).
- **No analytics, no telemetry, no external fonts.** Persian text is rendered with a font already installed on your machine.
- **Measured idle cost** (4 seconds, untouched page): `getComputedStyle` **5**, `getBoundingClientRect` **1**, `querySelectorAll` **8**.
- **Zero work in background tabs** — every timer checks `document.hidden` first.
- **No dependencies at runtime**; `jsdom` is used only by the test suite.

---

## 🧪 Quality gate

```bash
npm install          # installs jsdom (dev only)
npm test             # runs all 9 suites
```

```
smoke     39   boot-edge 10   pro      16   stress   7   safety  25
docstart  13   freeze    17   features 64   budget  33        →  224 passing
```

Every suite boots the **real shipped file** inside jsdom and asserts behaviour, not implementation: a document-start boot with `document.body === null`, a strict-CSP simulation, a 400-mutation storm, a wedged `requestAnimationFrame`, an SPA viewport swap, a 2-second stream while the user is paused, and a full budget instrumentation of every expensive browser API.

CI runs on every push — see [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

---

## 🏗 Build from source

```bash
git clone https://github.com/DeZ4p/arena-ultimate.git
cd arena-ultimate
npm install
npm run build        # → release/Arena-Ultimate.user.js
```

The build is a plain concatenation of the modules in `src/` (no bundler, no minifier — the shipped file stays readable):

```
src/01-header.js    metadata, storage, defaults, icons
src/02-css.js       styles + the four injection lanes
src/03-core.js      UI kernel: root, toasts, menus, sheet, palette, dock, HUD
src/04-modules.js   collapse · copy · scroll · perf · font · prompt · outline
src/05-pro.js       zen · search · draft · quote · governor · tools
src/05b-labs.js     the ten v1.4 capabilities
src/06-boot.js      boot phases, watchdog, health, rescue, janitor
```

## 🚀 Publish your own fork

```bash
node scripts/set-remote.js --owner=YOUR_GITHUB_USERNAME --repo=arena-ultimate
npm run build
git add -A && git commit -m "chore: point update URLs at my repo" && git push
```

This rewrites `@updateURL`, `@downloadURL`, `@homepageURL` and the badges so Tampermonkey can auto-update your users.

---

## 📄 License

[MIT](LICENSE) — do anything you like, no warranty. Not affiliated with arena.ai / LMArena.

<div align="center"><sub>Built with care, measured before shipped.</sub></div>
