// Key poses, the way an animator would block them. All are drawn riding
// toward the nose; `mirror` gives the switch version. The animator mixes
// these by weight and lets springs do the in-betweens.

import type { GrabName } from "../../sim/tricks";
import type { Channel, Grip, Pose } from "./rig";

export const RIDE: Pose = {
  boardY: 0, boardZ: 0, boardRoll: 0, boardPitch: 0, boardYaw: 0,
  hipX: -0.03, hipY: 0.68, hipZ: -0.05, hipYaw: 0.4, hipPitch: 0.34, hipRoll: 0,
  spineYaw: 0.3, spinePitch: 0.22, spineRoll: 0, headYaw: 0.65, headPitch: -0.38, headRoll: 0,
  leadX: 0.42, leadY: 0.02, leadZ: 0.22, rearX: -0.43, rearY: 0.04, rearZ: 0.1,
};

const pose = (over: Partial<Pose>): Pose => ({ ...RIDE, ...over });

/** Loaded up at the foot of a transition, ready to drive. */
export const COMPRESS = pose({
  hipX: -0.05, hipY: 0.43, hipZ: -0.13, hipPitch: 0.72, spinePitch: 0.42, headPitch: -0.75,
  leadX: 0.38, leadY: -0.1, leadZ: 0.25, rearX: -0.42, rearY: -0.04, rearZ: 0.02,
});

/** Driven tall through the transition and off the lip. */
export const EXTEND = pose({
  hipX: 0.02, hipY: 0.83, hipZ: -0.01, hipPitch: 0.06, spineYaw: 0.2, spinePitch: -0.06, headPitch: -0.12,
  leadX: 0.42, leadY: 0.26, leadZ: 0.2, rearX: -0.44, rearY: 0.24, rearZ: 0.08,
});

/** Easy air: knees soft, arms riding wide. */
export const FLOAT = pose({
  boardY: 0.1, hipY: 0.76, hipZ: -0.04, hipYaw: 0.2, hipPitch: 0.24, spinePitch: 0.14, spineYaw: 0.15,
  headYaw: 0.5, headPitch: -0.1,
  leadX: 0.48, leadY: 0.14, leadZ: 0.14, rearX: -0.48, rearY: 0.2, rearZ: 0.02,
});

/** Wrapped up tight for a fast spin. */
export const TUCK = pose({
  boardY: 0.24, hipY: 0.65, hipZ: -0.09, hipYaw: 0.1, hipPitch: 0.58, spinePitch: 0.38, spineYaw: 0.1,
  headYaw: 0.35, headPitch: -0.45,
  leadX: 0.16, leadY: -0.03, leadZ: 0.33, rearX: -0.24, rearY: -0.05, rearZ: 0.29,
});

/** Legs reaching for the snow, arms out, spin killed. */
export const SPOT = pose({
  boardY: 0.02, hipY: 0.79, hipZ: -0.05, hipYaw: 0.2, hipPitch: 0.24, spinePitch: 0.16, spineYaw: 0.2,
  headYaw: 0.4, headPitch: 0,
  leadX: 0.51, leadY: 0.18, leadZ: 0.14, rearX: -0.51, rearY: 0.22, rearZ: 0.04,
});

/** The bottom of a heavy landing. */
export const ABSORB = pose({
  hipX: 0, hipY: 0.38, hipZ: -0.16, hipYaw: 0.2, hipPitch: 0.82, spinePitch: 0.48, spineYaw: 0.15,
  headYaw: 0.45, headPitch: -0.85,
  leadX: 0.46, leadY: -0.02, leadZ: 0.24, rearX: -0.47, rearY: 0.08, rearZ: 0.12,
});

/** One fist to the sky. */
export const CELEBRATE = pose({
  hipY: 0.76, hipPitch: 0.1, spinePitch: -0.12, spineRoll: 0.14, headPitch: -0.2,
  leadX: 0.4, leadY: 0, leadZ: 0.2, rearX: -0.25, rearY: 0.68, rearZ: 0.06,
});

