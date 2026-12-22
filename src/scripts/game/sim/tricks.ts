// What a snowboarder would call it, with the spin to the nearest half turn.

import type { LandingResult } from "./state";
import { T } from "./tuning";

export type GrabName = "Indy" | "Mute" | "Melon" | "Method";

/** Less turn than this when the hand goes down counts as not spinning. */
const STRAIGHT = 4;
/** The grab is chosen once it has been held this long, seconds: time for a spin to declare itself. */
export const GRAB_SETTLE = 0.1;
const GRAB_SHOWN = 0.2; // seconds; a shorter one is a slip of the thumb

export interface Trick {
  name: string;
  /** Why it wasn't clean, or empty. */
  fault: string;
}

/**
 * The grab for a turn of `netRot` degrees off a wall (1 is the right one).
 * Straight airs get the classic for that wall, natural spins grab with the
 * front hand, alley-oops with the back.
 */
export function grabFor(netRot: number, side: 1 | -1): GrabName {
  if (Math.abs(netRot) < STRAIGHT) return side === 1 ? "Indy" : "Method";
  const backside = netRot > 0;
  if (backside === (side === 1)) return "Indy";
  return backside ? "Mute" : "Melon";
}

/** Degrees off the nearest landable angle: negative is short of it, positive past it. */
export function landingError(rotDeg: number): number {
  return rotDeg - Math.round(rotDeg / 180) * 180;
}

/**
 * The rider stands regular, left foot forward. Going down the pipe that puts
 * the right wall in front of the chest (frontside) and the left wall behind
 * it (backside). Turning downhill off either wall is the natural way round;
 * turning uphill is an alley-oop.
 *
 * `netRot` is positive clockwise from above, which is a backside spin.
 */
export function describeTrick(r: LandingResult, netRot: number, side: 1 | -1, grab: GrabName | null): Trick {
  const spin = Math.round(r.rotDeg / 180) * 180;
  const held = r.grabTime > GRAB_SHOWN ? grab : null;
  return { name: nameOf(spin, held, netRot, side), fault: r.quality === "clean" ? "" : faultOf(r) };
}

function nameOf(spin: number, grab: GrabName | null, netRot: number, side: 1 | -1): string {
  if (spin === 0) return `${side === 1 ? "Frontside" : "Backside"} ${grab ?? "air"}`;
  const backside = netRot > 0;
  const uphill = backside === (side === 1);
  const way = uphill ? `Alley-oop ${backside ? "backside" : "frontside"}` : backside ? "Backside" : "Frontside";
  return `${way} ${spin}${grab ? ` ${grab}` : ""}`;
}

function faultOf(r: LandingResult): string {
  if (r.flatBail) return "to flat";
  const error = landingError(r.rotDeg);
  const off = `${Math.round(Math.abs(error))}° ${error < 0 ? "short" : "over"}`;
  if (!r.grabbedAtLanding) return off;
  return Math.abs(error) > T.LAND_CLEAN ? `late grab, ${off}` : "late grab";
}
