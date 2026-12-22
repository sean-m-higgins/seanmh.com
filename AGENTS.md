# AGENTS.md — version/d-3d-game (Halfpipe)

Three.js snowboard halfpipe arcade game. Opt-in only: reached by `/?v=d-3d-game` or the switcher's Game pill, never served as a default. Pages project `seanmh-3d-game`. Preview port 4324. Global top ten via `/api/score` on the router Worker.

## Commands

```bash
npm run dev
npm run check && npm test && npm run build && npm run test:bundle
npm run test:e2e            # real Chrome; builds and serves its own copy
npm run preview -- --port 4324
```

## Notes

- `README.md` on this branch is a stale copy of the `content` README. The
  rules, controls, and scoring are in the `Halfpipe-Game` wiki page;
  `version-d-3d-game.html` is the original build plan.
- `src/scripts/game/`: `sim/` is the game (pure, deterministic, 120 Hz),
  `render/` draws it (three.js WebGPU, falling back to WebGL2), `audio/` is
  all synthesised, `ui/` is the DOM, `main.ts` joins them.
- `sim/` physics, scoring, and clock are frozen: replays, ghosts, and the
  leaderboard depend on them. `test/golden.test.ts` fails if a run changes by a bit.
- `/#lab` freezes the game and exposes `window.__lab` to put it in an exact
  state (`#lab&webgl&quality=low`). Both the e2e tests and screenshots use it.
- `serverAccepts()` in `ui/leaderboard.ts` mirrors `plausibleScore()` in
  `worker.js` on `main`. Change the two together.
- Scoring: `trick = (rotation° × grab_bonus + 60) × air_time`,
  `run = Σ tricks × landing_chain`. Changing it changes the leaderboard.
- The game must stay playable when `/api/score` is unreachable.
- This branch needs Node ≥ 22.22 (Astro 7.4). Cloudflare builds with the version
  in `.nvmrc`, so a dependency upgrade may need that raised too.

Wiki: `Halfpipe-Game`.

## Site rules (full map in AGENTS.md on `main`)

- Node ≥ 22.12. `~/SoftLot/MyWebsite/.tool-versions` pins 22.23.2; stop if `node -v` is lower.
- Commit straight to this branch, only when asked; never create feature branches.
- **Pushing this branch deploys it** to its Cloudflare Pages project. Confirm first.
- Never run `wrangler deploy` here; only `main` deploys the router Worker.
- Shared files (`src/content/site.ts`, `experience.ts`, `projects.ts`, `src/assets/images/headshot.jpeg`, `src/components/VersionSwitcher.astro`, `src/styles/transitions.css`) are edited on `content` only, then synced.
- Keep this version's own look. Read `~/SoftLot/MyWebsite/seanmh.com/.inspiration` before design work.
- Stays readable without JavaScript; honours `prefers-reduced-motion`.
- Done means `check`, `test` (if present), `build`, then a browser look (`verify-version` skill).
