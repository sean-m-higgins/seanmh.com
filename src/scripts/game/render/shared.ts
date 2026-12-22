// Uniforms and layout every shader agrees on. The rider stays near z = 0 and
// the hill slides toward the camera: anything fixed to the hill sits at world
// z = localZ + dist, so passing floodlights, snow grooves, and trees all move
// as one.

import * as THREE from "three/webgpu";
import { Fn, float, fract, mix, normalize, uniform, vec3 } from "three/tsl";
import type { Frame } from "../sim/frame";
import { LIP_Y } from "../sim/pipe";

export const COLORS = {
  sky: 0x0b0d1a,
  haze: 0x1c2340,
  accent: 0x6366f1,
  accentLight: 0x818cf8,
  snow: 0xdfe8f6,
} as const;


/** The visible stretch of hill, and the span scenery wraps over. */
export const Z_NEAR = 40;
export const Z_FAR = -300;

/** Floodlight pylons stand in facing pairs every FLOOD_SPACING metres of hill. */
export const FLOOD_SPACING = 40;
export const FLOOD_X = 10.5; // distance from the pipe's centre line
export const FLOOD_HEIGHT = 9; // above the lip
export const FLOOD_COLOR = 0xffeed6;
const LAMP = new THREE.Color(FLOOD_COLOR);
const FLOOD_INTENSITY = 5.5;
const FLOOD_FALLOFF = 11; // metres at which a lamp has lost half its strength

/**
 * Unit vectors from the rider toward the lights. The key is the event's own
 * rig, high behind the camera: it throws the rider's shadow onto the snow just
 * beyond them, in frame even from the top of a big air. The moon hangs down
 * the hill and only rims things.
 */
export const KEY_DIR = new THREE.Vector3(0.03, 1, 0.26).normalize();
export const MOON_DIR = new THREE.Vector3(0.5, 0.4, -0.78).normalize();

/** A canvas font in the page's own typeface, for the lettering on signs and screens. */
export const signFont = (weight: number, px: number): string =>
  `${weight} ${px}px ${getComputedStyle(document.documentElement).getPropertyValue("--font-archivo") || "sans-serif"}`;

export function createSharedUniforms() {
  return {
    time: uniform(0),
    /** Metres of hill travelled. */
    dist: uniform(0),
    /** 0..1 chain heat: the mountain wakes up as the chain grows. */
    heat: uniform(0),
    speed: uniform(0),
    rider: uniform(new THREE.Vector3()),
    /** 1 at a clean landing, decaying to 0 in about half a second. */
    flash: uniform(0),
  };
}

export type SharedUniforms = ReturnType<typeof createSharedUniforms>;

export function writeSharedUniforms(u: SharedUniforms, f: Readonly<Frame>, dt: number, reducedMotion: boolean): void {
  if (!reducedMotion) u.time.value += dt;
  u.dist.value = f.dist;
  u.heat.value = f.heat;
  u.speed.value = f.speed;
  u.rider.value.set(f.x, f.y, 0);
  u.flash.value *= Math.exp(-6 * dt);
}

/**
 * Air colour at the horizon: distance fades to this, so the sky's lowest band
 * should start from it. Brighter than the palette's haze, because the lights
 * and the aurora light the air itself: any darker and the far end of the pipe
 * reads as a hole.
 */
export const hazeColor = (u: SharedUniforms) => mix(vec3(0.034, 0.058, 0.16), vec3(0.062, 0.105, 0.27), u.heat);

/** 0..1 brightness of the floodlights. They come up as the chain grows. */
export const floodLevel = (u: SharedUniforms) => mix(float(0.55), 1, u.heat);

/**
 * Light reaching a world position from the pylons, as RGB irradiance in the
 * units of a light's `intensity`. Lit materials already receive this through
 * the FloodLight in the scene. Call it only where there is no lighting model
 * (spray, falling snow, haze), without a normal, and multiply by the
 * material's own colour.
 *
 * Only the pylons either side of the point in z are summed; each one's reach
 * ends exactly where the next one along takes over, so nothing pops.
 */
export function floodLight(u: SharedUniforms, position: THREE.Node<"vec3">, normal?: THREE.Node<"vec3">): THREE.Node<"vec3"> {
  return Fn(() => {
    const ahead = fract(position.z.sub(u.dist).div(FLOOD_SPACING)).mul(FLOOD_SPACING).toVar();
    const sum = float(0).toVar();
    for (const x of [-FLOOD_X, FLOOD_X]) {
      for (const dz of [ahead.negate(), ahead.negate().add(FLOOD_SPACING)]) {
        const toLamp = vec3(position.x.negate().add(x), position.y.negate().add(LIP_Y + FLOOD_HEIGHT), dz).toVar();
        const reach = dz.div(FLOOD_SPACING).pow2().oneMinus();
        const falloff = toLamp.dot(toLamp).div(FLOOD_FALLOFF ** 2).add(1).reciprocal();
        const facing = normal ? normal.dot(normalize(toLamp)).max(0) : float(0.5);
        sum.addAssign(facing.mul(falloff).mul(reach.pow3()));
      }
    }
    return vec3(LAMP.r, LAMP.g, LAMP.b).mul(sum.mul(floodLevel(u)).mul(FLOOD_INTENSITY));
  })();
}
