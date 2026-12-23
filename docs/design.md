# AI Art: design

The page is an elevator ride down a Chicago tower. Deco doors part, each piece
of art is a floor seen through a different kind of Chicago window, and at the
bottom you step out by the river with the whole city in front of you.
Plan: `seanmh.com/plans/ai-art-plan.html` on `main`.

## The bar

Would someone stop scrolling, and ask who drew it? Not "good for code".
Dense where the eye lands, quiet where it rests, true to the real buildings.
If a part looks like stock vector art, a template, or a neon-gradient AI
image, it is not finished.

## Colour

Aqua Splash (PANTONE 14-4812, about `#85ced1` on screen) is the majority
colour of every composition. Tokens are in `src/styles/global.css`.

- Depth comes from the aqua family: `ice`, `mist`, `aqua`, `lagoon`, `lake`,
  `deep`, `night`. Far is pale and low contrast, near is deep and crisp.
- Warmth is brass, terracotta and cream: lit windows, metal, ornament. About a
  tenth of any frame.
- `star` red appears at most once per screen. Exception: in the skyline the Chicago
  fire boat may be the strongest red (Sean asked for it), next to the red kayak.
- Never pure black, pure white, or a purple/indigo gradient.
- Aqua on white fails contrast. Text is `night` on light, `ice` or `cream` on dark.

## Type

Big Shoulders, the typeface drawn for Chicago (after Sandburg's "City of the
Big Shoulders"). One family, used nowhere else on seanmh.com. Big and heavy
for titles, plain for the rest. Deco numerals on the dial and doors are drawn.
Very little text: a title, one concrete sentence, the year, the model by name.

## Motion

One personality: an elevator car. `--ride` curve; `--quick` 220 ms, `--standard`
750 ms, `--slow` 1600 ms. Transform and opacity only. Reduced motion shows the
finished still picture.

## Light

The sun is low and to the left, warm; the sky fills shadows with aqua. Every
part (doors, floors, skyline) is lit the same way.

## Drawing rules

- Everything is drawn in code. No downloaded art, no traced photographs, no
  image from `inspiration/` in the repo or on the page.
- Every random choice comes from a seeded generator: same input, same picture.
- Real buildings are recognisable from massing, proportions, crown and facade
  rhythm. No company names, logos or signs.
- Sunny is a tripod cat: two front legs, one hind leg (the left), a short bob
  tail. Brown-grey mackerel tabby, cream chin.

## What it is not

Not a house of rooms (Casa Higgins), a wall of players (Films), a 3D hub
(Nexus) or a technical drawing (Blueprint).
