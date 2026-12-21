---
name: sync-docs
description: Keep seanmh.com's written record true after a change. Says where each fact lives (AGENTS.md map, READMEs, the GitHub wiki, plans/plan.html, the Blueprint systems map, the Nexus catalog, this plugin) and which of them a given kind of change has to update, then how to publish the wiki. Use after changing routing, ports, a version's stack or contract, releasing a film or trip, finishing or retiring a plan, or changing this plugin, and whenever Sean asks to update the docs or the wiki, or notices they are out of date.
---

# Sync the docs

Facts on this site are written down in several places on purpose: agents read
`AGENTS.md`, people read the wiki, visitors read Blueprint. When one moves and
the others do not, the next session works from a wrong map. Update every
place a fact lives **in the same session** as the change.

## Where facts live

| Place | Holds | Branch |
|---|---|---|
| `AGENTS.md` on `main` | The map: branches, worktrees, public paths, ports, wiki pages; site-wide rules | `main` |
| `AGENTS.md` on each branch | That branch's identity, commands, notes | its own |
| `README.md` on `main` | Branch table, stable-paths table, agent tooling | `main` |
| `README.md` on each branch | Commands, contracts, measured facts (films, travel) | its own |
| `wiki/*.md` | Architecture, Cloudflare, one page per version, the films series | `master` in `wiki/` |
| `plans/plan.html` | Current state, priorities, owner decisions, per-version status | `main` |
| `src/content/systems.ts` | The public systems map at `/systems/` | `version/f-blueprint` |
| `src/content/versions.ts` | The Nexus catalog: orbs, and one moon per film | `version/nexus` |
| `plugin/`, `CLAUDE.md` | This plugin and the list of what it adds | `main` |

## What each change touches

**Routing** (`worker.js`): `scripts/dev-proxy.mjs`, `test/worker.test.js`,
the stable-paths table in `README.md`, the map in `AGENTS.md`,
`wiki/Cloudflare-Worker.md` (with the deploy date and commit), the Home
diagram in `wiki/Home.md` if the shape changed, and Blueprint's
`systems.ts`.

**A port or a new branch:** the `AGENTS.md` map, the dev-proxy usage comment
and lists, the `verify-version` table, the branch's own `AGENTS.md`.
`npm test` on `main` fails until the three port lists agree.

**A version's stack, contract or commands:** its `README.md` and `AGENTS.md`,
its wiki page, and `wiki/Development.md` if the shared stack summary changed.

**Shared content** (bio, jobs, projects, switcher): the `sync-shared` skill;
then the wiki page that describes it (`Version-Switcher.md` for the dial).

**A film released:** see `make-film`. The collection table and "as designed"
notes in `wiki/Films.md`, the branch README's status and measured facts,
`films.ts`, the Nexus moon, the films status card in `plans/plan.html`, and
the count copy on the wall.

**A trip published:** the Travel wiki page and the Travel section of
`plans/plan.html`.

**A plan finished or abandoned:** the `write-plan` skill's retire step.

**This plugin:** `CLAUDE.md`'s list (the tests check every skill and agent is
named there), the "Agent tooling" paragraph in `README.md`, and the plugin
version (below).

## Writing them

- Absolute dates, always ("released November 27, 2026"), and the commit or
  Worker version id for anything deployed.
- Measured facts over adjectives: sizes, durations, ports, hex values, counts.
- Say what is live and what is not; never document a plan as if it shipped.
- Fix the sentence that is wrong. Do not rewrite a page around it, and do not
  "improve" neighbouring prose.
- Wiki links use `[[Page Name]]`; files use `Page-Name.md`.

## Publishing

- **Wiki:** commit and push on `master` in `~/SoftLot/MyWebsite/seanmh.com/wiki`
  (a separate repo; GitHub publishes only `master`). Pushing the wiki is not a
  deploy of the site, but it is public: commit only when Sean asks.
- **`main`:** commit when Sean asks; pushing `main` does not deploy the
  Worker.
- **Plugin changes:** bump `version` in `plugin/.claude-plugin/plugin.json`,
  run `npm test` and `claude plugin validate plugin`, then
  `claude plugin update seanmh@seanmh` and restart Claude Code. The plugin is
  installed from this directory, but sessions run a cached copy keyed by
  version: without the bump nothing changes.

## Check before you finish

```bash
cd ~/SoftLot/MyWebsite/seanmh.com
npm test                                    # ports, skills, routing
grep -rn "<old fact>" AGENTS.md README.md wiki/ plans/ plugin/ prompts/
```

Search for the old value (a port, a path, a count, a name) everywhere before
saying the docs are in sync, and report any stale mention you left on purpose.
