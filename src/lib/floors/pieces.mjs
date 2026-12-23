// The one list of what hangs in the tower, from the top floor down. Floor
// numbers, dial, shafts and links all follow from it; the skyline is floor 1.
//
// To add a piece: put its picture in src/assets/art/<slug>.avif
// (scripts/add-art.mjs makes it) and add an entry here. Then, so that its own
// light falls on its window: node src/lib/floors/render.mjs --only <slug>
//
// window: "chicago" (wide pane with two close-ups beside it), "steel" (steel
// and glass grid) or "court" (dark light court, for a piece that glows).
// details: chicago only, the two close-ups as centre (0 to 1) and zoom.
// film: drawn live over its picture (src/scripts/film.ts); its picture is one still of it.
// sentence, year and model are optional, and shown when they are there.

/**
 * @typedef {{ slug: string, title: string, window: "chicago" | "steel" | "court", alt: string,
 *   film?: boolean, details?: { x: number, y: number, zoom: number }[], sentence?: string, year?: number, model?: string }} Piece
 */

/** @type {Piece[]} */
export const PIECES = [
  {
    slug: "one-prompt",
    title: "One prompt",
    window: "court",
    film: true,
    alt: "A film of 97 seconds, made of fine grains of blue and copper light. A typed question, “show me the electrons it takes to answer this. i imagine it's a beautiful light show.”, turns into pulses on a circuit board. We follow them into its chip, down through copper wires to a crowd of electrons and one electron as a wave, then rise again until the whole chip glows in widening diamonds of light. One word is left: “watch.”",
  },
  {
    slug: "winter-monument",
    title: "Winter on the Monument Grounds",
    window: "chicago",
    alt: "A winter scene in the manner of an old Dutch painting, set in Washington. Dozens of small figures in ruffs, tall hats and full breeches skate, dance, tumble and play on a frozen stream that winds back to the Washington Monument. There is a red horse-drawn sleigh, a stone cottage with a smoking chimney, a snowman, a striped market stall and bare trees, with the White House, the Capitol dome and the red Smithsonian Castle pale in the mist.",
    sentence: "After Avercamp’s “Winter Landscape with Skaters”.",
    details: [{ x: 0.197, y: 0.8, zoom: 1.7 }, { x: 0.775, y: 0.8, zoom: 1.7 }],
  },
  {
    slug: "ink-flow",
    title: "Drift ink flow",
    window: "chicago",
    alt: "Hundreds of fine dark ink lines on cream paper, a few of them ochre. They run together into thick winding stems and fan out again like hair, roots or river deltas, all over the sheet.",
    details: [{ x: 0.243, y: 0.4, zoom: 1.7 }, { x: 0.725, y: 0.36, zoom: 1.7 }],
  },
  {
    slug: "bauhaus-study",
    title: "Bauhaus study",
    window: "steel",
    alt: "Flat shapes on cream paper: a large red-orange circle, a blue half circle, a yellow triangle, a small navy dot, a wide navy bar and a thin red line, crossed by one upright navy bar. Where shapes overlap they turn almost black, like layers of ink.",
  },
  {
    slug: "ember-field",
    title: "Ember field",
    window: "court",
    alt: "Two wide rectangles with soft, blurred edges, one above the other on a dark brown ground: deep red above, glowing orange below, with a thin dark gap between them.",
  },
];

/** Floor number of the piece at this place in the list. */
export const floorOf = (index) => PIECES.length + 1 - index;
