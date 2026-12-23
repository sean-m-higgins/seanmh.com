# one prompt: progress (working title)

Brief: `~/SoftLot/MyWebsite/seanmh.com/prompts/ai-art-01-electrons.md`. Read it first.

| gate | state |
|---|---|
| 0 science | facts written 2026-12-22 (`science/facts.html`, 42 facts); independently checked 2026-12-22 (`science/check.html`: 17 confirmed, 14 changed, 5 wrong, 2 not checked) |
| 1 storyboard | `storyboard/storyboard.html`, approved by Sean 2026-12-22 ("happy with initial direction"), with the opening line and the first word `watch.` |
| 2 three style frames | done; **Sean picked THE PLATE, 2026-12-22** ("Out of those three I like The plate look the most") |
| 3 the heart (beats 4–6) | done; **Sean 2026-12-23: "I think its good as is"**. Locked: do not change it |
| 4 whole film | started 2026-12-23: beats 1–3 and 7–10 in draft around the locked heart |
| 5 release | 4K master, small video and penthouse made 2026-12-23; see the end |

## Gate 2 working notes
- Physics done: `src/lattice.py` (silicon's own pattern), `src/wave.py` (the wave and one phosphorus ion).
  `cd film/src; OMP_NUM_THREADS=1 python3 wave.py run main .02 .2 76.8 51.2 1 <outdir>` takes 100 s.
- Shot: simulation frames 66 to 137 (t = 11 to 23 fs, 1/6 fs per film frame).
- Looks: `src/looks.c` (drawing), `src/looks.py` (colour, stills, MP4).

- Shot data packed in `frames/wave_shot.npz` (from `src/wave_test.py <dir of runs> <out>`, which also prints the checks).
- `LOOKS_THREADS=2 python3 looks.py ../frames/wave_shot.npz still <plate|engraving|mist> 62 3840 out.png`; same with `film <look> out.mp4`.
- All pictures: `sh src/render_looks.sh` (about 14 min, two threads). Page: `python3 src/page.py`. All done.
- 1080p seconds per frame, two threads: plate 1.2, engraving 2.4, mist 6.8. At 4K: 4.6, 6.3, 31.
- 3 s test at CRF 18: 6.5, 4.5, 2.5 MB. Squeezed to the web limit (1.74 Mbit/s): mist and engraving hold, plate breaks up.
- Maker's advice: mist. Plate is the weakest.

## Plate notes (gate 3, steps A to C; nothing animated beyond beat 5 until Sean has seen `frames/plate.html`)
- `src/emulsion.c` + `src/plate.py`: a scene gives an exposure map (chance, heat, gold); one fixed emulsion turns it into grains.
  `src/emulsion.glsl` + `src/plate.js`: the same emulsion in the browser. Still: `python3 plate.py still 5 74 3840 out.png` (5 s).
- Step A result: ship the smooth exposure film (1280 wide, H.264, CRF 23, about 18 MiB for 92 s of the densest scene) and develop grains
  in the browser. Fallback: H.264 with fixed grain at 1.74 Mbit/s; because grains no longer reshuffle it holds.
- Data for 5 s of beat 5: `frames/wave_5s.npz`.

- Steps A to C done 2026-12-22. Page: `frames/plate.html` (`python3 plate_page.py media` 3 min, then `page`). `?plain` shows the fallback.
- Beat 4: `python3 beat4.py ../frames/beat4.npz`. Beat 6: `python3 beat6.py ../frames/beat6.npz`. Browser check: `src/check_plate.mjs`.
- Rule: a crowd = countable trails (width, bright knot at the end); one electron = a cloud with silicon's weave. Warm = the same grains, toned copper.
- (Round 2 shader figures are out of date, and its "24 fps held" counted decoded frames, not drawn ones. See round 3.)

## Round 3, 2026-12-23: the first plate's look on fixed grains. Page `frames/plate.html` (old one: `plate_v1.html`)
- Grains: one to a cell of 0.889 u, radius 0.43 to 1.7 u (mostly small, few large), own brightness, light ADDED where they overlap, plus a near and a far glow,
  then one tone curve. No rim. Beat 5: view 27 nm, contrast raised (density ^1.7, weave ^1.5), field untouched. Film frame 80 = the moment of `plate.png`.
- Browser: grains are worked out once per canvas size (17 exposure steps per pixel), then only looked up. 4 to 7 ms at 2880 px.
  The video element must lie OVER the canvas, nearly transparent: detached or covered, Chrome showed only 18 new pictures a second.
- Beat 4: three sheets at three depths (light and softness are a choice). `beat4.npz` now holds 192 film frames; frame 96 is the still with 120 in the gap.
- Beat 6: camera over the plane (`VIEWS` in beat6.py, "back" chosen); the two sides placed point-symmetric, their distance is a choice.
- Web size, 5 s, 1280 wide: wave CRF 26 0.57 MiB; gate CRF 26 2.7 MiB. Trails cost 4 to 5 times the wave. Scenes 3, 4, 6 are 27 s:
  about 14 MiB at CRF 26, 11.5 at CRF 29, so 20 MiB for the film is tight. Way out: send electron paths as data, about 0.22 Mbit/s (packed size measured; player not built).
- Make: `plate_page.py media` (stills), `film 5 26`, `film 4 26` (2 to 5 min each), `page`. `plate_beat5.mp4` is still the round 2 version.

## Open questions for Sean
- None. Answered 2026-12-22: the prompt is Sean's own, reworded; the film is its answer.
  The proposed line is in the brief; Sean sees it again with the storyboard.

## Folders
`science/` facts and small simulations · `storyboard/` · `frames/` test pictures · `src/` film code

## Sean's choice (2026-12-23)
The FIRST plate, `frames/plate.png`, is the reference for the whole film: "maybe I like the plate
before style, it looks like there is more depth and texture there." Keep the fixed grains and the
browser grain, but with that picture's soft clumps in several sizes, dim layer beneath, wide range
from deep blue to near white, and loose sparks at the edges. The weave must not dominate.

## Decisions (2026-12-23, after round 3)
- Where it goes (Sean): the film hangs on the TOP floor (PH); every other piece moves down one floor. Only when the film is finished.
- How it plays: drawn live in the page (small smooth video plus electron paths, grain and trails made in the browser). An ordinary
  video of the whole film is made too: 4K master for Sean, a small one as the fallback. Sean heard this plan and said "Okay".
- Sean on round 3: "I mostly like what I see". What was missing was not said. Lead's list: gate trails easier to follow; the flip's far side
  must not look like a cut-out tile.

## Round 4, 2026-12-23: beats 4 to 6 as one sequence. Page `frames/heart.html` (nothing after this until Sean has seen it)
- 816 frames, 24 a second: gate 0-239, wave 240-623, flip 624-815. A picture depends only on its frame number.
- Make (from `src/`): `heart_data.py <main.npz of wave.py> ../frames/heart.npz` (20 s) -> `heart.py pack ../frames/heart.json` -> `heart_page.py`.
  Fallback film: `sh heart_fallback.sh <scratch dir>` (about 10 min). One picture: `heart.py still <frame> <width> <png>`.
  `main.npz` (338 MB, not kept in the repo): `wave.py run main .02 .2 76.8 51.2 1 <dir>`, 100 s.
- `heart.py params(n)` is the one place for timing, camera and loudness; the browser gets the same table. After any change: pack, page, fallback.
- `heart.js`: base + paths into an exposure (at most 1920 wide), two blurs, then the fixed grains. No video in it at all, so nothing to keep in step.
- Gate: time runs 4.6 fs a frame, then 1.25, then almost stops; a crossing lasts about 1.5 s on screen. Top sheet loud, two lower sheets quiet, crowd beside the gap dimmed.
- Join in: DIVE after one electron (idea C). Dropped: A others just fade (flat), B all swell together (whites out). Join out: the wave gathers to a point, then we rise.
- Camera rule: silicon's pattern may not move more than about half its spacing in a frame, or it shimmers; `weave(n)` softens it when the camera moves or is close.
- Flip: time up to 34 fs a frame; memory 2.6 frames, so the crowd melts into light. Each electron keeps a small fixed shift (2 to 3 nm), which dissolves the hard edges.
- Sizes: data for 34 s 0.9 MiB; page 1.2 MiB; fallback see `frames/heart_fallback.mp4`.

## Round 5, whole film
- **Package A, 2026-12-23: stills made, waiting for the lead's answer before any motion.** Sheet of all ten: `frames/film_sheet.png`; single stills: `frames/film_stills/01..10.png`; other views tried: `frames/film_tries.png` (some at an earlier brightness).
- Source: `src/film.py` (one exposure function per scene, heart's emulsion, camera model and pen; heart files not touched). `python3 film.py still <scene> <view> 1920 out.png`; `SS=1` in front = quick draft. Chosen views are in `PICK`.
- Scene 1: under each letter its real 8-bit code, below that made-up model numbers. 2: 13 copper layers, pitch x1.45 each from 36 nm. 3: random walk out of the low cell. 7: rows of gates that wait for each other. 8: 256 x 256 grid, numbers enter one step later per row, 8 x 8 bit products inside a cell. 9: same law one scale up, work spreads from the middle along right-angled wires. 10: scores of all words as lines on the plate; the strongest one is the cursor.
- **Packages A (rework), B, C, D, 2026-12-23: the whole film runs as one page, `frames/film.html`** (1.25 MiB with all data, plus `film_poster.jpg` 0.6 MB). Waiting for the lead, then the critic, then Sean.
- Source: `src/film.js` (seven scenes, all WebGL, data made from fixed seeds at load), `src/film_page.py` builds the page: `python3 film_page.py`. `heart.js` is not edited; the builder hands out its drawing tools at build time. `src/film.py` made the package A stills and is now only a reference.
- Sheets: `frames/film_contact.png` (every 46th frame), `frames/film_joins.png` (8 joins, 5 frames a second; rows 10-1, 1-2, 2-3, 3-4, 6-7, 7-8, 8-9, 9-10), `frames/film_tries2.png` (reworked 2, 7, 10 with the rejected ones).
- Joins: 3-4 and 6-7 pass through near darkness, because the locked heart starts and ends dark. The others are dissolves inside a moving camera, 10-1 shares one cursor.
- Measured at 2880 px on this Mac: median 6 to 12 ms a frame, worst about 20; page draws 24 a second. Seeking gives the same bytes. 12 heart frames equal to the locked page, byte for byte.
- Flashing (own test, 64 x 36 cells, change of 10 % of full light): most of the picture above 3 a second at once is 25 % in the locked heart (frame 1396) and 15 % outside it. Not a certified test; run a real one before publishing.
- Scene 8 flicker came from the camera, not from the clock: keep rise and pan even, and soften cells while they move fast (`soft`).

### Where the pictures bend the science (for the critic)
- Everywhere: electrons have no colour; far fewer are drawn than exist; time and size scales change from scene to scene.
- 1: the codes under the letters are real 8-bit codes; the model numbers below them are made up.
- Board: invented, parts simplified. We enter the chip through its top; most chips sit face down, with the solder bumps hidden underneath. Pulses are far longer and slower than real ones.
- 2: wiring is invented, 13 layers at a pitch of 1.45x each from 36 nm; the shaft is opened so one can see down; the changes are slowed and spread for the eye. Bright parts are the changing voltage, not electrons racing.
- 3: one drawn electron stands for ten or more; the wire stirs more than it would; spill, sensing and refill are squeezed in time; neighbour cells are simplified. At the end the change in the wire has a much clearer edge than it would.
- 7: gate shapes are plain boxes; only the electron-carrying transistors are drawn, the hole-carrying half is left out; heat is brighter than it would be; two rows running into one stands for "two numbers become one", not for a real adder's layout.
- 8: 256 x 256 grid with made-up numbers; far off, cells are drawn as averages.
- 9: floor plan, memory stacks and the spreading of work are invented, no product.
- 10: scores are made up; the choice is drawn as one line rising, really it is a calculation.

## Round 6, the circuit board
- **Sean on the full draft:** "I think most of it looks really good, only comment is about the highest level view, or the view immediately after the prompt: could it show a circuit board level (keeping current style and everything) and zoom in from there?" Nothing said about the dark joins 3-4 and 6-7, so the heart stays locked.
- What Sean saw is kept untouched in `frames/film_v1/` (page, poster, source).
- Stills passed by the lead (`frames/film_tries3.png`). **Motion built, 2026-12-23; waiting for the lead, then Sean:** `frames/film.html`, now 2328 frames, 97 s. Sheets: `film_board.png` (board stretch, 10 a second), `film_joins.png` (10 rows: 10-1, 1-board, board-2, 2-3, 3 turning, 3-4, 6-7, 7-8, 8-9, 9-10), `film_contact.png`.
- In `src/film.js`: 120 frames put in (`IN`); all later scenes still count their frames without them. `board()` in mm, laid out by rule from a fixed seed; `db`, `ab`, `lb` = its camera; `up` = seven broader copper layers above the fall's thirteen, gone before the fall proper; `s3t()` = end of scene 3, camera `c3`.
- Camera rule: the way to the chip shrinks in every frame. Dive about 0.12 (log) a frame, slower at the chip's face. Fast parts lose fine detail towards the edges (`go`), the middle stays sharp.
- Flashing, same test: board stretch 16 %, scene 3 15 %, heart 25 % (frame 1516).
- The page's start-up speed test now takes the best of three; one hiccup could shrink the picture.

## Release pieces, 2026-12-23 (from `film/`)
- Sean on the version with the board: "It feels better and this is a good checkpoint, we can always adapt and come back". Copy: `frames/film_v2/`.
- 4K master: `node src/render_film.mjs frames/one-prompt-4k.mp4 0 2328 260` (1 min; HEVC, 3840 x 2160, 97 s, 3.0 GB, only on Sean's Mac).
- Site: `src/film_site.py` writes `src/lib/film/one-prompt.{js,json}` of the site.
- Small video, 18 MiB: master to 1280 x 720 (`scale=1280:720:flags=area`), then x264 in two passes: `-preset medium -b:v 1550k -maxrate 5000k -bufsize 8000k -x264-params aq-mode=3:aq-strength=0.7:chroma-qp-offset=-4:psy-rd=0.6,0`.
- Flash test: `src/flash.py <video>`. Areas that flash together: at most one flash a second (limit 3). Points on their own, from moving trails: up to 59 % of a field, 27.4 s. Our own reading of WCAG 2.3.1, not a certified tool; red flashes not tested.

## Next
1. Independent critic (beauty and science). 2. Safari, Firefox, a real phone. 3. A certified flash test, if one can be had.
