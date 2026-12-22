---
name: audit-version
description: Audit an existing seanmh.com version, page, or component and upgrade it in place. Diagnoses generic AI-made patterns, off-system values, missing states, accessibility gaps, weak copy, and sloppy code against that version's own design values, reports the findings for Sean to veto, then fixes them in priority order without breaking anything. Use when Sean says a version looks off, generic, cheap, unfinished or AI-made, or asks to polish, tighten, refine, review, clean up or level up an existing version, rather than build something new.
---

# Audit a version

This skill is a **diagnostic**. It finds what is wrong with a version that
already exists and fixes it inside that version's own system. It never
redesigns, migrates a framework, or imports another version's look.

Adapted from `redesign-existing-projects` by Elaya (see Credits). That skill
enforces one fixed set of design values. This site is a museum of
deliberately different versions, so here **the design values are the
version's own**, and a pattern is a finding only if the version did not choose
it on purpose.

## 1. Load the version's design values

Before judging anything, find what this version has already decided. Read:

- the branch's `AGENTS.md`, `README.md`, and wiki page;
- `.inspiration` on `main`, and which entries this version draws on;
- its tokens:

| Version | Where its values live |
|---|---|
| a-scroll | `src/styles/global.css` (`@theme`), `scroll.css`, GSAP timings in `src/scripts/scroll.ts` |
| b-card, c-terminal, nexus | `src/styles/global.css` (`@theme`) |
| d-3d-game | `src/styles/global.css`, `src/scripts/game/sim/tuning.ts` (frozen) |
| e-2d-game | `src/styles/global.css`, `src/scripts/game/tuning.ts` |
| f-blueprint, g-travel | `src/styles/global.css` custom properties (no Tailwind) |
| h-gaudi | `docs/design.md` first, then `src/styles/gaudi.css`, `collections.css` |
| i-films | `src/styles/films.css`, `global.css` |
| all | `src/styles/transitions.css` is shared; never change it per version |

Write the values down before the audit: font stack, palette with hex values,
spacing and radius steps, the signature curve, and the three durations.
**If a version never recorded its motion personality**, infer it from the
curve and durations it uses most, and propose recording it as a finding. Do
not invent one.

A value that is not in the version's system is a finding. The fix uses the
nearest value that **is** in the system. If there is none, ask Sean rather
than inventing one.

## 2. Look at it

Run it (`verify-version` step 3) and look at it in a browser at 375, 768 and
1440 px, with reduced motion, and keyboard only. For a second opinion on
visual design, hand the URL to the `design-reviewer` agent. Read the source
for the rest.

## 3. Audit

Each line is a question. Answer it for this version; skip what does not
apply (a terminal has no hero; a game has no FAQ).

### The AI fingerprints

These read as "a model made this with no taste" on any version:

- The purple and blue gradient, glassmorphism with nothing behind it, a glow
  on everything.
- Three equal cards in a row as the default layout for any list.
- Everything centred and symmetrical, with nothing breaking the grid.
- Pure `#000` and `#fff` where a hue in the near-black and a cream in the
  white were possible (`.inspiration` principle 7).
- More than one accent, or an accent on more than about one element per
  viewport (principle 8).
- Lucide or Feather icons dropped in at default stroke beside a type system
  that does not match them.
- An eyebrow pill above every heading. Emoji as icons.
- Copy that could be pasted onto someone else's site (principle 3).
- Default `ease` or `ease-in-out` curves, 150 ms on everything.

### Typography

- Fonts or weights outside the version's stack. Ultra-bold (800, 900) used
  for emphasis.
- Sizes off the version's scale (`text-[19px]`, a stray `1.4rem`).
- A measure over about 65 characters in running text.
- Orphans: headings without `text-wrap: balance`, body without
  `text-wrap: pretty`; hero lines that break where the box ends, not where
  the thought does.
- Tabular data without `font-variant-numeric: tabular-nums` (scores,
  leaderboards, dates, dimensions).
- Tracking not adjusted: tight on large display type, open on small caps.

### Colour and surface

- Hex values outside the version's palette; mixed warm and cool greys.
- Shadows in pure black at low opacity instead of tinted toward the surface;
  shadows implying more than one light source.
