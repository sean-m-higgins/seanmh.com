// The scalar helpers everything shares.

export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 0 at `lo`, 1 at `hi`, easing at both ends. */
export function smoothstep(lo: number, hi: number, x: number): number {
  const t = Math.min(Math.max((x - lo) / (hi - lo), 0), 1);
  return t * t * (3 - 2 * t);
}
