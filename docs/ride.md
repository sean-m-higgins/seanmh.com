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

## Next
- From Sean: year, model and one sentence for each piece; a check of titles and alt text.
- Before a deploy: delete `src/pages/frames/` and the stand-ins, make the Pages project, add the version to the router on `main`, and test `/_astro/` and `/art/` through it.
- Try it on a real iPhone and in Safari and Firefox.
