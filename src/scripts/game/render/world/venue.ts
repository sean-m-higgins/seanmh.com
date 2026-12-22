// Everything standing on the decks: forest, floodlights, course furniture,
// screens, the judges, and the crowd that turns up as the chain grows.
// Nothing here comes closer to the pipe than its lights do.

import type { PartFactory } from "../part";
import { createCourse } from "./venue-course";
import { LAUNCH_CHEER, createCrowd } from "./venue-crowd";
import { HILL_SPAN } from "./venue-hill";
import { createPylons } from "./venue-pylons";
import { createScreens, screenSpots } from "./venue-screen";
import { createTower, towerSpot } from "./venue-tower";
import { createTrees } from "./venue-trees";

/** Is (x, localZ) within `reach` of something built, or on the camera's side of it? */
const obstructs = (reach: number, inFront: number) => (x: number, localZ: number) =>
  [...screenSpots, towerSpot].some((spot) => {
    if (Math.sign(x) !== Math.sign(spot.x) || Math.abs(x - spot.x) > reach) return false;
    const ahead = (((localZ - spot.localZ) % HILL_SPAN) + HILL_SPAN) % HILL_SPAN; // metres toward the camera
    return ahead < inFront || ahead > HILL_SPAN - 5;
  });

export const createVenue: PartFactory = (ctx) => {
  const crowd = createCrowd(ctx, obstructs(5.5, 3));
  const screens = createScreens(ctx);
  const trees = createTrees(ctx, obstructs(13, 26));
  createPylons(ctx);
  createCourse(ctx);
  createTower(ctx);

  return {
    update(f, dt) {
      crowd.update(f.dist, dt);
      trees.update(f.dist);
      screens.update(dt);
    },
    event(e, f) {
      screens.event(e, f);
      if (e.type === "launch") crowd.cheer(LAUNCH_CHEER);
      else if (e.type === "land" && e.result.quality === "clean") crowd.cheer(1);
    },
    setQuality(tier) {
      crowd.setQuality(tier);
      trees.setQuality(tier);
    },
  };
};
