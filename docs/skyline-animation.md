# Skyline animation: what moves, and how

Written 2026-12-22 from the finished render of draft 7 (locked by Sean). All numbers
are in `src/assets/skyline/desktop.json` and `phone.json`, in units of `size`
(2880 × 3580 and 1170 × 3100), from the top left. Layer design: `skyline-v4.md`.

## Stacking, back to front (* moves)

sky, lake, river, far, fountain-arc*, fountain-splash*, middle, loop, right-bank,
lake-street, train-2*, lake-street-front, kayak*, riverfront, boat*, taxi-2*,
fire-boat*, sail-1*, sail-2*, taxi-1*, eight*, canoe*, barge*, fire-boat-jets*,
island, band-shadow-{drummer, kicker, windmill, jumper, singer}*, band-drummer*,
band-kit*, band-kicker*, band-windmill*, band-jumper*, band-singer*, bridge-back,
leaf-left-back*, leaf-right-back*, train*, leaf-left*, leaf-right*, bridge-front,
foreground.

## Rules

- `layers`: x, y, w, h of each. Movers may start outside the picture.
- Boats move sideways only. `ways` is the allowed shift from the still, `[left, right]`:

| boat | desktop | phone |
|---|---|---|
| taxi-2 | -321, 159 | -105, 67 |
| fire-boat (with fire-boat-jets) | -408, 281 | -221, 81 |
| sail-1 | -281, 1765 | -86, 842 |
| sail-2 | -1076, 718 | -943, 213 |
| taxi-1 | -576, 1206 | -578, 603 |
| eight | -1358, 167 | -1048, 7 |
| barge | -443, 749 | 0, 345 |
| canoe | -145, 1743 | -122, 383 |

- The tour boat (`boat`) has no range in the data: it must stay beyond z 175.
- The canoe lies under the barge layer: watch the barge's reflection when they pass.
- Band: `band.players` gives each player's `foot` and `joints`. Each player is one flat
  layer; swinging one limb needs extra drawings (`players().draw(pen, { only, turn })`).
  Clip shadows to the `band.deck` ellipse.
- Water: `fountain.arc` and `jets` run from the nozzle to the water.
- Drawbridge: `bridge` has a hinge per leaf. The first train is off the bridge before it opens.
- First train: `track.from`, `track.to`, `carPx`.
- Second train and Wacker cars: the `train2` and `traffic` sheets with their paths.
  Traffic goes directly above `river`. The sheet replaces the `train-2` layer.
- `lights`: `[layer index, corners…]`. `bulbs`: `[layer index, x, y, radius]`. The Daley
  Center's two lit windows are drawn but not in the list.
- Reduced motion or no JavaScript: the still picture.

## Weight (Sean said yes to the 2880 size and quality 54, done 2026-12-22)

| size | layers, trains and cars | still |
|---|---|---|
| desktop 3840 (quality 54) | 2,412 KB | 1,636 KB |
| desktop 2880 | 1,950 KB | 1,046 KB |
| desktop 1920 | 1,113 KB | none (2560: 883 KB, 1600: 435 KB) |
| phone 1560 | 860 KB | 619 KB |
| phone 780 | 364 KB | 205 KB |

Budgets: 2.5 MB desktop, 900 KB phone. Never load a large still AND the layers. The
page must choose the layer size itself (width × pixel density).

## What is built (first pass, 2026-12-22): `src/scripts/skyline/`

One canvas on top of a small still, everything drawn in layer order each frame. `index.ts` loads,
pauses and falls back; `stage.ts` holds the order (one function per layer that moves); then
`trains`, `traffic`, `boats`, `water`. A new mover is one more function in `acts` in `stage.ts`.

- Nothing moves above the fountain, and the layers there are thrown away (only the dusk lays its light
  over that part): anything new that moves higher up must change `top` in `stage.ts`.
- Boats never go backwards (see the second pass). `room` in `boats.ts` is smaller than `ways`, so that
  boats stay clear of the docks and of each other's lanes, and the fire boat's jet of the dock.
- The parked cars are in the foreground layer. Cars in the lane beside them are drawn again on top,
  inside the boxes `PARKED` in `traffic.ts`. Redrawing the skyline may move those boxes.

## The standard for motion

Sean, on the first pass: "Yeah that is good movement! Not too much but its noticeable and a nice touch."
That amount of motion is now the standard. Whatever comes later may replace movement or make it finer;
it may not make the picture as a whole busier.

## Second pass (2026-12-22)

`scripts/pack-skyline.mjs` makes extra assets in `src/assets/skyline/stage/` from what `render-skyline.mjs` drew
(run it after every redraw). It cuts on a grid of 3 units, so pieces at rest lie on whole pixels, as in the still.

- Band: done. `band.ts` turns the limbs that `src/lib/skyline/moving.js` cuts out; one beat of 0.5 s; songs of
  16 to 28 s, rests of 17 to 31 s; the drummer counts in. The still is the first beat of an eight.
- Oars and coach: done. `rowing.ts` draws the crew stroke by stroke with the lens that `moving.js` exports; the still
  is the end of a stroke. They row six strokes, then rest.
- Boats that keep going: done, in `boats.ts`. The lower taxi leaves under the railway bridge at the right and comes
  back from the left; so does the canoe on the desktop (on the phone the island closes its way back: it stays away).
  All others go their way in parts and rest between them while the wake dies away. After about nine minutes they have
  arrived, and begin again only when the footer has been out of sight. All boats are now drawn below `lake-street`.
- Drawbridge: done. `bridge.ts` draws both halves from their measures through the lens of the picture (`moving.js`
  exports both), so they are right at every angle; the layers `leaf-*` are no longer loaded. It opens in the longest
  pause of the first train (86 s, once in about six minutes, first after some 98 s). The cars on it drive off first and none enters
  until it is shut.
- Dusk: done. `dusk.ts` multiplies one half-size sheet of light over the picture; whatever shines is a hole in it with the
  colour of the still. The still's daylight for 62 s, then 85 s down, 80 s night, 85 s up, 95 s day. The part above the
  fountain is kept once in daylight and laid again only while the light changes and that part is in view.
- Gulls: done. `gulls.ts` draws them; they are left out of the foreground that the page loads.
- Weight: done. The page loads only `src/assets/skyline/stage/`: layers that never part are one picture, what is always
  hidden is blank, the data holds only what is used, and there is a size of 1170 for ordinary phones. Pictures now:
  phone 1170 532 KB, phone 1560 720 KB, desktop 2880 1,578 KB, desktop 1920 924 KB, desktop 3840 1,916 KB (KB = 1000
  bytes). `src/assets/skyline/layers/` and the two JSON files beside it are now only the source for the pack step.
- Checked: `npm run check`, build, both timing runs of 170 s without a slow frame, six minutes as a series at both sizes,
  reduced motion, no JavaScript, pause by keyboard. All 44 layers of both views still draw pixel for pixel as locked.