- A random dark band in a light page, or the reverse, that the version's
  design does not call for.

### Layout

- `height: 100vh` (use `min-height: 100dvh`).
- Spacing and radius invented ad hoc. Nested radii break
  `inner = outer − gap` (gap under 32 px, result over 2 px).
- Borders on only one side of a card.
- Side-by-side items whose titles, figures, or buttons do not share a line.
- Horizontal scroll at 375 px; touch targets under 44 × 44.
- Icons and glyphs that are mathematically centred but optically off.

### Motion

- Curves and durations outside the version's three; browser defaults on
  spatial movement.
- Animating `top`, `left`, `width`, `height` instead of `transform` and
  `opacity`.
- Unthrottled `scroll` listeners; reveals that replay on every scroll up;
  staggers over 500 ms in total.
- Reduced motion not honoured, or only partly (ambient loops still running,
  WebGL still animating).

### States and behaviour

- Any interactive element missing hover, active, `:focus-visible`, disabled.
- Data that loads with a bare spinner instead of a shaped skeleton; a blank
  panel where an empty state belongs; `window.alert()` for errors.
- Links to `#`; no indication of where you are; no way back to the rest of
  the site (the switcher, or the masthead link on path apps).
- Games and canvases without a keyboard path, a pause, or an exit.
- Content that disappears without JavaScript.

### Copy

- Facts about Sean that are not in `src/content/*.ts` or confirmed by him.
- Filler: revolutionize, supercharge, cutting edge, effortless, seamless,
  next level, harness, world class. Vague verbs: streamline, optimize, elevate.
- Title Case headings and buttons where the version uses sentence case.
- Loud system messages: exclamation marks, cute interjections.
- Weak link text: "click here", "learn more".

### Code and the ship floor

- Div soup where `nav`, `main`, `section`, `article` belong; more than one
  `h1`.
- Inline styles mixed with the styling system; `z-index: 9999` with no
  scale.
- Imports of packages not in `package.json`; commented-out dead code;
  `console.log` left in.
- Missing: title, description, canonical, `og:image`, alt text, skip link,
  favicon, branded 404, `noindex` on the `pages.dev` origin.

### What the version could be (proposals, not fixes)

List separately, at most three, each tied to an `.inspiration` principle:
a through-line (4), a page that signs itself (13), one hidden joke (11), one
anomaly in a field of same (19), themed verbs on controls (20). Sean decides.

## 4. Report before fixing

Give Sean the diagnosis first:

```
| # | Finding | Where (file:line, width or state) | Rule or value it breaks | Fix |
```

Most severe first. Then the proposals. Then one line on what works and must
not be touched. **Wait for Sean to veto items before changing code.**

## 5. Fix, in this order

Highest impact for the lowest risk:

1. **Broken:** console errors, overflow at 375, content lost without JS.
2. **Access floor:** focus, contrast, reduced motion, keyboard, alt text.
3. **States:** hover, active, focus, loading, empty, error, disabled.
4. **Off-system values:** colour, type, spacing, radius snapped to the
   version's own tokens.
5. **Motion:** onto the version's curve and durations; transform and opacity
   only.
6. **Layout:** alignment, measure, rhythm, `dvh`.
7. **Copy:** specific, true, in the version's voice.
8. **Generic components:** replaced with what fits this version.
9. **Type polish:** tracking, numerals, balance.

Rules while fixing:

- Work in the version's stack and styling system. Never migrate.
- One section at a time, small reviewable diffs. Re-run `npm run check` and
  look in the browser after each step.
- Never edit a shared file on a version branch; route it through
  `sync-shared`.
- Never invent a value. If the system has none, ask.

Finish with `verify-version`, and report what was fixed, what was vetoed, and
what is left.

## Credits

Adapted from [redesign-existing-projects](https://github.com/elayadesign/redesign-skill)
by Elaya (MIT), which itself drew on
[taste-skill](https://github.com/Leonxlnx/taste-skill) by Leon Lin (MIT). Its
fixed design values, conversion rules (CTAs, risk reversal, pricing), and
font and icon bans were left out on purpose: each version of this site keeps
its own.
