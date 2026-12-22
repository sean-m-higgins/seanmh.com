/**
 * The three spot inks on black stock. Nothing in the game draws in colour: it
 * draws ink densities, and the press (print.ts) turns those into a print.
 *
 * On a plate canvas each RGB channel is one ink's density, so partial density
 * becomes halftone dots when printed. Painting over something knocks it out,
 * exactly like cutting a stencil. "key" is bare stock: no ink at all.
 *
 * Without WebGL2 the same calls return the flat mixed colour instead, and the
 * plate canvas is shown as it is.
 */
export type Ink = "red" | "cream" | "gold" | "key";

export const STOCK = [23, 19, 15] as const;
export const INK_RGB = {
  red: [211, 62, 45],
  cream: [242, 232, 213],
  gold: [255, 209, 102],
} as const;

/** Returns a canvas fill/stroke style for an ink at a density from 0 to 1. */
export type Inks = (ink: Ink, density?: number) => string;

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const CHANNELS = ["red", "cream", "gold"] as const;
const STEPS = 64;

function table(style: (ink: Ink, density: number) => string): Inks {
  // Styles are requested hundreds of times a frame, so they are built once.
  const cache = new Map<Ink, string[]>();
  for (const ink of [...CHANNELS, "key"] as const) {
    cache.set(ink, Array.from({ length: STEPS + 1 }, (_, step) => style(ink, step / STEPS)));
  }
  return (ink, density = 1) => cache.get(ink)![Math.round(clamp01(density) * STEPS)];
}

export const plateInks = (): Inks => table((ink, density) => {
  const value = Math.round(density * 255);
  return `rgb(${CHANNELS.map((channel) => (channel === ink ? value : 0)).join(" ")})`;
});

export const flatInks = (): Inks => table((ink, density) => {
  if (ink === "key") return `rgb(${STOCK.join(" ")})`;
  const mixed = STOCK.map((base, index) => Math.round(base + (INK_RGB[ink][index] - base) * density));
  return `rgb(${mixed.join(" ")})`;
});

/** The same style, see-through: for shading what is already on the plate. */
export const sheer = (style: string, alpha: number): string => style.replace(")", ` / ${alpha})`);

/**
 * The light in the hall changes ink as the fight heats up. On a plate, smoke is
 * laid down in cream and red at once and the wash decides how much of each
 * survives; in flat colour the wash simply warms the cream.
 */
export interface HouseLight {
  smoke(density: number): string;
  /** Multiplied over the finished crowd. */
  wash(heat: number): string;
}

const share = (value: number) => Math.round(clamp01(value) * 255);

export const plateLight: HouseLight = {
  smoke: (density) => `rgb(${share(density * 1.5)} ${share(density)} 0)`,
  wash: (heat) => `rgb(${share(heat)} ${share(1 - heat * 0.72)} 255)`,
};

export const flatLight = (inks: Inks): HouseLight => ({
  smoke: (density) => inks("cream", density),
  wash: (heat) => `rgb(255 ${share(1 - heat * 0.5)} ${share(1 - heat * 0.6)})`,
});
