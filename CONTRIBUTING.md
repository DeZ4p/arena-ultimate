# Contributing

Thanks for wanting to help. This project has a few hard rules — they exist because every one of them was learned from a real bug.

## The five rules

1. **One userscript, always.** No companion extension, no build server, no CDN. The shipped file must work offline.
2. **Never register UI at module top level.** `document.body` does not exist at `@run-at document-start`. Register widgets/HUD inside `init()` — see `test/docstart.js`, which exists because this exact bug killed the script for a week.
3. **Nothing expensive may run on an idle page.** Timers check `document.hidden`, then `alive()`, then an idle guard. `npm test` includes a budget suite that counts `getComputedStyle`, `getBoundingClientRect` and `querySelectorAll` calls.
4. **A pause is a user decision.** No timer, watchdog or heuristic may re-arm auto-scroll after the user paused it. Explicit actions only (`End`, the resume button).
5. **Never write into an editor blindly.** Every write to the composer goes through `kit.writeComposer()` and must be **verified by reading the editor back**.

## Workflow

```bash
npm install
npm run build      # release/Arena-Ultimate.user.js
npm test           # 9 suites, must be green
```

Then test in a real browser on **all four page types** (direct chat, agent, battle, side-by-side) — jsdom cannot see layout, so a green suite is necessary but not sufficient.

## Commits

Conventional-ish and scoped:

```
fix(scroll): never re-arm a user pause
feat(labs): add conversation export
perf(hud): pool nodes instead of re-rendering
docs: explain the composer resolver
```

## Reporting a bug

Use the issue template and **always include `ArenaUltimate.health()`** — it contains the phase, the style lane, the module states and the last six errors, with no personal data.
