/**
 * Head stencils. Each is cut in a 100-unit square facing right, with the origin
 * where the neck meets the skull. Path2D parses SVG path strings, so these are
 * drawings, not code: nudge a number, look at the contact sheet.
 */
export type HeadName =
  | "player" | "offByOne" | "kidLatency" | "mergeOurs" | "mergeTheirs"
  | "nullPointer" | "bigLegacy" | "fridayDeploy";

interface HeadArt {
  /** Outline of skull and face. */
  skull: string;
  /** Planes turned away from the lamps. */
  shade: string;
  /** Planes that catch them, on skins that are not already solid. */
  light: string;
  /** Hair and anything else that prints as bare stock. */
  dark: string;
  /** Solid cream marks over the dark: grey hair, combed highlights, tape. */
  marks?: string;
  /** Where the eye sits. */
  eye: readonly [number, number];
  brow: string;
}

const EAR = "M -13 -56 C -20 -60 -25 -52 -22 -43 C -20 -35 -13 -31 -9 -36 C -7 -42 -7 -52 -13 -56 Z";

const HEADS: Record<HeadName, HeadArt> = {
  // Broken nose, heavy brow, cropped hair with a high fade.
  player: {
    skull: "M -30 6 C -36 -10 -46 -30 -45 -56 C -44 -84 -24 -101 4 -101 C 24 -101 37 -91 38 -76 L 43 -66 C 43 -61 39 -59 39 -56 L 46 -46 C 53 -38 51 -32 42 -31 L 46 -23 L 41 -19 L 45 -13 C 42 -9 44 -5 45 0 C 45 9 34 14 22 12 C 8 9 -2 4 -8 -2 Z",
    shade: "M -40 -24 C -34 -14 -34 -4 -30 6 L -8 -2 C -2 4 8 9 22 12 C 34 14 45 9 45 1 C 34 5 24 0 18 -8 C 12 -16 12 -26 4 -34 C -2 -28 -8 -26 -14 -28 C -24 -34 -26 -46 -22 -60 L -44 -58 C -45 -44 -44 -34 -40 -24 Z",
    light: "",
    dark: "M -41 -34 C -48 -50 -47 -78 -30 -93 C -14 -106 14 -108 30 -97 C 38 -92 41 -84 38 -77 C 30 -84 18 -86 8 -83 C 0 -80 -3 -72 -5 -60 L -12 -58 C -18 -62 -24 -58 -25 -48 C -32 -46 -38 -40 -41 -34 Z",
    marks: "M -34 -82 C -22 -97 0 -102 18 -98 C 2 -97 -16 -92 -30 -76 Z",
    eye: [29, -55],
    brow: "M 15 -66 C 24 -71 36 -70 43 -64 L 42 -58 C 34 -63 25 -63 17 -60 Z",
  },
  // Long nose, no chin to speak of, a cowlick one tuft out of line.
  offByOne: {
    skull: "M -28 6 C -34 -10 -42 -30 -41 -56 C -40 -84 -22 -100 2 -100 C 20 -100 31 -90 33 -76 L 36 -66 C 36 -62 34 -59 35 -56 L 50 -39 C 55 -32 48 -28 38 -29 L 41 -22 L 35 -18 L 38 -12 C 34 -8 34 -3 32 2 C 29 10 20 12 12 10 C 2 8 -4 2 -8 -4 Z",
    shade: "M -38 -26 C -33 -14 -32 -4 -28 6 L -8 -4 C -4 2 2 8 12 10 C 20 12 29 10 32 2 C 22 3 14 -4 10 -14 C 6 -24 8 -30 2 -38 C -4 -30 -10 -28 -16 -30 C -24 -36 -26 -48 -22 -60 L -41 -56 Z",
    light: "M 6 -78 C 16 -84 27 -82 31 -75 L 35 -66 L 14 -68 Z M 34 -54 L 50 -38 C 52 -34 48 -31 40 -32 L 30 -42 Z M 14 -44 C 20 -47 27 -42 28 -35 C 22 -30 15 -34 14 -44 Z",
    dark: "M -38 -40 C -48 -62 -42 -92 -18 -100 L -26 -112 C -14 -112 -8 -108 -4 -103 L 2 -120 C 10 -114 12 -108 11 -103 C 26 -104 36 -94 35 -80 C 24 -90 10 -86 0 -82 C -4 -74 -4 -66 -6 -58 L -14 -58 C -20 -60 -24 -54 -25 -46 Z",
    marks: "M -34 -80 C -26 -94 -12 -99 2 -98 C -10 -93 -22 -86 -30 -72 Z",
    eye: [26, -56],
    brow: "M 14 -70 C 22 -76 30 -75 36 -70 L 35 -66 C 28 -69 21 -69 15 -65 Z",
  },
  // Young round face, high flat-top leaning into the wind.
  kidLatency: {
    skull: "M -28 6 C -34 -10 -43 -30 -42 -54 C -41 -82 -22 -97 3 -97 C 22 -97 34 -87 35 -72 L 38 -62 C 38 -58 36 -57 37 -54 L 45 -43 C 50 -36 47 -31 40 -31 C 47 -28 48 -24 42 -21 C 48 -18 47 -13 42 -11 C 40 -7 41 -4 41 0 C 40 9 31 13 20 11 C 8 9 -2 4 -8 -3 Z",
    shade: "M -39 -26 C -33 -14 -32 -4 -28 6 L -8 -3 C -2 4 8 9 20 11 C 31 13 40 9 41 1 C 30 4 20 -2 14 -12 C 8 -22 10 -28 3 -37 C -3 -29 -9 -28 -15 -30 C -24 -36 -26 -48 -22 -60 L -42 -56 Z",
    light: "M 8 -78 C 18 -82 29 -80 33 -72 L 37 -62 L 16 -65 Z M 37 -52 L 45 -42 C 47 -37 44 -34 38 -35 L 31 -42 Z M 13 -44 C 20 -47 28 -42 28 -34 C 22 -28 14 -33 13 -44 Z",
    dark: "M -40 -36 C -47 -52 -48 -70 -46 -84 L -58 -128 C -34 -142 6 -142 32 -128 L 37 -78 C 26 -86 12 -86 2 -82 C -3 -76 -4 -68 -6 -58 L -13 -58 C -20 -61 -24 -56 -25 -46 C -32 -46 -37 -42 -40 -36 Z",
    marks: "M -52 -125 C -30 -137 4 -137 28 -126 L 29 -119 C 6 -129 -26 -129 -49 -116 Z M -47 -106 L -41 -80 L -37 -82 L -42 -108 Z M -34 -114 L -31 -92 L -27 -93 L -29 -115 Z M -18 -117 L -17 -97 L -13 -97 L -13 -117 Z",
    eye: [27, -52],
    brow: "M 15 -65 C 23 -70 33 -68 39 -62 L 38 -58 C 31 -62 23 -62 16 -60 Z",
  },
  // Buzzed and clean on this side of the seam.
  mergeOurs: {
    skull: "M -30 6 C -36 -10 -45 -30 -44 -56 C -43 -84 -24 -100 4 -100 C 24 -100 36 -90 37 -75 L 42 -65 C 42 -60 39 -58 39 -55 L 48 -42 C 52 -35 49 -31 41 -30 L 45 -23 L 40 -19 L 45 -12 C 43 -8 46 -4 47 1 C 47 11 35 15 22 13 C 8 10 -2 5 -8 -2 Z",
    shade: "M -40 -24 C -34 -14 -34 -4 -30 6 L -8 -2 C -2 5 8 10 22 13 C 35 15 47 11 47 3 C 34 5 24 0 18 -8 C 12 -16 12 -26 4 -34 C -2 -28 -8 -26 -14 -28 C -24 -34 -26 -46 -22 -60 L -44 -58 Z",
    light: "M 8 -80 C 18 -86 31 -84 35 -75 L 41 -64 L 16 -68 Z M 39 -53 L 48 -41 C 50 -36 46 -34 40 -34 L 32 -42 Z M 14 -44 C 21 -47 30 -42 30 -33 C 23 -27 15 -32 14 -44 Z",
    dark: "M -41 -34 C -48 -52 -46 -80 -28 -94 C -12 -105 14 -106 30 -96 C 36 -91 39 -84 37 -77 C 28 -85 16 -86 6 -82 C 0 -78 -3 -70 -5 -60 L -12 -58 C -18 -62 -24 -58 -25 -48 Z",
    eye: [28, -54],
    brow: "M 14 -65 C 24 -70 35 -69 42 -63 L 41 -57 C 33 -62 24 -62 16 -59 Z",
  },
  // The other branch kept the mohawk and grew a beard.
  mergeTheirs: {
    skull: "M -30 6 C -36 -10 -45 -30 -44 -56 C -43 -84 -24 -100 4 -100 C 24 -100 36 -90 37 -75 L 42 -65 C 42 -60 39 -58 39 -55 L 48 -42 C 52 -35 49 -31 41 -30 L 45 -23 L 40 -19 L 45 -12 C 43 -8 46 -4 47 1 C 47 11 35 15 22 13 C 8 10 -2 5 -8 -2 Z",
    shade: "M -40 -24 C -34 -14 -34 -4 -30 6 L -8 -2 L 4 -34 C -2 -28 -8 -26 -14 -28 C -24 -34 -26 -46 -22 -60 L -44 -58 Z",
    light: "",
    dark: "M -20 -96 L -14 -142 L 6 -118 L 22 -150 L 30 -116 L 54 -132 L 46 -98 L 36 -82 C 22 -90 2 -94 -20 -92 Z",
    marks: "M 2 -104 L 7 -112 L 21 -141 L 25 -106 Z M 31 -103 L 33 -111 L 49 -125 L 41 -98 Z M -14 -100 L -10 -132 L 0 -108 Z",
    eye: [28, -54],
    brow: "M 14 -65 C 24 -70 35 -69 42 -63 L 41 -57 C 33 -62 24 -62 16 -59 Z",
  },
  // Nobody there: a smooth blank with a brow line.
  nullPointer: {
    skull: "M -30 6 C -36 -10 -46 -30 -45 -56 C -44 -85 -24 -102 2 -102 C 26 -102 40 -86 40 -66 C 40 -60 38 -58 39 -54 L 46 -42 C 49 -36 46 -32 40 -31 L 42 -14 C 43 -8 44 -4 44 0 C 43 10 32 14 20 12 C 8 9 -2 4 -8 -2 Z",
    shade: "", light: "", dark: "",
    eye: [25, -54],
    brow: "",
  },
  // Bald on top, wings at the sides, and the moustache.
  bigLegacy: {
    skull: "M -36 8 C -42 -10 -48 -28 -47 -52 C -46 -80 -26 -97 2 -97 C 22 -97 35 -88 37 -74 L 43 -64 C 43 -59 40 -57 40 -54 L 51 -43 C 56 -34 50 -29 42 -29 L 46 -18 L 47 -8 C 51 -2 52 6 48 12 C 42 20 26 19 14 16 C 2 13 -4 6 -10 0 Z",
    shade: "M -44 -26 C -40 -12 -40 -2 -36 8 L -10 0 C -4 6 2 13 14 16 C 28 20 44 20 49 10 C 36 11 22 6 14 -4 C 8 -14 10 -24 4 -32 C -2 -26 -8 -26 -14 -28 C -24 -34 -26 -46 -22 -60 L -46 -56 Z",
    light: "M -20 -90 C -4 -98 22 -96 33 -80 L 36 -73 C 22 -84 0 -88 -20 -90 Z M 40 -52 L 51 -42 C 53 -35 49 -32 42 -33 L 32 -42 Z M 12 -45 C 20 -48 29 -43 30 -36 C 23 -32 14 -34 12 -45 Z",
    dark: "M -45 -30 C -52 -48 -48 -72 -36 -80 C -24 -80 -14 -74 -8 -64 L -11 -57 C -18 -62 -24 -58 -25 -46 C -30 -40 -36 -34 -45 -30 Z",
    marks: "M 44 -31 C 34 -36 24 -34 18 -26 C 12 -19 4 -19 0 -27 C -4 -14 6 -7 16 -9 C 26 -11 34 -18 40 -19 C 46 -16 54 -10 62 -15 C 66 -20 65 -26 61 -29 C 60 -23 55 -23 52 -26 C 50 -30 48 -31 44 -31 Z",
    eye: [28, -53],
    brow: "M 10 -64 C 20 -72 36 -72 45 -64 L 43 -56 C 34 -62 22 -62 12 -57 Z",
  },
  // Square jaw, sculpted sideburns, hair combed straight back.
  fridayDeploy: {
    skull: "M -30 6 C -36 -10 -45 -30 -44 -56 C -43 -84 -24 -100 4 -100 C 24 -100 36 -91 38 -77 L 43 -66 C 43 -61 40 -59 40 -56 L 49 -41 C 52 -35 49 -31 42 -30 L 46 -23 L 41 -19 L 46 -13 C 44 -8 48 -4 50 2 C 51 13 40 17 26 15 C 10 13 -2 8 -8 0 Z",
    shade: "M -40 -24 C -34 -14 -34 -4 -30 6 L -8 0 C -2 8 10 13 26 15 C 40 17 51 13 50 5 C 36 8 24 2 18 -8 C 12 -18 14 -26 4 -34 C -2 -28 -8 -26 -14 -28 C -24 -34 -26 -46 -22 -60 L -44 -58 Z",
    light: "M 10 -82 C 20 -88 33 -86 36 -76 L 42 -65 L 16 -68 Z M 40 -54 L 49 -40 C 50 -36 46 -34 41 -34 L 32 -42 Z M 14 -45 C 22 -48 31 -43 31 -34 C 23 -27 15 -32 14 -45 Z",
    dark: "M -38 -28 C -54 -44 -58 -70 -50 -88 C -36 -112 6 -116 32 -104 C 42 -98 42 -88 37 -78 C 28 -88 14 -90 6 -84 C 2 -72 2 -56 0 -40 L -8 -38 L -12 -58 C -18 -62 -24 -58 -25 -46 Z",
    marks: "M 34 -99 C 12 -108 -26 -104 -46 -78 C -26 -96 6 -100 34 -94 Z M 30 -90 C 6 -96 -28 -90 -48 -62 C -26 -82 2 -88 28 -85 Z",
    eye: [29, -55],
    brow: "M 14 -67 C 24 -73 36 -71 43 -65 L 42 -58 C 34 -64 25 -64 16 -60 Z",
  },
};

export interface HeadStencil {
  skull: Path2D;
  shade: Path2D;
  light: Path2D;
  dark: Path2D;
  marks: Path2D;
  brow: Path2D;
  ear: Path2D;
  eye: readonly [number, number];
}

export function cutHead(name: HeadName): HeadStencil {
  const art = HEADS[name];
  return {
    skull: new Path2D(art.skull),
    shade: new Path2D(art.shade),
    light: new Path2D(art.light),
    dark: new Path2D(art.dark),
    marks: new Path2D(art.marks),
    brow: new Path2D(art.brow),
    ear: new Path2D(EAR),
    eye: art.eye,
  };
}
