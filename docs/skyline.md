# The skyline: brief for version 3

Sean approved the ink drawing on 2026-12-22 ("fantastic") and asked for this
round. Keep the hand, palette, light, sky and river he likes.

## The idea

A Chicago of favourites. The true view east from Wolf Point does not contain
Willis Tower, so instead of one odd guest, the picture openly gathers many
towers from all over the city. It is a portrait of Chicago, not a survey.
Each tower is true to itself; only its place is borrowed.

## What Sean asked for

1. Add: Trump Tower, One Chicago, the Vista Tower (now St. Regis Chicago), 77
   West Wacker, One Bennett Park, the new 400 Lake Shore Drive north tower.
2. Add several more that this view would not normally hold: 311 South Wacker,
   Two Prudential Plaza, Lake Point Tower, the Jewelers Building (35 East
   Wacker), 110 North Wacker, the Palmolive Building.
3. Keep mostly what is there, but extend the picture downward so a visitor can
   scroll a little further down the river. The Merchandise Mart is the last
   building in view, in the bottom left corner.
4. More detail and cleaner drawing on the skyscrapers, Marina City above all.
   They already look great from a distance; they must also hold up close.
5. No signs, names or logos on any building.

## Starting facts (verify against photographs)

- Trump: 423 m with spire, roof about 357 m; steel-blue glass, rounded ends,
  setbacks at the heights of Wrigley, Marina City and the former IBM building.
- One Chicago: 296 m and 175 m pair; strong sharp verticals, Deco bones.
- Vista / St. Regis: about 365 m; three joined stems of stacked, alternately
  flaring and tapering frustums, blue-green glass in graded bands, one open
  blow-through floor near the top.
- 77 West Wacker: about 204 m; white granite pilasters and pediments over
  silvery reflective glass.
- One Bennett Park: about 255 m; pale stone, slim, setbacks to a Deco crown.
- 400 Lake Shore: 261 m, 72 floors, stepped terraces, faceted bay-window glass,
  26 m crown (https://www.som.com/news/400-lake-shore-drive-tops-out/).

## Shared rules

- Follow `docs/design.md`. References are for looking, never traced or shipped.
  They go in `incoming/skyline/`.
- A tower is `make(x, z) -> { name, parts, box }` in metres, like the ones in
  `landmarks.js`. Reuse `core.js`, `massing.js`, `facades.js`; if a shared
  helper needs a change, ask its owner in your report or keep a local version.
- The final master is about 3840 px wide: 1.33 times the size of version 2.
- Line hierarchy: silhouette strongest, then edges and setbacks, then floors,
  then mullions. When detail falls below about 3 px, merge it into tone. Never
  let fine lines beat against the pixel grid.
- Curves are curves at 200%. No jagged ends, broken bands, gaps, or parts that
  float.

## Files and owners this round

| File | Owner |
|---|---|
| `scene.js`, `core.js`, `massing.js`, `facades.js`, `river.js`, `roofs.js`, `street.js`, `sunny.js`, `city.js`, `mart.js`, render script, `Skyline.astro`, `src/assets/skyline/` | composition |
| `marina.js`, `landmarks.js` | existing towers |
| `towers-north.js` | Trump, One Chicago, One Bennett, 400 Lake Shore, Lake Point, Palmolive |
| `towers-south.js` | Vista, 77 West Wacker, 311 South Wacker, Two Prudential, Jewelers, 110 North Wacker |

Each tower file exports `studies = { name: [make, distance, height] }`, and
`node scripts/render-skyline.mjs --study <name> [--w 900 --h 1300]` draws it
alone. Everything is bundled together, so save only code that parses.
