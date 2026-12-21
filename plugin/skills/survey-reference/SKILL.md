---
name: survey-reference
description: Survey a reference website, film, or image Sean likes and record it in seanmh.com's .inspiration file as measured facts (hex values, type stacks, sizes, curves, durations, structure, techniques worth stealing, what to avoid) rather than adjectives. Includes a browser measurement script. Use when Sean shares a site, link, video or screenshot as inspiration, says "I like how X does Y", asks what makes a site work, or before a redesign that should draw on a reference not yet in .inspiration.
---

# Survey a reference

`.inspiration` on `main` is the design brief for every version. It is only
useful because its entries are **measured**: a future session cannot act on
"it feels premium", but it can act on `--color--lime: #d2ff00` and
`0.75s cubic-bezier(0.65, 0.05, 0, 1)`. Read the top of the file ("How to use
this file", "Adding to it") and entry 1 for the shape and depth expected.

## 1. Measure

Open the site with the Playwright MCP tools and, for each key page:

1. `browser_resize` to 1440×900; `browser_navigate`; let it settle.
2. `browser_evaluate` with the contents of [measure.js](measure.js) as the
   function. It returns type per role, loaded fonts, `:root` custom
   properties, the most used text and background colours as hex, radii, max
   widths, transition durations and curves, every `cubic-bezier` in the CSS,
   whether reduced motion is handled, headings, nav, canvases, videos, and
   script hosts. Libraries are detected only when they expose a global, so
   "not detected" is not "not used".
3. Screenshots: first viewport, then after scrolling through, at 1440 and
   375. Look at them. Canvas and WebGL pages have little DOM text; describe
   what the screenshots show.
4. Motion by eye: screenshots before and during a transition, and the
   order in which things arrive. Note where the first motion lands and when
   the payoff hits, with times.

When a site blocks automation (bot checkpoints, 403/429), follow "Fetching
notes" at the bottom of `.inspiration`. Do not guess the values instead; say
which ones you could not measure.

For a film or video, work from extracted frames
(`ffmpeg -i in.mov -vf fps=1 frames/%03d.jpg`, or a 12-frame sheet as in
`~/SoftLot/MyWebsite/inspiration/_frames/`): duration, palette, how the
frame is built, pacing per beat.

## 2. Write the entry

Add it under **Sites** in `.inspiration`, numbered after the last one, in the
same shape as the others:

- **What it is**, in one italic line, and why it is relevant to this site.
- **Facts:** URL, author, stack, sections or the complete body of work as a
  table, nav, footer.
- **Design tokens (measured)**, with the date: palette as hex with roles,
  type stacks, sizes and tracking per role, spacing, radii, max widths,
  curves and durations.
- **Structure** of the key pages.
- **Techniques worth stealing**, each concrete enough to implement, and which
  version of seanmh.com it would suit.
- **What not to take**, and why.

If the reference teaches something general, add a numbered principle under
"Principles carried out of these sites", and a line under "Notes specific to
seanmh.com" if it points at a version. Update "Last surveyed".

## Rules

- Measured values only. If you did not measure it, do not write it; mark it
  "not measured" with the reason.
- Quote copy exactly, in quotes, when the words matter.
- Nothing here is to be copied literally into a version. Record why a choice
  works so it can be argued from, and never copy a site's code, art, or
  assets into the repo.
- Commit `.inspiration` on `main` only when Sean asks.
