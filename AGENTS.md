# AGENTS.md — version/e-2d-game (Counter)

Counter, a 2D boxing game: read the punch, slip or duck, counter, then follow up with a combination. Opt-in at `/?v=e-2d-game`. Pages project `seanmh-2d-game`. Preview port 4326. Global top ten via `/api/score/boxing` on the router Worker.

## Commands

```bash
npm test               # node --experimental-strip-types, test/*.test.mjs
npm run check && npm run build
npm run test:e2e       # Playwright in installed Chrome, production build, port 4410
npm run preview -- --port 4326
```

## Notes

- All balance lives in `src/scripts/game/tuning.ts`. The first 30s ease in on
  elapsed time only, so scores stay comparable; there is no difficulty setting.
- Controls: arrows or A/S/D, Space/J counter, P/Esc pause, R restart, M sound,
  four touch buttons, swipe and tap on the canvas, gamepad. Keep every input
  path working.
- After a landed counter the same four inputs throw follow-ups (`canFollowUp()`,
  `combos.ts`). No named combination may be a prefix of another. The Worker is
  sent `counters + followUps`.
- The look is a screen print in three inks (`render/inks.ts`). Gold means the
  opening (follow-ups included) and perfect timing, nothing else. No large rotating patterns, no strobing.
- `body[data-mode]` picks the screen, CSS places `#stage`, the canvas fits into
  it. Hit-stop and slow motion live in `loop.ts` and never touch bout time.
- Every bout must pass the Worker's `plausibleBoxingScore()`; `test/bot.test.mjs`
  checks it over hundreds of bouts.
- Astro is pinned at 7.4.1: newer releases need Node 22.23.4. It needs Node ≥ 22.22, and `.nvmrc` is what Cloudflare Pages builds with.
- Game files import each other with explicit `.ts` extensions, so `npm test` can
  load them with type stripping. No enums or parameter properties.
- The leaderboard hides itself when the Worker or KV is unavailable; local
  personal and daily bests always work.

Wiki: `Counter-Game`.

## Site rules (full map in AGENTS.md on `main`)

- Node ≥ 22.12. `~/SoftLot/MyWebsite/.tool-versions` pins 22.23.2; stop if `node -v` is lower.
- Commit straight to this branch, only when asked; never create feature branches.
- **Pushing this branch deploys it** to its Cloudflare Pages project. Confirm first.
- Never run `wrangler deploy` here; only `main` deploys the router Worker.
- Shared files (`src/content/site.ts`, `experience.ts`, `projects.ts`, `src/assets/images/headshot.jpeg`, `src/components/VersionSwitcher.astro`, `src/styles/transitions.css`) are edited on `content` only, then synced.
- Keep this version's own look. Read `~/SoftLot/MyWebsite/seanmh.com/.inspiration` before design work.
- Stays readable without JavaScript; honours `prefers-reduced-motion`.
- Done means `check`, `test` (if present), `build`, then a browser look (`verify-version` skill).
