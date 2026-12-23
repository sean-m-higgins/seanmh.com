# AGENTS.md — version/j-ai-art (AI Art)

Art made by Sean and Claude, shown on an elevator ride down through a Chicago
tower that ends at an animated skyline. Opt-in at `/?v=j-ai-art`, never the
default. Pages project `seanmh-ai-art` (not created yet). Preview port 4331.

## Commands

```bash
npm run dev -- --port 4331
npm run check && npm run build
```

## Notes

- Read `docs/design.md` before any design change.
- Take screenshots with `scripts/shot.mjs`; it caps the browsers running at once.
- `dev-plates/` holds stand-in images. They are gitignored and never deploy.
- The project plan is `plans/ai-art-plan.html` on `main` until the work ships.

## Site rules (full map in AGENTS.md on `main`)

- Node ≥ 22.12. `~/SoftLot/MyWebsite/.tool-versions` pins 22.23.2; stop if `node -v` is lower.
- Commit straight to this branch, only when asked; never create feature branches.
- **Pushing this branch deploys it** to its Cloudflare Pages project. Confirm first.
- Never run `wrangler deploy` here; only `main` deploys the router Worker.
- Shared files (`src/content/site.ts`, `experience.ts`, `projects.ts`, `src/assets/images/headshot.jpeg`, `src/components/VersionSwitcher.astro`, `src/styles/transitions.css`) are edited on `content` only, then synced.
- Keep this version's own look. Read `~/SoftLot/MyWebsite/seanmh.com/.inspiration` before design work.
- Stays readable without JavaScript; honours `prefers-reduced-motion`.
- Done means `check`, `test` (if present), `build`, then a browser look (`verify-version` skill).
