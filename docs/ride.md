# The ride: state

Built 2026-12-22. `src/pages/index.astro` joins doors, floors, shaft and skyline. Not committed, not deployed.

## How it fits together
- `src/lib/floors/pieces.mjs` is the one list. Numbers, dial, links and shafts follow from it.
- Add a piece: `node scripts/add-art.mjs <original> <slug>`, then one entry in the list. It borrows a window of the same kind until `node src/lib/floors/render.mjs --only <slug>` draws its own, lit by its picture. Numbers are drawn up to 12.
- `src/scripts/ride.ts`: doors, needle, riding to a floor, levelling. `viewer.ts`: full size, fetched only when asked.
- `html[data-ride]` = there is a ride (not with reduced motion); `data-inside` = past the doors. Without JavaScript it is the same page to scroll through.
- Shaft, light and glass move by CSS scroll timelines. Keep `animation-*` as longhands: the build breaks the shorthand. Test a build, not dev.

## Decisions
- The top floor is always PH (Sean, 2026-12-23), whatever its number would be; the skyline is 1. When a new piece goes on top it becomes PH and the old penthouse gets its number. So the header shows only the current floor, not "of how many".
- Ink flow in the Chicago window, Bauhaus study in steel and glass, Ember field in the dark light court: light to dark, then the city.
- Full-size file: AVIF q82, because lower settings smooth the paper grain. In the page: q70, 2560 wide at most.
- Contact links on a small enamel plate in the sky: the same contrast by day and at dusk.
- The car levels only in the direction of travel.
- The film *One prompt* hangs in the penthouse (Sean, 2026-12-23), in the dark light court; the others moved down one. `film: true` in the list. `src/scripts/film.ts` draws it live over its still picture, starts once the doors are open, rests out of sight, and paints its reflection. No WebGL 2: `src/assets/film/one-prompt.mp4`. Reduced motion or data saver: the still, with Play.
- After any change to the film (`film/src/`): `film_page.py`, `film_site.py`, `render_film.mjs` (4K master, not in git), `flash.py` on the master, then the small video (under 20 MiB; command in `film/PROGRESS.md`).
- *Winter on the Monument Grounds*, after Avercamp, hangs right under the penthouse (Sean, 2026-12-23). A title of two lines with a sentence is set smaller (`.long`).
- Way back to the Nexus (Sean asked, 2026-12-23): `NexusButton.astro`, a call button with a small universe under glass. Always in the top right corner: large on the marble by the doors, small in the header. Pressed, its dark (`#05060e`, the Nexus background) opens over the page. A plain link without JavaScript or with reduced motion.

## Next
- From Sean: year, model and one sentence for each piece; a check of titles and alt text.
- Live since 2026-12-23: Pages project `seanmh-ai-art`, routed by the Worker on `main`. The drawing test pages (`/frames/`) were removed; they are in git at `cbeddb8`.
- Try it on a real iPhone and in Safari and Firefox.
