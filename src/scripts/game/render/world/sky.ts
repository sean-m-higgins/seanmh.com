// Everything beyond the resort: night, stars, moon, mountains, and the aurora
// that the landing chain sets alight.

import type { PartFactory } from "../part";
import { createAurora } from "./sky-aurora";
import { createDome } from "./sky-dome";
import { createMountains } from "./sky-mountains";
import { createStars } from "./sky-stars";

export const createSky: PartFactory = (ctx) => {
  const aurora = createAurora(ctx);
  const stars = createStars(ctx, aurora.veil);
  createDome(ctx, aurora.glow, aurora.veil);
  createMountains(ctx, aurora.glow);

  return {
    update(f, dt) {
      aurora.update(f.heat, dt);
    },
    event(e) {
      if (e.type === "land" && e.result.quality === "clean") aurora.swell();
    },
    setQuality(tier) {
      aurora.setQuality(tier);
      stars.setQuality(tier);
    },
  };
};
