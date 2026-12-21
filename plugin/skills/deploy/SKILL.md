---
name: deploy
description: Ship a seanmh.com change to production safely. Pushing a version/* branch to its Cloudflare Pages project, deploying the router Worker from main, the order when several change together, a smoke test of the live routing contract, and rollback. Use whenever Sean says ship, deploy, release, publish, push it live, or roll back, or when a finished change has to reach seanmh.com.
---

# Deploy

Every deploy here is a production deploy. There is no staging. So:
**confirm with Sean before each push or Worker deploy**, naming exactly what
goes out ("push `version/i-films`, 3 commits, adds purr's poster").
The guard hooks will also ask; that is a second check, not the first.

## Before anything ships

1. `verify-version` passed on every branch involved, in this session.
2. `git status` is clean apart from what you mean to ship, and
   `git log origin/<branch>..<branch>` shows only commits Sean knows about.
3. Node ≥ 22.12 (`node -v`).

## Two kinds of deploy

### A version branch → Cloudflare Pages

Each `version/*` branch is git-connected to its Pages project
(`seanmh-<slug>`), so **the push is the deploy**.

```bash
cd ~/SoftLot/MyWebsite/wt/<name>
git push origin version/<name>
```

Then wait for the build, using the Cloudflare plugin's build and deployment
tools, or `npx wrangler pages deployment list --project-name seanmh-<slug>`.
When it is live:

- `https://seanmh-<slug>.pages.dev` shows the change and answers with
  `X-Robots-Tag: noindex`.
- The public URL (`seanmh.com/?v=<name>`, or `/<prefix>/` for a path app)
  shows it too. The Worker proxies the origin, so no Worker deploy is needed.

Never run `wrangler deploy` in a version worktree. It would replace the
router. (`npm run deploy` on `c-terminal` names its Pages project and is safe.)

### The router Worker → from main only

`worker.js` changes are not live until deployed; a push to `main` alone
changes nothing in production.

```bash
cd ~/SoftLot/MyWebsite/seanmh.com
npm test
npx wrangler deploy --dry-run
npx wrangler deploy             # after Sean confirms
```

Secrets, plaintext vars (`keep_vars`) and routes are not touched by a deploy.
KV bindings are declared in `wrangler.jsonc` and ship with the code.

## Order, when several things change

Deploy what is linked **to** before what links to it. A link that goes out
first points at a 404.

1. The origin: the version branch whose content is new.
2. The Worker, if routing changed (a new path, a new `?v=`).
3. Entry points: the Nexus orb or moon, switcher pills, links from other
   versions, copies of share loops in `h-gaudi` and `a-scroll`.
4. The wiki and `plans/plan.html`, recording what is now live and the date.

Releasing a film follows the same order: `version/i-films`, confirm
`/films/<slug>/` is 200, then the Nexus moon. See `make-film`.

## Smoke test

After any deploy, run the live routing contract:

```bash
node ~/SoftLot/MyWebsite/seanmh.com/plugin/skills/deploy/smoke.mjs --path /films/<slug>/
```

It checks every `?v=` version answers with its `X-Portfolio-Version`, `/`
serves `a-scroll` without setting `pv`, path apps never set `pv` and never
leak the origin's `noindex`, `/card` is a 302 into `b-card`, and robots and
the sitemap index answer. `--path` adds pages that must return 200. Pass
`http://localhost:8787` to run it against the dev proxy with every preview
running.

Then look at the changed page in a browser at 375 px and 1440 px.

## Rollback

- **Worker:** `npx wrangler deployments list`, then
  `npx wrangler rollback <version-id>` (Sean confirms). Fix forward on `main`
  afterwards so the repo and production agree again.
- **Pages:** revert the commit and push (Sean confirms), or use the Cloudflare
  dashboard: the project's Deployments, then "Rollback to this deployment" on
  the last good one. A dashboard rollback leaves the branch ahead of
  production; say so.

## Report

What shipped (branch, commits, Worker version id), the smoke test result,
what you looked at, and anything still pending in the order above.
