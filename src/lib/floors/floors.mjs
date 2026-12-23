// The facades that get rendered. Each window is cut to its artwork's ratio.
// `art` only colours the light on the reveals; without the file it is neutral.
export const FLOORS = {
  wide: { floor: 12, ratio: 16 / 9, art: "dev-plates/purr.webp" },
  square: { floor: 11, ratio: 1, art: "dev-plates/gesso.webp" },
  tall: { floor: 10, ratio: 2 / 3, art: "dev-plates/tall.webp" },
};

// Shafts are named for the floor the car is coming down to.
export const SHAFT_FLOORS = [11, 10];

// Numbers that exist as plates and stencils: enough for this many floors.
export const NUMBERS = 12;
