---
name: new-version
description: Launch a brand-new version of seanmh.com (a new version/* branch with its own Cloudflare Pages project) and wire it into routing, the dev proxy, tests, sitemap, the switcher or Nexus, the Blueprint map, docs, and verification. Use when Sean wants a new version or a new path app like /systems, /travel or /films, or asks what a new version has to touch.
---

# Launch a new version

A version is a branch, a worktree, a Pages project, and a routing entry. Most
of the work is wiring; miss one piece and the version is unreachable, breaks
the switcher, or leaks a `noindex` origin into search. The map in `AGENTS.md`
on `main` is the current list of versions, ports and wiki pages. Read it first.

## 0. Decide with Sean first

Ask in one batch, with a recommendation for each:

- **Name, letter, slug.** The next free letter after the highest in the
  `AGENTS.md` map. Branch `version/<letter>-<slug>`, worktree `wt/<slug>`.
  Visible surfaces use the plain name ("Films"); the letter is internal.
- **Kind.** One of:
  - a `?v=` version in `VERSIONS`, only if it may ever be served by default;
  - an opt-in `?v=` destination with its own constant, like `NEXUS`, `GAME`,
    `GAME_2D`;
  - a **path app** in `PATH_APPS` with a stable prefix (`/systems`,
    `/travel`, `/films`): a durable body of content that never reads or sets
    the `pv` cookie and gets its own sitemap.
- **Way in and way back.** A switcher pill, a Nexus orb, a link from another
  version, or none yet. For a path app, also the way back: a hand-ported dial
  in the version's own tokens (Blueprint, Travel) or a plain masthead link to
  `/` (Films). See `wiki/Version-Switcher.md`.
- **Concept.** Write the plan with the `write-plan` skill
  (`plans/<slug>-plan.html`), grounded in `.inspiration` with the entries it
  draws on named. Get it approved before building.

## 1. Branch and site

```bash
cd ~/SoftLot/MyWebsite/seanmh.com
git worktree add ../wt/<slug> -b version/<letter>-<slug> content
```

Branching from `content` gives the shared files and a working Astro baseline.
Then give it:

- `.nvmrc`, a real `README.md` (what it is, commands, contracts), and an
  `AGENTS.md` in the shape of the others: one paragraph of identity with
  Pages project and port, Commands, Notes, Wiki, then the "Site rules" block
  copied verbatim from another branch. `CLAUDE.md` is `@AGENTS.md`.
- `.claude/settings.json` copied from another version (enables this plugin,
  Playwright and Cloudflare).
- `site: 'https://seanmh.com'` in `astro.config.mjs`, plus `base: '/<prefix>'`
  for a path app.
- `public/_headers` with `/*` → `X-Robots-Tag: noindex`, so the `pages.dev`
  origin never gets indexed. The Worker strips it on the public path.
- A branded 404 and favicon from day one.
- **Its own look.** A signature curve, three durations, palette and type,
  recorded once in its CSS (or a design doc) per the `site-craft` skill.

**Port.** The next free port after the highest preview port in the
`AGENTS.md` map. 4340 (the films stage) and 8787 (the proxy) are taken.

## 2. Routing on main, in one commit

- `worker.js`: the origin `https://seanmh-<slug>.pages.dev` in the right list.
  A path app also goes into the `/sitemap-index.xml` body as
  `https://seanmh.com/<prefix>/sitemap-0.xml`.
- `scripts/dev-proxy.mjs`: the same entry at `http://localhost:<port>`, and
  the port in the usage comment at the top.
- `test/worker.test.js`: the route, the `X-Portfolio-Version` header, and for
  a path app that `pv` is never set, the prefix is stripped, and `noindex` is
  dropped.
- `README.md`: the branch table, and for a path app the stable-paths table.
- `AGENTS.md`: a row in the map.
- `plugin/skills/verify-version/SKILL.md`: a row in the port table.
- `scripts/check-shared.mjs` and `SHARED_FILES` consumers: only if the version
  imports the shared files unchanged (path apps so far do not).

```bash
npm test && npx wrangler deploy --dry-run
```

`test/skills.test.js` fails until the `AGENTS.md`, `verify-version` and
dev-proxy ports agree.

## 3. Entry points

- Switcher pill: edit `VersionSwitcher.astro` on `content`, then the
  `sync-shared` skill. Hand-port the change into Blueprint's and Travel's
  copies.
- Nexus orb: `version/nexus`, `src/content/versions.ts`. See `wiki/Nexus.md`.
- Blueprint: add the version to `src/content/systems.ts` on
  `version/f-blueprint`. The systems map is wrong until it is.

## 4. Docs

Use the `sync-docs` skill. At minimum: a new `wiki/<Name>.md`, links from
`Home.md` and `Architecture.md`, the routing facts in `Cloudflare-Worker.md`,
and a status card in `plans/plan.html`. The wiki publishes only from `master`.

## 5. Deploy, in this order (Sean confirms each push)

Use the `deploy` skill. The order matters because each step links to the one
before it:

1. Create the `seanmh-<slug>` Pages project, git-connected to the branch:
   build `npm run build`, output `dist`, Node 22.
2. Push the branch. Confirm `https://seanmh-<slug>.pages.dev` serves it with
   `X-Robots-Tag: noindex`.
3. Deploy the Worker from `main`. Confirm the public route, the
   `X-Portfolio-Version` header, and that `/` still serves `a-scroll`.
4. Only then push the entry points (switcher, Nexus orb, links). An entry
   point pushed first links to a 404.
5. Run `verify-version` against production.
