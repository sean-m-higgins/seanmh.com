/**
 * The page's display face, for lettering drawn on the plate. Asking for it here
 * also makes the browser fetch it; until it lands the fallbacks are used.
 */
export function displayFace(): string {
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim()
    || "'Arial Narrow', Impact, sans-serif";
  void document.fonts.load(`40px ${family}`).catch(() => { /* The fallback faces still read. */ });
  return family;
}
