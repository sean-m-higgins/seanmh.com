# seanmh.com

Multi-version portfolio site. Scroll is the canonical default; visitors can explicitly explore alternate portfolio presentations, opt-in games, the Nexus portal world, and the public Blueprint systems map.

| Branch | Version | URL |
|--------|---------|-----|
| `version/a-scroll` | Scrollable single-page | seanmh-scroll.pages.dev |
| `version/b-card` | Digital business card | seanmh-card.pages.dev |
| `version/c-terminal` | Terminal/CLI-themed | seanmh-terminal.pages.dev |
| `version/nexus` | 3D portal world | seanmh-nexus.pages.dev |
| `version/d-3d-game` | Halfpipe arcade game | seanmh-3d-game.pages.dev |
| `version/e-2d-game` | Counter boxing game | seanmh-2d-game.pages.dev |
| `version/f-blueprint` | Living systems map at `/systems/` | seanmh-blueprint.pages.dev |
| `version/g-travel` | Interactive travel atlas at `/travel/` | seanmh-travel.pages.dev |
| `version/i-films` | Short films drawn from life at `/films/` | seanmh-films.pages.dev |
| `version/h-gaudi` | Casa Higgins — a seven-room house for things made | seanmh-gaudi.pages.dev |

## Quick Start

```bash
git checkout version/a-scroll  # or another version branch
npm install
npm run dev    # localhost:4321
```

## Docs

See the **[Wiki](https://github.com/sean-m-higgins/seanmh.com/wiki)** for full documentation: architecture, branching strategy, Cloudflare setup, content sync workflow, and more.

## Router Worker

The `main` branch owns the front routing Worker and local multi-version proxy.
Blueprint, G Travel and Films use stable `/systems/*`, `/travel/*` and `/films/*`
namespaces; `/?v=g-travel` is a convenience redirect to the canonical Travel path.
Use Node 22.12 or newer (see `.nvmrc`), then run `npm test` and
`npm run check:shared`. Validate a deployment bundle with
`npx wrangler deploy --dry-run` before deploying.

### Stable paths

Some paths the Worker owns outright, resolved before `?v=`/cookie version
selection so they never vary with a visitor's preference:

| Path | Behaviour |
|------|-----------|
| `/card` | 302 to `/?v=b-card`. The short URL printed on stickers and business cards. |
| `/systems/` | Proxies the Blueprint Pages project, prefix stripped. |
| `/travel/` | Proxies the G Travel Pages project, prefix stripped. |
| `/films/` | Proxies the Films Pages project, prefix stripped. MP4 `Range` requests pass through. |
| `/api/*` | Answered by the Worker directly: `/api/ask`, `/api/score`, `/api/score/boxing`. |
| `/robots.txt`, `/sitemap-index.xml`, `/sitemap-0.xml` | Served at the edge. |

`/card` exists because print is unforgiving: it encodes into a 29x29 QR symbol
where `/?v=b-card` needed 33x33, a 12% larger module at the same physical size.
It carries any query string across, so a tracking param printed on one run of
stickers survives the redirect, and it is deliberately a 302 — printed codes
outlive routing decisions, and a permanent redirect would be cached by every
browser that ever scanned an old sticker. The artwork and print files live in
`qr-codes/` on `version/b-card`.

## Agent tooling

Every branch carries an `AGENTS.md` (read by any coding agent) and a
`CLAUDE.md` that imports it. This one on `main` is the hub: the branch map,
where the docs live, and the rules that hold on every branch.

`plugin/` is a Claude Code plugin for the site, published from this repo:
skills for craft, motion, auditing a version, verification, deploying, the
films pipeline, shared-file and docs sync, plans, surveying references, and
launching a new version; a `design-reviewer` agent; and guard hooks that
confirm before a version push, keep `wrangler deploy` on `main`, and keep
shared files on `content`. `npm test` validates the skills against the Agent
Skills spec (`npm run check:skills` alone). Each branch's `.claude/settings.json` enables it along with the
Playwright and Cloudflare plugins. To install it by hand:

```
/plugin install seanmh --marketplace sean-m-higgins/seanmh.com
```
