// What snow in the air has in common: how it is lit, and how a camera-facing
// quad is stretched along its own motion.

import type { Node } from "three/webgpu";
import {
  cameraViewMatrix, cameraWorldMatrix, color, exp, float, length, max, normalize, vec2, vec3, vec4,
} from "three/tsl";
import { LIP_X, LIP_Y } from "../../sim/pipe";
import { COLORS, floodLight, type SharedUniforms } from "../shared";
import { copingGlow } from "./snow-coping";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

/** Moon and sky, which reach everywhere evenly. */
const AMBIENT = [0.3, 0.38, 0.56] as const;
/** Loose snow scatters far more light toward the eye than a packed surface does. */
const SCATTER = 0.5;

/** Colour of snow hanging in the air at a world position. Cheap enough per vertex, dear per pixel. */
export function airborneLight(u: SharedUniforms, position: V3, reducedMotion: boolean): V3 {
  const toLip = length(vec2(position.x.abs().sub(LIP_X), position.y.sub(LIP_Y)));
  const indigo = color(COLORS.accentLight).mul(exp(toLip.mul(-1.3))).mul(copingGlow(u, position.z, reducedMotion)).mul(0.5);
  return vec3(...AMBIENT).add(floodLight(u, position).mul(SCATTER)).add(indigo);
}

/**
 * World offset of a billboard corner (−1..1), drawn out along the distance the
 * particle covers while the shutter is open. `streak` comes back as the
 * length-to-width ratio, for thinning the opacity by the same amount.
 */
export function streakedCorner(centre: V3, travel: V3, corner: V2, size: F): { offset: V3; streak: F } {
  const from = cameraViewMatrix.mul(vec4(centre, 1)).xyz.toVar();
  const move = cameraViewMatrix.mul(vec4(travel, 0)).xyz;
  // Travel toward the lens spreads a particle away from the middle of the frame
  const swept = move.xy.sub(from.xy.mul(move.z.div(from.z.min(-0.5)))).toVar();
  const reach = length(swept).toVar();
  // Nudged so a particle at rest still has an axis to be drawn along
  const dir = normalize(swept.add(vec2(1e-5, 0))).toVar();
  const long = size.add(reach.mul(0.5)).toVar();
  const flat = dir.mul(corner.x.mul(long)).add(vec2(dir.y.negate(), dir.x).mul(corner.y.mul(size)));
  return { offset: cameraWorldMatrix.mul(vec4(flat, 0, 0)).xyz, streak: long.div(max(size, float(1e-4))) };
}
