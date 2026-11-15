# Security & privacy

## What this script does with your data

**Nothing leaves your browser.**

- No `fetch`, no `XMLHttpRequest`, no WebSocket, no `sendBeacon` — the source contains none of them.
- Conversation text is only read locally, on demand (export, stats, diff) and is written back to disk **only if you press the download button**.
- Settings, drafts, bookmarks, notes and the prompt library are stored with `GM_setValue` (falling back to `localStorage`).
- There is no analytics, no telemetry, no remote configuration, no external font or stylesheet.

## Permissions

The script requests exactly four Tampermonkey grants: `GM_getValue`, `GM_setValue`, `GM_deleteValue`, `GM_addStyle`. It never requests network privileges (`GM_xmlhttpRequest`) or cross-origin access.

## Reporting

Found something that could leak data or inject content? Open a private security advisory (Repository → Security → Advisories) rather than a public issue.

## Trust, but verify

The shipped file is a plain concatenation of `src/*.js` with no minification and no bundler. You can read every line that runs. `npm run build` reproduces the release byte-for-byte.