/** Curled up mid-tumble. */
export const TUMBLE = pose({
  hipX: 0, hipY: 0.44, hipZ: -0.08, hipYaw: 0.1, hipPitch: 0.7, hipRoll: 0.15, spineYaw: -0.1, spinePitch: 0.5,
  headYaw: 0.1, headPitch: 0.1,
  leadX: 0.34, leadY: 0.2, leadZ: 0.28, rearX: -0.42, rearY: 0.02, rearZ: 0.2,
});

export interface GrabStyle {
  pose: Pose;
  /** Hand and position with the nose leading. */
  grip: Grip;
}

const INDY: GrabStyle = {
  grip: { hand: "R", x: -0.03, edge: 1 },
  pose: pose({
    boardY: 0.3, boardRoll: -0.3, boardPitch: 0.08, hipX: -0.04, hipY: 0.68, hipZ: -0.12, hipYaw: 0.1, hipPitch: 0.62,
    spineYaw: 0.2, spinePitch: 0.5, spineRoll: 0.4, headYaw: 0.5, headPitch: -0.5,
    leadX: 0.46, leadY: 0.34, leadZ: -0.04,
  }),
};

const MUTE: GrabStyle = {
  grip: { hand: "L", x: 0.05, edge: 1 },
  pose: pose({
    boardY: 0.32, boardRoll: -0.32, boardPitch: -0.1, hipX: 0.04, hipY: 0.68, hipZ: -0.12, hipYaw: -0.1, hipPitch: 0.62,
    spineYaw: -0.25, spinePitch: 0.5, spineRoll: -0.4, headYaw: 0.75, headPitch: -0.45,
    rearX: -0.45, rearY: 0.38, rearZ: -0.08,
  }),
};

const MELON: GrabStyle = {
  grip: { hand: "L", x: 0.03, edge: -1 },
  pose: pose({
    boardY: 0.32, boardZ: -0.1, boardRoll: 0.42, boardPitch: 0.12, hipX: 0.02, hipY: 0.7, hipZ: 0.04, hipYaw: 0.45, hipPitch: 0.3,
    spineYaw: 0.3, spinePitch: 0.3, spineRoll: -0.55, headYaw: 0.45, headPitch: -0.25,
    rearX: -0.46, rearY: 0.36, rearZ: 0.02,
  }),
};

/** The one everybody has on their wall: back arched, board pulled up behind, rear arm thrown high. */
const METHOD: GrabStyle = {
  grip: { hand: "L", x: 0.07, edge: -1 },
  pose: pose({
    boardY: 0.44, boardZ: -0.3, boardRoll: 1.0, boardPitch: 0.14, hipX: 0.02, hipY: 0.8, hipZ: 0.06, hipYaw: 0.35, hipPitch: -0.12,
    spineYaw: 0.35, spinePitch: -0.16, spineRoll: -0.35, headYaw: 0.4, headPitch: 0.1,
    rearX: -0.42, rearY: 0.46, rearZ: -0.02,
  }),
};

export const GRABS: Record<GrabName, GrabStyle> = { Indy: INDY, Mute: MUTE, Melon: MELON, Method: METHOD };

export const CHANNELS = Object.keys(RIDE) as Channel[];

/** Blend `into` toward `key` by `w`. */
export function mixPose(into: Pose, key: Readonly<Pose>, w: number): void {
  if (w <= 0) return;
  for (const c of CHANNELS) into[c] += (key[c] - into[c]) * w;
}

/** Channels that change sign when the rider leads with the other foot. */
const FLIPS: readonly Channel[] = [
  "boardPitch", "boardYaw", "hipX", "hipYaw", "hipRoll", "spineYaw", "spineRoll", "headYaw", "headRoll",
];

/** Blend between a pose (`lead` = 1) and its mirror image (`lead` = -1). */
export function facePose(p: Pose, lead: number): void {
  const w = (1 - lead) / 2;
  for (const c of FLIPS) p[c] *= lead;
  const { leadX, leadY, leadZ, rearX, rearY, rearZ } = p;
  p.leadX += (-rearX - leadX) * w;
  p.leadY += (rearY - leadY) * w;
  p.leadZ += (rearZ - leadZ) * w;
  p.rearX += (-leadX - rearX) * w;
  p.rearY += (leadY - rearY) * w;
  p.rearZ += (leadZ - rearZ) * w;
}
