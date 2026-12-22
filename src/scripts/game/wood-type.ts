/**
 * Setting lines like wood type. A letterpress shop owned the same face in
 * several widths and picked, line by line, the one that filled the measure.
 * League Gothic's width axis does the same job continuously, so a line can be
 * justified by choosing its width instead of stretching or spacing it.
 *
 * Advances are thousandths of an em at each end of the axis, kerning off.
 */
const NARROW = 75;
const WIDE = 100;

const ADVANCES: Record<string, readonly [narrow: number, wide: number]> = {
  "0": [231, 354], "1": [156, 240], "2": [239, 363], "3": [230, 352], "4": [253, 351],
  "5": [231, 342], "6": [235, 342], "7": [202, 307], "8": [234, 340], "9": [240, 342],
  A: [260, 389], B: [253, 364], C: [227, 358], D: [258, 372], E: [206, 327], F: [216, 301],
  G: [233, 363], H: [238, 380], I: [123, 188], J: [140, 212], K: [260, 375], L: [212, 295],
  M: [305, 484], N: [247, 395], O: [231, 358], P: [246, 352], Q: [235, 358], R: [237, 357],
  S: [236, 338], T: [225, 332], U: [237, 368], V: [233, 362], W: [345, 512], X: [250, 374],
  Y: [261, 358], Z: [205, 316], " ": [108, 154], "-": [160, 217], ".": [124, 157], ",": [121, 151],
};

const lengthAt = (text: string, end: 0 | 1): number =>
  [...text].reduce((sum, letter) => sum + (ADVANCES[letter] ?? ADVANCES.H)[end], 0) / 1000;

export interface SetLine {
  /** Width axis position, 75 to 100. */
  width: number;
  /** Length of the line in ems at that width, so font size = measure / em. */
  em: number;
}

/** Picks the width that makes `text` (capitals) as close to `em` ems long as the face allows. */
export function setLine(text: string, em: number): SetLine {
  const narrow = lengthAt(text, 0);
  const wide = lengthAt(text, 1);
  const amount = Math.max(0, Math.min(1, (em - narrow) / (wide - narrow)));
  return {
    width: Math.round((NARROW + amount * (WIDE - NARROW)) * 100) / 100,
    em: Math.round((narrow + amount * (wide - narrow)) * 1000) / 1000,
  };
}

/** The same, as custom properties for the `.wood` class. */
export function woodStyle(text: string, em: number): string {
  const line = setLine(text, em);
  return `--wdth:${line.width}%;--em:${line.em}`;
}
