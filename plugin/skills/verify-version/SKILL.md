---
name: verify-version
description: Verify a seanmh.com version branch end to end. Node check, astro check, tests, build, preview on the version's port, then a real browser look (three widths, console and network, keyboard, reduced motion, no JavaScript, and the change itself). Use before saying any change to a version is done, before committing or pushing a version branch, and whenever asked to run, preview, test, or screenshot a version. On main, verifies the Worker instead.
---

# Verify a version

Run from the version's worktree (`~/SoftLot/MyWebsite/wt/<name>`). Stop at the
first failure and report it with the output; do not paper over it, and do not
call a change done while a step below was skipped.

## 1. Environment

```bash
node -v                    # must be ≥ 22.12 (h-gaudi pins 22.23.2)
git branch --show-current  # the version/* branch you meant to change
git status --short         # only the files you meant to touch
```

If Node is below 22, stop and say so. `~/SoftLot/MyWebsite/.tool-versions`
pins 22.23.2 through asdf. If `npm -v` prints 7.x, a stale npm in
`/usr/local/bin` is winning; call `~/.asdf/shims/npm` directly.

## 2. Static checks

```bash
npm run check           # astro check
npm test                # where package.json has a test script
npm run build
```

Branches with tests today: `e-2d-game`, `g-travel`, `h-gaudi`, `i-films`. Read
`package.json` rather than trusting this list.

**On `main`** there is no Astro site. Run instead:

```bash
npm test                        # router, guard hooks, plugin skills
npm run check:shared            # shared files byte-identical across worktrees
npx wrangler deploy --dry-run   # the Worker bundle builds
```

## 3. Preview

```bash
npm run preview -- --port <port>
```

| Branch | Port | Path | Notes |
|---|---|---|---|
| a-scroll | 4321 | `/` | The default; check it hardest |
| b-card | 4322 | `/` | |
| c-terminal | 4323 | `/` | Preview runs `functions/api/ask.ts`; plain `dev` falls back to local answers |
| d-3d-game | 4324 | `/` | WebGL |
| nexus | 4325 | `/` | WebGL |
| e-2d-game | 4326 | `/` | Canvas 2D |
| f-blueprint | 4327 | `/systems/` | `base: "/systems"`; every link must respect it |
| g-travel | 4328 | `/travel/` | The Three.js globe is an enhancement; the journal must read without it |
| h-gaudi | 4329 | `/` | Also run its axe and Lighthouse checks, see below |
| i-films | 4330 | `/films/` | Film stage is separate: `npm run film:preview` on 4340 |

These ports mirror the map in `AGENTS.md` on `main`; `test/skills.test.js`
fails if the two drift apart. Run the preview in the background and stop it
(by its own process id) when you are done. To test switching or path routing,
also run `node scripts/dev-proxy.mjs` from the main checkout and use
`http://localhost:8787`.

## 4. Look at it

Use the Playwright MCP tools. Source alone is not verification.

1. **Three widths.** `browser_resize` to 375×812, 768×1024 and 1440×900, then
   `browser_take_screenshot` above the fold and after scrolling through. Look
   at every screenshot. Name anything broken, clipped, overlapping, or
   scrolling sideways at 375.
2. **Console and network.** `browser_console_messages`: zero errors.
   `browser_network_requests`: no failures except `/api/*`, which only exists
   behind the Worker.
3. **Keyboard.** `browser_press_key` Tab through the page. Focus is always
   visible, the order follows the reading order, and nothing traps focus
   (games: Escape or a visible exit gets you out).
4. **Reduced motion.** `browser_emulate_media` with
   `reducedMotion: "reduce"`, reload. Motion stops, ambient loops stop, WebGL
   shows a still frame, and all the content is still there.
5. **No JavaScript.** Confirm the content is in the built HTML in `dist/`
   (headings, copy, and real `href`s, not empty shells filled by scripts).
   If `browser_route` is offered (the Playwright server needs its `network`
   capability), also abort `**/*.js`, reload, and look.
6. **The change itself.** Exercise the exact thing that changed, in the state
   where it shows (hover, open menu, a game round, a film page playing).

Canvas and WebGL pages have little or no DOM text; screenshot them rather than
concluding from `innerText` that they are empty. WebGL renders black without a
GPU, so a black canvas in headless mode is not by itself a bug.

**h-gaudi** has `@axe-core/playwright` and `lighthouse` installed. Use them,
and record measured results in its `docs/verification.md`.

For a design critique rather than a pass/fail check, hand the running URL to
the `design-reviewer` agent.

## 5. Report

Say what passed, what failed, and what you could not check, with the reason
(for example, `/api/ask` needs the deployed Worker; WebGL needs a GPU). Name
the widths you looked at and attach or describe the screenshots.
