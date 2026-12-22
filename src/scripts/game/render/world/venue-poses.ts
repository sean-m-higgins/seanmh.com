// What people in a crowd do with their arms. A pose is a direction for each
// upper arm and forearm; the shader bends sleeves to match and eases everyone
// between hands-in-pockets and their own way of losing their mind.

import { cross, float, mix, normalize, vec3 } from "three/tsl";
import type { Node } from "three/webgpu";
import { FOREARM, SHOULDER, UPPER_ARM } from "./venue-person";

type Direction = readonly [out: number, up: number, forward: number];

interface Arm {
  upper: Direction;
  fore: Direction;
  /** Added to the forearm in time with the music. */
  beat: Direction;
}
interface Pose {
  right: Arm;
  left: Arm;
  /** Share of the crowd. */
  share: number;
}

const POCKET: Arm = { upper: [0.2, -0.95, -0.18], fore: [-0.32, -0.74, 0.58], beat: [0, 0, 0] };
const both = (arm: Arm, share: number): Pose => ({ right: arm, left: arm, share });

const POSES = {
  fist: { right: { upper: [0.42, 0.78, 0.24], fore: [-0.06, 0.97, 0.12], beat: [0, -0.55, 0.5] }, left: POCKET, share: 0.24 },
  clap: both({ upper: [0.3, -0.62, 0.66], fore: [-0.42, 0.56, 0.62], beat: [-0.34, 0, 0] }, 0.23),
  film: {
    right: { upper: [0.2, 0.16, 0.92], fore: [-0.2, 0.95, 0.22], beat: [0.05, 0, 0] },
    left: { upper: [0.28, -0.72, 0.6], fore: [-0.66, 0.3, 0.62], beat: [0, 0, 0] },
    share: 0.17,
  },
  shout: both({ upper: [0.6, -0.42, 0.62], fore: [-0.7, 0.68, 0.12], beat: [0, 0.05, 0] }, 0.14),
  hug: both({ upper: [0.94, 0.02, -0.16], fore: [0.92, 0.12, 0.2], beat: [0, 0.12, 0] }, 0.12),
  arms: both({ upper: [0.52, 0.8, 0.12], fore: [0.12, 0.98, 0.06], beat: [0.4, 0, 0.1] }, 0.1),
} as const satisfies Record<string, Pose>;

const ALL: readonly Pose[] = Object.values(POSES);
export const FILMING = Object.keys(POSES).indexOf("film");
export const HUGGING = Object.keys(POSES).indexOf("hug");

/** A pose index, weighted by share. Hugs come only in groups, so the caller deals those out. */
export function randomPose(rand: () => number): number {
  const solo = ALL.map(({ share }, i) => (i === HUGGING ? 0 : share));
  let pick = rand() * solo.reduce((a, b) => a + b);
  return Math.max(solo.findIndex((share) => (pick -= share) < 0), 0);
}
export const HUG_SHARE = POSES.hug.share;

/** Turns a vector built around a hanging limb to lie along `d` instead. */
const aim = (v: Node<"vec3">, d: Node<"vec3">): Node<"vec3"> => {
  const axis = cross(vec3(0, -1, 0), d);
  const once = cross(axis, v);
  return v.add(once).add(cross(axis, once).div(d.y.oneMinus().max(0.02)));
};

export interface Limb {
  bend(p: Node<"vec3">, forearm: Node<"float">): Node<"vec3">;
  turn(n: Node<"vec3">, forearm: Node<"float">): Node<"vec3">;
  /** Middle of the glove. */
  hand: Node<"vec3">;
}

/** The arm on `side` (±1) of someone in `pose`, `excited` 0..1 of the way into it, at `beat` -1..1. */
export function armOf(side: Node<"float">, pose: Node<"float">, excited: Node<"float">, beat: Node<"float">): Limb {
  const look = (read: (arm: Arm) => Direction) => {
    const chosen = ALL.reduce<Node<"vec3">>((node, p, i) => {
      const arm = side.greaterThan(0).select(vec3(...read(p.right)), vec3(...read(p.left)));
      return pose.equal(float(i)).select(arm, node);
    }, vec3(0));
    return chosen;
  };
  const mirror = vec3(side, 1, 1);
  const upper = normalize(mix(vec3(...POCKET.upper), look((a) => a.upper), excited)).mul(mirror).toVar();
  const reach = look((a) => a.fore).add(look((a) => a.beat).mul(beat));
  const fore = normalize(mix(vec3(...POCKET.fore), reach, excited)).mul(mirror).toVar();
  const shoulder = vec3(side.mul(SHOULDER.x), SHOULDER.y, 0);
  const elbow = shoulder.add(upper.mul(UPPER_ARM));
  return {
    bend(p, forearm) {
      const fromShoulder = p.sub(shoulder);
      const fromElbow = fromShoulder.add(vec3(0, UPPER_ARM, 0));
      return mix(shoulder.add(aim(fromShoulder, upper)), elbow.add(aim(fromElbow, fore)), forearm);
    },
    turn: (n, forearm) => normalize(mix(aim(n, upper), aim(n, fore), forearm)),
    hand: elbow.add(fore.mul(FOREARM)),
  };
}
