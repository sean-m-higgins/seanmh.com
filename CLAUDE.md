@AGENTS.md

## Claude Code

The `seanmh` plugin (in `plugin/`, enabled by `.claude/settings.json`) adds:

- `site-craft` — motion, states, accessibility, and ship rules for any UI work
- `motion-design` — timing, easing, and choreography (LottieFiles, MIT)
- `audit-version` — diagnose and polish an existing version against its own
  design values, findings first
- `verify-version` — check, test, build, preview, and look in a browser
- `deploy` — push a version, deploy the Worker, the order, smoke test, rollback
- `make-film` — the films pipeline: gates, determinism, budget, release wiring
- `sync-shared` — move a shared-file change from `content` to every branch
- `sync-docs` — which docs, wiki pages, and maps a change has to update
- `write-plan` — HTML plans in `plans/`: when, how, and retiring them
- `survey-reference` — record a reference site in `.inspiration`, measured
- `new-version` — everything a brand-new site version has to touch
- `design-reviewer` agent — screenshots a running version and reviews it
- guard hooks — confirm before pushing a `version/*` branch, block
  `wrangler deploy` off `main`, block edits to shared files off `content`,
  warn when Node is below 22

`npm test` validates every skill (frontmatter, links, ports) with
`scripts/validate-skills.mjs`. Claude Code reads the plugin straight from
`plugin/`, so an edit takes effect at the next session start or after
`/reload-plugins`; no version bump or `claude plugin update` is needed.

Browser checks use the Playwright MCP server. Cloudflare logs, builds, and
deployments are available through the Cloudflare plugin.
