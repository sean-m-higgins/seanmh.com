// The motion tokens from global.css, for animations that have to restart on
// demand. Transform and opacity only: these run while the 3D is drawing.

const css = getComputedStyle(document.documentElement);
const ms = (name: string) => {
  const value = css.getPropertyValue(name);
  return parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
};

export const EASE_AIR = css.getPropertyValue("--ease-air");
export const STANDARD = ms("--standard");
export const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Swell and settle. Does nothing under reduced motion. */
export function pulse(el: Element, scale: number, duration = STANDARD): void {
  if (REDUCED) return;
  el.animate([{ transform: `scale(${scale})` }, { transform: "none" }], { duration, easing: EASE_AIR });
}
