# The skyline: brief for version 4 (Sean, 2026-12-22)

Sean likes version 3 ("this is looking great"). Keep the hand, palette, light,
sky and everything not named here. `docs/skyline.md` still holds the shared
rules: metres, line hierarchy, no signs or names, photographs for looking only.
Version 3 pictures and source are saved in `artifacts/skyline/round3/`.

## The place

The real confluence, seen from the west bank looking east. The main river runs
away from us to the lake. The North Branch leaves to the LEFT, the South Branch
to the RIGHT. So the water makes a T, and the very bottom of the picture is
water from edge to edge, except for Sunny's wall.

## What Sean asked for

1. **Left point = Wolf Point.** Salesforce Tower with Wolf Point East and Wolf
   Point West form the point where the river turns left.
2. **Merchandise Mart stays**, moved up (further away) behind Wolf Point, still
   easy to recognise. Remove filler near it where needed.
3. **Right side: the river turns right too.** All water along the very bottom.
   The page may grow taller to fit this well.
4. **Sunny stays on his wall**, at the bottom right.
5. **A second 'L' line on the right side**, "running north and south as in real
   life". On screen that is up and down: away from us, across the right arm of
   the river and into the city, as the Lake Street line really does. The first
   train still crosses left to right. Two trains, separate movers, separate
   timing later.
6. **333 West Wacker (curved green tower) stands on the right point**, its curve
   facing the fork. Make room for more towers on the right side overall.
7. **Aqua Tower** moves to the right, near Vista.
8. **Crain (the diamond top)** moves to the right side.
9. **400 Lake Shore Drive**: the drawing is good, but it must not look as if it
   stands in the river. Put it clearly on land with nearer buildings hiding its
   lower part; only the upper part shows.
10. **Last, after all of the above: the filler.** Keep the fun roofs (the
    basketball court above all, gardens, laundry, greenhouse, water towers) but
    move most of them to the left side, where there are fewer towers. Improve
    the filler buildings while doing it.

Everything else Sean asked for before still holds: Trump (no signage), One
Chicago, Vista, 77 West Wacker, One Bennett, Marina City and Willis all visible
with clear crowns, on desktop and on phone.

## The scroll (Sean, after seeing the first v4 blocking)

"You are closer ... but that version loses the scrolling effect. I liked the
previous version more in that way." So: places from version 4, scroll from
version 3. The page is taller than version 3, the ground falls away and comes
nearer as you scroll, and each screenful has something of its own: skyline,
then the two points, then the fork from above with Sunny. Never a screen of
empty water.

## Approved scroll, and the right side (Sean, 2026-12-22)

The scroll draft (`artifacts/skyline/v4-scroll-desktop-draft1.png`) is approved.
Changes asked for:

- 77 West Wacker stands behind 333, on Wacker as in real life; being partly
  hidden is fine.
- 333 is wider and truly curves with the street.
- Wacker Drive runs between 333 and the riverwalk, on the right bank only, and
  will get animated cars. No such road on the left.
- The second 'L' comes out of the very bottom exactly as in the draft, then
  disappears behind 333. No track further up the page.

## Draft 2 feedback (Sean, 2026-12-22)

Draft 2 (`artifacts/skyline/v4-draft2-desktop.png`) was "great improvements".

- UNCHANGED: the curved green building (333) and the train tracks.
- 77 West Wacker: a good chunk shorter, so the towers behind it have room, and
  slightly further right. Keep its detail and glass.
- Carbide & Carbon: moves right, onto land. It looked as if it stood in the river.
- New: the renovated Thompson Center (Google; no signage) in place of the filler
  blocks and small road right of the tracks. File `thompson.js`.

## Thompson Center: its plot (measured in the blocking, 2026-12-22)

New file `src/lib/skyline/thompson.js`, export `thompson(x, z, turn)`, returning
`{ name: "thompson", parts, box }` like the other towers. The file holds
`thompson = null` now, so a plain block stands there; overwrite it. No signs.

Metres: x to the right, y up, z away from us. The camera is at x 55 (phone 62), z -200.

| | desktop | phone |
|---|---|---|
| centre x, z | 185, 253 | 170.5, 285.5 |
| plot x | 147 to 223 | 132.5 to 208.5 |
| plot z (front to back) | 215 to 291 | 247.5 to 323.5 |
| height | 94 | 94 |
| turn passed in (radians) | 0.27 | 0.22 |
| front seen, x | 147 to 194 (62 %) | 132.5 to 166 (44 %) |
| picture units per metre at the front | 7.7 | 3.9 |
| front, left corner in the picture: foot, top | 2492,2198 and 2492,1453 | 1032,1803 and 1032,1428 |

