---
name: write-plan
description: Write, update, or retire a seanmh.com plan as a self-contained HTML page in plans/. Covers when to update the one standing plan (plans/plan.html) versus write a temporary project plan (a new version, a film, a big feature), the house style and structure, approval gates, and folding a finished plan into the wiki before deleting it. Use whenever Sean asks for a plan, proposal, design doc, storyboard outline, roadmap, or "what would it take", or when work changes the state recorded in plan.html.
---

# Write a plan

Sean reads plans as HTML pages, not markdown and not chat. A plan is
finished when it is a file in `plans/` that opens in a browser on its own.

## Which plan

- **`plans/plan.html`** is the one standing plan: current state, priorities
  P0–P3, owner decisions, and a section per version. Update it in place when
  work changes state. Never start a second standing plan.
- **A project plan**, `plans/<slug>-plan.html` or `plans/film-<slug>.html`,
  for one piece of work big enough to need decisions approved before
  building: a new version, a film, a large feature. It is temporary.

## Before writing

- Read `plans/plan.html`, the relevant wiki page, the branch's `README.md`,
  and `.inspiration`. Cite the entries and principles a decision echoes.
- Collect facts from the repo or from Sean. Mark anything unconfirmed as
  **(confirm)**; never present an assumption as a fact.
- If something only Sean can decide is blocking, ask in one batch first, each
  question with your recommendation.

## Structure of a project plan

Numbered `h2` sections, in this order, leaving out what does not apply:

1. **Summary** and a dated stamp: what it is, why, and the one-line
   outcome. Open questions for Sean go in a callout right here, not at the
   bottom.
2. **Inspiration, and what to take**: references with the specific thing
   taken from each.
3. **Decisions**: each with the alternatives considered and the reason.
4. **The work**: scenes, rooms, routes, components, whatever the unit is,
   as a table.
5. **Changes outside the branch**: routing, Nexus, docs, other versions.
6. **Steps**, each with a `Done when:` line a reviewer can check.
7. **Gates**: where Sean approves before the next step starts.
8. **Budget**: size, time, performance, money; with the measured basis.
9. **Risks and guardrails**.

`plans/film-purr.html` is the reference for a project plan;
`plans/plan.html` for the standing one.

## House style

- **Self-contained:** one file, inline `<style>`, no external fonts, scripts,
  or images. Inline SVG for diagrams and storyboard sketches.
- **Copy the `<style>` block from `plans/plan.html`** and add only the classes
  the plan needs. Dark (`color-scheme: dark`), system UI type, 1080 px measure,
  and its classes: `.status-card`, `.callout`, `.guardrail`, `ol.todo` with
  `.priority`, `p.criteria` for "Done when", `.done`, `.blocked`, `.warning`.
- `<title>`: `seanmh.com — <thing> plan`; films `Film NN · <slug> — plan`.
- Plain, specific sentences. Numbers with units. No filler words.
- Readable at 375 px: tables scroll inside a wrapper, nothing overflows.

## Show it

Tell Sean the path and open it (`open plans/<file>.html`). When he answers a
question or approves a gate, record it in the plan with the date and move it
out of the open-questions callout. A later revision of the scope gets its own
dated section (as purr's "Version 2" did) rather than silently rewriting the
approved one.

## Retire it

When the work ships or is dropped:

1. Move every durable fact (decisions, measured numbers, how it works) into
   the wiki page for that version; see `sync-docs`.
2. Update the matching status in `plans/plan.html`.
3. Delete the project plan in the same commit, titled
   `Retire the <name> plan`.

Plans never hold the only copy of a fact that outlives the project.
