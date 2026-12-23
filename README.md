# AI Art (version J)

Art made by Sean and Claude, shown on a ride down through a Chicago tower.
Opt-in at `/?v=j-ai-art`. Design contract: `docs/design.md`.

## Commands

```bash
npm install
npm run dev -- --port 4331
npm run check && npm run build
node scripts/shot.mjs <url> artifacts/<name>.png --w 375 --h 812   # screenshot
```

`scripts/shot.mjs` lets at most two browsers run at once. `artifacts/`,
`dev-plates/` (stand-in images for testing layouts) and `incoming/` are
gitignored, so none of them can deploy.

## Shared files

`src/content/*.ts`, `src/assets/images/headshot.jpeg`,
`src/components/VersionSwitcher.astro` and `src/styles/transitions.css` are
edited on `content` only. The switcher is kept in sync but not rendered.