- `turn` uses the same `frame` as `towers-south.js`: the local direction (0, -1)
  then points at the camera. The round, sloping corner belongs on that side,
  and its middle should lie left of centre, near x 172 (phone 152), because the
  right part of the plot is outside the picture.
- Whatever the turn, stay inside the plot. The tracks end 7.5 m left of it.
- 333 West Wacker covers nothing of the front and most of the left side: a strip of that
  side about 30 units wide (phone 17) shows beside it. The tracks cover none
  of the building. The whole foot of the front that is in the picture is visible.
- We look down on the roof (the ground is 45 m lower here, phone 37 m), so
  the roof and the cut-off drum of the atrium show well. Keep the highest point
  at 94 m or less: Crain and Jewelers begin just above it.
- The front lies wholly in the shadow of 333. Use a weak `shadow` (about 0.3)
  in the wall spec, or the glass goes dark.
- In front: a brick path, beds, cafe tables, lawns, trees and market stalls,
  from z 128 to the front. These belong to the composition.

## Draft 4 feedback (Sean, 2026-12-22)

Draft 4 (`artifacts/skyline/v4-draft4-desktop.png`), with the Thompson Center:
"That is great! I can now see Wacker stretch to the Lake."

- Merchandise Mart turns so its long side runs along the river, taking the place
  of some filler blocks below it. The basketball court stays.
- The bridge with the first train moves lower on the page.
- One new bridge at the very top, at the end of the river before Lake Michigan.
- The other bridges are spread out between those two.

## Draft 5 feedback (Sean, 2026-12-22)

Draft 5 (`artifacts/skyline/v4-draft5-desktop.png`): "I am really loving how this
is turning out!" Everything not named here stays, above all the Merchandise
Mart: "I like how Merchandise Mart looks right now so only update building space
below the train and around the salesforce tower."

- LEFT, below the train bridge and around Salesforce Tower: take out some filler
  and put in 860-880 Lake Shore Drive (Mies van der Rohe), the Monadnock
  Building and the Harold Washington Library Center. File `classics.js`.
- The two filler buildings with the basketball court and its neighbour (laundry)
  move across the river to the bottom right: immediately above the road, right of
  the second 'L' tracks.
- Immediately above those, below the Thompson Center: the plaza becomes Daley
  Plaza, with the Daley Center at the far right (it may be cut off by the page
  edge) and the Picasso statue. File `daley.js`.
- As always: no signs, names or inscriptions.

## Plots for the draft 6 buildings (second arrangement, 2026-12-22)

The real drawings stand in the picture: `classics.js` gives `miesSlab`, `library`
and `monadnock` as `make(x, z, turn, { floors, k, ... })` (turn in radians; in
`scene.js` they go through `classic(make, degrees, options)`), `daley.js` gives
`daleyCenter` and `picasso` as `make(x, z, o)`. `k` shrinks plan and height
together; the storeys keep their true height, so there are fewer of them.
No signs, names or inscriptions.

Metres: x to the right, y up, z away from us; x, z is the centre of the plot.
The camera is at x 55 (phone 62), y 92, z -200, and the ground at these plots
lies 50 to 70 m lower (phone 70 to 105), so we look down on these roofs.

| Building | view | x, z | turn | width x depth | height | options | visible |
|---|---|---|---|---|---|---|---|
| `mies860` | desktop | -71.8, 161.5 | 0 | 14.2 x 23.7 | 61 | `k .74, floors 26, along 1` | whole: narrow front, long right side, roof |
| `mies880` | desktop | -65.5, 187.8 | 0 | 23.7 x 14.2 | 61 | `k .74, floors 26` | long front (left part behind 860), right end, roof |
| `library` | desktop | -95.5, 118.5 | -31 | 29.9 x 21.3 | 24 + ornaments | `k .52, floors 8, bays 3 x 2, crests .42` | whole: long front, left end, green roof |
| `monadnock` | desktop | -130, 123 | -10 | 14.4 x 29.4 | 54 | `k .7, floors 20, length 42` | a strip of the narrow front, the whole rippling long wall, roof |
| `daleyCenter` | desktop | 196, 181 | 0 | 40 x 20 | 38 | none | left end, a little of the front, roof |
| `picasso` | desktop | 162, 188 | own | step 12.8 x 8.3 | 12.5 | none | whole |
| `mies860` | phone | -47.5, 201 | 0 | 12.7 x 21.1 | 55 | `k .66, along 1` | whole |
| `library` | phone | -71, 129 | -38 | 24.2 x 17.2 | 19 + ornaments | `k .42, floors 8, bays 3 x 2, crests .4` | long front and roof whole, left end cut by the page edge |
| `daleyCenter` | phone | 175, 216 | 0 | 40 x 20 | 38 | none | left end, a sliver of the front |
| `picasso` | phone | 142, 211 | own | step 12.8 x 8.3 | 12.5 | none | whole |

