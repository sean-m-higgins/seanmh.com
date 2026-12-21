---
name: make-film
description: Make, revise, re-render or release a film in the from life series on version/i-films (seanmh.com/films/), drawn in code on a canvas or built in Blender. Covers the read order, Sean's approval gates (facts, storyboard, style frames), the frame-index determinism rule, the 20 MiB budget, the self-review contact sheet, and the release wiring to the films wall, Nexus, Casa Higgins and Scroll. Use for any work on a film, a share loop, a poster, a soundtrack, or a storyboard, and whenever Sean shares photos or video for a new film.
---

# Make a film

The films are the most demanding work on the site. The bar, from the brief:
a film someone stops scrolling for, where a viewer cannot tell whether a
person or a program drew it. Every frame good enough to print.

## Read first, in this order

1. `~/SoftLot/MyWebsite/seanmh.com/wiki/Films.md`: the series contract, the
   collection, the grammar, the pipelines, and **Adding a film**. Where it and
   an older prompt disagree, the wiki is newer; ask Sean if it matters.
2. `~/SoftLot/MyWebsite/seanmh.com/prompts/00-shared-brief.md`: the
   inspiration library and what to take from each, this machine's toolchain,
   deliverables, guardrails. Written for films 01–03; still the standing brief.
3. `~/SoftLot/MyWebsite/wt/i-films/README.md`: the module contract, commands,
   and measured budgets per film. These numbers are the evidence for every
   size and speed estimate; quote them rather than guessing.
4. The film's own brief: `prompts/NN-<slug>.md` or `plans/film-<slug>.html`.
5. `.inspiration` entry 1 (Kengo Works' `dew` and `answer`), the hand-drawn
   toolkit, and the principles. Cite the ones a decision echoes.

## The gates

Sean approves each gate before the next starts. Do not skip one, and do not
start drawing at the storyboard stage "to show the idea".

| Gate | What you produce | Where |
|---|---|---|
| 1. Intake | Reference copies only: photos, contact sheets and key frames from video | `wt/i-films/incoming/<slug>/` or `~/SoftLot/MyWebsite/film-refs/<slug>/` |
| 2. Photo log and facts | What every source shows; every fact the film will state, marked confirmed or not | the film's plan or prompt |
| 3. Storyboard | Self-contained HTML: per scene, duration, register, caption or none, anchor position, source files, what moves, a thumbnail sketch | `incoming/` (it shows reference photos, so it stays local) |
| 4. Style frames | Three finished stills, full quality, three different looks, side by side | `renders/` |
| 5. Build | One scene at a time, previewing on the stage | `src/films/<slug>/` |
| 6. Self-review | The contact sheet below, critiqued and fixed | `renders/` |
| 7. Release | Release render, then the wiring below | `public/`, then other branches |

A new film needs a plan first (`write-plan`, as `plans/film-<slug>.html`),
naming the inspiration, decisions, scenes, look, budget and gates.

## Rules that are never traded away

- **A frame is a pure function of its index.** Time comes from `t` and the
  frame; never `Date`, `Math.random` or `requestAnimationFrame`. Check with
  `npm run film:render -- <slug> --hash <frame>,<frame>` on frames from
  several scenes. Blender is not
  bit-exact: compare with PSNR, not hashes (see the sunny notes).
- **Hold the shading, boil the line.** Big shaded areas use `env.still`;
  outlines and lettering use `R`. A moving every-pixel zoom costs the most.
- **Budget: every committed MP4 ≤ 20 MiB** (Pages rejects files over 25).
  CRF 20–22; CRF 26 smears paper tooth. Put colour in masses, never in 1 px
  lines (4:2:0 chroma greys them). A long film uses `--fit` two-pass encoding.
- **Words.** At most 12 real words per film, lowercase, at most four per
  caption. Everything else that looks like writing is `aword` scribble.
- **Shape.** Decide the last frame first; it rhymes with the first. One anchor
  holds its screen position and every cut matches on it.
- **Signature.** The last frame signs itself in hand lettering:
  `<title> · <model name and version> · <year>`, crediting the model that
  actually drew it: you, by your real name and version. The wall's credit
  ("Drawn by", or "Made by" for a Blender portrait) must match.
- **No invented facts.** A fact marked unconfirmed is not drawn.
- **People are hands, silhouettes or simplified figures.** Never a likeness,
  never a face from the photos. Sean appears as hands or socks at most.
- **Sunny is a tripod cat.** Three legs (no right hind leg, the left hind
  near the midline) and a bob tail. He hops. Every pose, every film.
- **Leave out** logos, brand names, signs, plates, house numbers. Tools are
  generic.
- **Reference photos never enter git, a deploy, or a frame.**
- **This machine:** about 24 GB free disk and 16 GB RAM. Pipe frames to
  ffmpeg, never write a whole film's PNGs; delete superseded drafts in
  `renders/`; one headless Chrome at a time. Install nothing without asking.
- Use the `motion-design` skill for timing and easing inside the film.

## Commands (from `wt/i-films`)

```bash
npm run film:preview                                  # stage on :4340, ?film=<slug>&t=<s>
npm run film:render -- <slug> --still 3,12            # stills
npm run film:render -- <slug> --from 10 --to 18       # draft a range
npm run film:render -- <slug> --release               # public/<slug>.mp4, poster, vtt; budget enforced
npm run film:render -- <slug> --loop <scene-id>       # public/<slug>-loop.mp4 + .gif
npm test
```

Blender films run headless:
`/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python src/films/<slug>/film.py -- <flags>`.
Propose Blender at the style-frames gate with a reason; the default is a film
drawn in JavaScript (`.inspiration` principle 5).

## Self-review before showing Sean

Render a contact sheet: one frame from the start, middle and end of every
scene. Look at it, critically, and answer each in writing:

- Does every frame look made by hand, not like SVG, stock vector, or tweened
  shapes?
- Does the anchor hold its position across every cut?
- How many real words are there (≤ 12)? Any caption over four words?
- Does the last frame rhyme with the first? Is the signature legible and
  correct?
- Any likeness, logo, sign, or unconfirmed fact on screen?
- If Sunny is in it: three legs and a bob in every frame?
- Size and bitrate against the budget, and the worst scene's bitrate.

Fix what fails, then show Sean the sheet and your answers.

## Release

Follow **Adding a film** in `wiki/Films.md`, in its order:

1. Release render: `public/<slug>.mp4`, `-poster.webp`, `.vtt` (how-tos),
   `-loop.mp4` and `-loop.gif` (≤ about 8 MB at 720 px).
2. Entry in `src/content/films.ts` and its `slug` union; update the
   hand-written count copy on the collection page.
3. `verify-version`, then push `version/i-films` (Sean confirms) and confirm
   `/films/<slug>/` returns 200. Use the `deploy` skill.
4. Only then the Nexus moon (`version/nexus`, `src/content/versions.ts`) and
   any loop copies (`h-gaudi` `public/film-previews/`, `a-scroll`
   `public/media/`).
5. `sync-docs`: the collection table and "as designed" notes in
   `wiki/Films.md`, measured facts in the branch README, the status in
   `plans/plan.html`, and retire the film's plan.

Report the duration, size, bitrate, scene count, which checks ran, and what
Sean still has to approve.
