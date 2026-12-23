# one prompt: progress (working title)

Brief: `~/SoftLot/MyWebsite/seanmh.com/prompts/ai-art-01-electrons.md`. Read it first.

| gate | state |
|---|---|
| 0 science | facts written 2026-12-22 (`science/facts.html`, 42 facts); independently checked 2026-12-22 (`science/check.html`: 17 confirmed, 14 changed, 5 wrong, 2 not checked) |
| 1 storyboard | `storyboard/storyboard.html`, approved by Sean 2026-12-22 ("happy with initial direction"), with the opening line and the first word `watch.` |
| 2 three style frames | done; **Sean picked THE PLATE, 2026-12-22** ("Out of those three I like The plate look the most") |
| 3 the heart (beats 4–6) | started 2026-12-22, in the plate look; first the grain at web size |
| 4 whole film | not started |
| 5 release | not started |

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
- Shader costs 16 to 37 ms a frame on this M1 at 1638 to 2880 px, so `plate_page.py` lowers the canvas until a frame is under 18 ms.

## Next
1. Sean looks at `frames/plate.html`. Do not animate beats 4 to 6 before that.
2. Then: a cheaper shader; measure the web size of moving trails (not known yet); a stronger composition for beat 6; the move from trails to cloud.

## Open questions for Sean
- None. Answered 2026-12-22: the prompt is Sean's own, reworded; the film is its answer.
  The proposed line is in the brief; Sean sees it again with the storyboard.

## Folders
`science/` facts and small simulations · `storyboard/` · `frames/` test pictures · `src/` film code

## Waiting for Sean (2026-12-22, late)
`frames/plate.html` is shown. Lead's view: the gate is the strongest; the flip needs a
better composition before animation; the new wave shows more weave and fewer loose grains
than `plate.png`, the version Sean picked (`frames/plate_before_after.png`: picked on top,
new below). Sean decides whether to go back towards the picked grain.