There is no Monadnock and no second Mies slab on the phone.

Foot and top of the front in picture units (`sx, sy`, left and right corner):

| Building | foot | top |
|---|---|---|
| mies860 | 568,2545 and 690,2551 | 568,2002 and 690,2006 |
| mies880 | 674,2379 and 863,2386 | 674,1878 and 863,1883 |
| library | 153,2751 and 466,2687 | 153,2509 and 466,2455 |
| monadnock | -118,2707 and 28,2702 | -118,2176 and 28,2172 |
| mies860, phone | 240,2081 and 295,2083 | 240,1842 and 295,1844 |
| library, phone | 11,2347 and 138,2306 | 11,2243 and 138,2206 |

- The roof box of `mies880` ends just under the viaduct: do not make it taller or
  move it back. Nothing covers the Mart, the train or the viaduct.
- The library hides only the foot of Salesforce's lobby. Quay, steps and
  riverwalk stay in front of it, and no tree stands before its doors (`hidesLibrary`).
- Light: no neighbour's shadow falls on the library or Monadnock (`CLEAR`), and the
  library has a sun of its own (`SUNS`), or its long front would be in shade.
- Between the library, Salesforce and the Mies pair: a paved square (`square`), since
  draft 7 with the farmers market.
- Between the Mies slabs and the viaduct: two small gardens, trees, a path.
- Plaza: the paving runs up to the Thompson Center, with two low planters before
  the hall. No flagpoles. People and trees keep clear of the Picasso's outline
  and of the foot of the Daley Center (`onArt` and `outside` in `scene.js`).
- No neighbour's shadow falls on the Daley Center's roof (`CLEAR` in `scene.js`):
  it turned the rust teal.

## Draft 6 feedback (Sean, 2026-12-22)

Draft 6 (`artifacts/skyline/v4-draft6-desktop.png`): "That's a great next step! We
are getting much closer." No building moves. Everything not named stays.

- Sunny's wall, bottom right: an ivy-covered brick wall. Sunny himself does not
  change. File `ivy.js`.
- Bottom left, in the river: the floating garden with walkway and trees goes. In
  its place a large round concrete platform, like an island, with a punk band
  playing: five people and their instruments, and not much more room than that.
  File `band.js`.
- A Chicago fire boat and a couple of sailboats. File `boats.js`.
- The fountain that shoots its water across the river (the real Centennial
  Fountain): on the LEFT bank, shooting to the RIGHT, between the furthest bridge
  and the next one below it. File `fountain.js`.
- The open plaza near Salesforce Tower: a farmers market. File `market.js`.
- As always: no names, logos or lettering, also not on boats, drums, amps, stalls.

## Places for draft 7 (measured in the picture, 2026-12-22)

Metres as before; the water lies at y = -7 (`WATER`), and in the near reach the whole
ground is 70 m lower (phone 105). `scene.js` calls the drawings as they stand in the files.

| What | desktop | phone | call |
|---|---|---|---|
| Island and band, x, z | -66.5, 46 (size 3.85, radius 12.5) | -14, 18 (size 4.1, radius 13.3) | `band(x, z, { size })` |
| Fire boat, x, z, way | 15, 105, right | 23, 101, right | `fireBoat(..., { jets: false })`, `fireJets` |
| Dinghy | -41, 88, right | -38, 88, right | `sailboat(..., { rig: "dinghy" })` |
| Sloop | 55, 76, left | 66, 78, left | `sailboat` |
| Fountain, z | 1430, left quay | 1430 | `fountainBase`, `fountainArc`, `fountainSplash` |
| Ivy | on Sunny's wall | same | `ivyWall(ctx, v.sunny, W, H)`, after Sunny |

**Boat routes.** Every boat keeps to its own lane (z, the depth) and moves along x only,
so no two boats meet: the lanes, with hulls, oars, coach and jets, do not overlap. The
range is for the boat's middle (its x in `VIEWS`). It keeps the whole boat clear of the
quays and their moored boats, of the island and the rowing boat tied to it, and of the
pavement and piers of the second 'L'. "Edge": it may come in from outside the picture.
Wakes are not counted.

| Boat | desktop z | desktop x | phone z | phone x |
|---|---|---|---|---|
| taxi, left | 160 | -25 to 30 | 158 | -14 to 22 |
| fire boat with jets, right | 105 | -25 to 42 | 101 | -16 to 37 |
| dinghy, right | 88 | -68 to 118 | 88 | -53 to 102 |
| sloop, left | 76 | -40 to 115 | 78 | edge to 99 |
| taxi, right | 67 | -37 to 112 | 67 | edge to 96 |
| rowing eight with coach, left | 57 | -37 to 87 | 56 | edge to 71 |
| tug and barge, right | 46 | -9 to 83 | 41 | 42 to 89 |
| canoe, right | 27 | -43 to 93 | 9 | 9 to 70 |

