// Which layer is up. CSS reads <html data-screen> to fade between them; this
// keeps the hidden ones out of the tab order and the accessibility tree, and
// moves focus to where the player now is.

export type Screen = "title" | "play" | "paused" | "over" | "fallback";

const LAYERS: Record<Screen, { layer: string; focus: string }> = {
  title: { layer: "screen-start", focus: "start-btn" },
  // Nothing to press while riding: the canvas takes focus so Space rides
  play: { layer: "hud", focus: "game-canvas" },
  paused: { layer: "screen-pause", focus: "pause-resume" },
  // The heading, not a button: a player still mashing Space must not restart
  over: { layer: "screen-over", focus: "over-title" },
  fallback: { layer: "screen-fallback", focus: "fallback-title" },
};

export function showScreen(screen: Screen): void {
  document.documentElement.dataset.screen = screen;
  for (const { layer } of Object.values(LAYERS)) {
    document.getElementById(layer)!.inert = layer !== LAYERS[screen].layer;
  }
  // A short screen may still be scrolled to the previous run's restart button.
  layerOf(screen).scrollTop = 0;
  document.getElementById(LAYERS[screen].focus)!.focus({ preventScroll: true });
}

export function layerOf(screen: Screen): HTMLElement {
  return document.getElementById(LAYERS[screen].layer)!;
}
