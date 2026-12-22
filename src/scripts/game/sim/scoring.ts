// Trick valuation. Rotation scores continuously — a 630 beats a 540 without
// an authored trick list. Grabs multiply, air time scales everything.

import { T } from "./tuning";
import type { LandingResult } from "./state";

export function trickScore(r: LandingResult): number {
  const grabBonus = 1 + T.GRAB_BONUS_RATE * Math.min(r.grabTime, T.GRAB_MAX);
  return Math.round((r.rotDeg * grabBonus + T.SCORE_AIR_BASE) * r.airTime);
}

export function formatScore(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}