- On desktop the island (z 33.5 to 58.5) lies in the lanes of the barge and the eight.
  The sloop and the right-hand taxi are behind it, and stop short of it so that they
  never pass behind the players' heads.
- On phone the island (z 5 to 31) lies in the canoe's lane. The barge passes close
  behind it, so it starts to the right, where it stands in the still.
- The canoe, and the desktop barge, end before they go behind Sunny's wall.
- The tour boat (x -2, phone 6) moves in depth: it stays beyond z 175, clear of the
  left-hand taxi. The kayak (z 440) has the reach behind the Lake Street bridge alone.

**Farmers market** (`market.js`). `market(areas)` gets the open paving as a list of
`[x0, x1, z0, z1]` (`market` in `VIEWS`) and returns a list of items
`{ name: "market", box: [x0, x1, z0, z1], parts: [part with draw(pen)] }`, one item per
stall or group, so that trees, people and buildings sort themselves around them.

| Area | x | z | seen as |
|---|---|---|---|
| desktop, square behind the library | -93 to -81 | 151 to 169 | the left edge is behind the library |
| desktop, before the Mies pair | -88 to -67 | 128 to 147 | the main area, wholly in view; left edge behind the library |
| desktop, east of the Mies pair | -62 to -56 | 162 to 178 | a single row beside the steps |
| phone, between library and steps | -64 to -52 | 139 to 163 | the only area |

A metre is about 9 to 10 units here (phone 5). Outside the areas everything stays free:
the library's doors (z below 115), Salesforce's entrance (z above 170), the Mies ground
floors, the railing and the steps. No trees or passers-by are placed inside the areas, and no tree whose crown would cover a stall, the cart, the truck or a light post.

**New layers**, back to front: `fountain-arc`, `fountain-splash` (behind the bridge at
1230 m), `fire-boat`, `sail-1`, `sail-2`, `fire-boat-jets`, `island`, then five
`band-shadow-<player>` (that player's shadow on the deck), `band-drummer`, `band-kit`
(front of the drums), `band-kicker`, `band-windmill`, `band-jumper`, `band-singer`.
All but `island` are movers. The players' reflections stay in the river.
`band(...).layers` supplies the island and the band in this order.

**Data for the animation** (`desktop.json`, `phone.json`, in units of `size`, origin top left):

- `layers`: back to front, with the place of each cut-out; `moves: true` for movers.
- `ways`: per boat how far its layer may shift, `[left, right]`, from the still.
- `band`: `deck` (ellipse: middle x, y, half width, half height; clip the shadows to
  it) and per player `foot` and `joints`, the points to turn about.
- `jets` and `fountain`: the arcs, nozzle first. `island`: its middle at the water.
- `bridge`: the hinges. `track`, `train2`, `drive`, `traffic`: the trains and Wacker Drive.
- `lights`: windows, `[layer index, corners x, y ...]`. `bulbs`: the market's string
  lights, `[layer index, x, y, radius]`. Both hold only what is really visible.

A boat's reflection is a thin film of colour on its own layer, so it lies well on any
stretch of water. The fire boat and the sailboats draw their own.

**Fixed places.** In `props()` every group of trees, people and parked cars rolls its own
dice (`dice(key)`), so a change in one place does not move anything in another.

## Layout locked (Sean, 2026-12-22)

Draft 7 (`artifacts/skyline/v4-draft7-desktop.png`, `-phone.png`): "I am happy with
the latest preview review and I have no more feedback, please proceed!" The
finished render must match these two pictures. No changes to the design from here
on without Sean.

## Facts

- Salesforce Tower (Wolf Point South): 255 m, about 60 floors, Pelli Clarke
  Pelli, completed 2023. Stands at the southern tip, on the water.
- Wolf Point East: 203.5 m, 60 floors, completed 2020.
- Wolf Point West: 148 m, 48 floors, completed 2016.
- Lake Street Bridge: double-deck, double-leaf bascule; road below, two CTA
  tracks above.

## Files and owners

| File | Owner |
|---|---|
| `wolf-point.js` (new) | Wolf Point artist |
| `lake-street.js` (new) | second 'L' artist |
| everything else in `src/lib/skyline/`, render script, `Skyline.astro`, `src/assets/skyline/` | composition |

Save only code that parses: everything is bundled together. Before each
delivery, compare the picture with the list above, line by line.
