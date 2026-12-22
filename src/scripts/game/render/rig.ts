import type { Point } from "./world.ts";

/**
 * The fighters' skeleton. Pure numbers in, joint positions out: no canvas here.
 *
 * Everything is measured in the figure's own frame: x forward (toward the other
 * fighter), y down, origin on the floor at the figure's station. "near" is the
 * side facing the audience (the rear hand and rear foot), "far" is the lead.
 */
export const REST = {
  /** Hips. y is how far they have sunk from standing straight. */
  hipX: 0, hipY: 0, pelvis: 0.8,
  /**
   * Torso: forward lean and a backward-positive bow in the spine, then the turn
   * of the shoulders: π/2 square to the audience, 0 in profile, negative once
   * the near shoulder has been thrown past the far one.
   */
  lean: 0, bow: 0, yaw: 0.9,
  headX: 0, headY: 0, nod: 0,
  /** Glove centres measured from the base of the neck. */
  nearX: 38, nearY: 0, farX: 76, farY: -16,
  /** Elbow swivel around the shoulder-to-glove line: 1 below it, -1 above it. */
  nearElbow: 1, farElbow: 1,
  /** How completely each glove has gone to the figure's target. */
  nearAim: 0, farAim: 0,
  nearWrist: 0, farWrist: 0,
  footF: 52, footR: -60, liftF: 0, liftR: 0, heelF: 0, heelR: 0.3,
  /** Face: 0 to 1. */
  mouth: 0, wince: 0, squash: 0,
  /** Whole figure moved along the floor. */
  travel: 0,
};

export type Pose = Record<keyof typeof REST, number>;
export const POSE_KEYS = Object.keys(REST) as (keyof Pose)[];

export const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
export const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;

/** Writes the blend of two poses into `out`, which may be either of them. */
export function blendPose(out: Pose, from: Pose, to: Pose, amount: number): Pose {
  for (const key of POSE_KEYS) out[key] = mix(from[key], to[key], amount);
  return out;
}

export type Ease = (t: number) => number;
/** Full speed to the very end: a glove must not slow down before it lands. */
export const linear: Ease = (t) => t;
/** Fast start, soft landing: strikes leaving the shoulder, bodies settling. */
export const easeOut: Ease = (t) => 1 - (1 - t) ** 3;
/** Slow start, fast finish: falling, and the drive into a punch. */
export const easeIn: Ease = (t) => t * t * t;
export const easeInOut: Ease = (t) => t * t * (3 - 2 * t);
/** Goes a tenth too far and comes back. */
export const easeOver: Ease = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

export interface Key { at: number; pose: Pose; ease: Ease }

/** The pose at a time on a keyframed track. Holds the first and last keys. */
export function samplePose(out: Pose, keys: readonly Key[], time: number, snap = false): Pose {
  let index = 0;
  while (index < keys.length - 1 && keys[index + 1].at <= time) index++;
  const from = keys[index];
  const to = keys[index + 1];
  if (!to || snap || time <= from.at) return blendPose(out, from.pose, from.pose, 0);
  return blendPose(out, from.pose, to.pose, to.ease((time - from.at) / (to.at - from.at)));
}

/** What is left of a pose change after `time`, for a move that settles in `settle` seconds. */
export function settleFactor(time: number, settle: number): number {
  const x = (6.6 * time) / settle;
  return x > 12 ? 0 : (1 + x) * Math.exp(-x);
}

/** A damped spring for cloth and hair, stepped finely enough to stay stable. */
export interface Spring { value: number; velocity: number }
export function stepSpring(spring: Spring, target: number, dt: number, stiffness = 170, damping = 13): void {
  for (let left = dt; left > 0; left -= 1 / 120) {
    const step = Math.min(left, 1 / 120);
    spring.velocity += ((target - spring.value) * stiffness - spring.velocity * damping) * step;
    spring.value += spring.velocity * step;
  }
}

/**
 * Two-bone IK. Writes the middle joint, and pulls `end` in when it is out of
 * reach so a limb never stretches. `swivel` turns the bend around the line from
 * start to end, as seen from the side: 1 and -1 are the two flat solutions, and
 * anything between points the joint toward the audience, so it can cross over
 * without popping.
 */
export function solveLimb(start: Point, end: Point, upper: number, lower: number, swivel: number, joint: Point): void {
  let dx = end.x - start.x;
  let dy = end.y - start.y;
  let distance = Math.hypot(dx, dy);
  if (distance < 0.001) { dx = 0; dy = distance = 0.001; }
  dx /= distance;
  dy /= distance;
  const reach = clamp(distance, Math.abs(upper - lower) + 0.01, upper + lower - 0.01);
  if (distance > reach) {
    end.x = start.x + dx * reach;
    end.y = start.y + dy * reach;
  }
  const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
  const out = Math.sqrt(Math.max(0, upper * upper - along * along)) * swivel;
  joint.x = start.x + dx * along - dy * out;
  joint.y = start.y + dy * along + dx * out;
}

/** Bone lengths of one figure at scale 1. */
export interface Build {
  scale: number;
  thigh: number;
  shin: number;
  spine: number;
  neck: number;
  upperArm: number;
  /** Elbow to the middle of the glove, not to the wrist. */
  forearm: number;
  shoulders: number;
  hips: number;
}

/** Ankle above the floor in a flat boot. */
const ANKLE = 15;

const point = (): Point => ({ x: 0, y: 0 });
export const createJoints = () => ({
  hip: point(), waist: point(), neck: point(), head: point(),
  /** Radians, clockwise on a figure facing right: how far the skull is tipped forward. */
  headTurn: 0, lean: 0, yaw: 0,
  nearShoulder: point(), nearElbow: point(), nearGlove: point(),
  farShoulder: point(), farElbow: point(), farGlove: point(),
  nearHip: point(), nearKnee: point(), nearAnkle: point(),
  farHip: point(), farKnee: point(), farAnkle: point(),
});
export type Joints = ReturnType<typeof createJoints>;

/** Resolves a pose into joints. `target` is where an aimed glove goes, in the figure's frame. */
export function solve(joints: Joints, pose: Pose, build: Build, target: Point): void {
  const { scale } = build;
  const { hip, waist, neck, head } = joints;
  hip.x = pose.travel + pose.hipX * scale;
  hip.y = -(ANKLE + build.shin + build.thigh) * scale + pose.hipY * scale;

  const upX = Math.sin(pose.lean);
  const upY = -Math.cos(pose.lean);
  const spine = build.spine * scale;
  neck.x = hip.x + upX * spine;
  neck.y = hip.y + upY * spine;
  // The bow pushes the middle of the back out behind the straight line.
  waist.x = (hip.x + neck.x) / 2 + upY * pose.bow * scale;
  waist.y = (hip.y + neck.y) / 2 - upX * pose.bow * scale;
  const headUp = build.neck + pose.headY;
  head.x = neck.x + (upX * headUp - upY * pose.headX) * scale;
  head.y = neck.y + (upY * headUp + upX * pose.headX) * scale;
  joints.headTurn = pose.lean + pose.nod;
  joints.lean = pose.lean;
  joints.yaw = pose.yaw;

  // Shoulders hang a little below the neck and swing across it with the yaw.
  const across = build.shoulders * Math.sin(pose.yaw) * scale;
  const depth = 5 * Math.cos(pose.yaw) * scale;
  const drop = 15 * scale;
  joints.nearShoulder.x = neck.x - upX * drop + upY * across;
  joints.nearShoulder.y = neck.y - upY * drop - upX * across + depth;
  joints.farShoulder.x = neck.x - upX * drop - upY * across;
  joints.farShoulder.y = neck.y - upY * drop + upX * across - depth;

  const hand = (out: Point, x: number, y: number, aim: number) => {
    out.x = mix(neck.x + x * scale, target.x, aim);
    out.y = mix(neck.y + y * scale, target.y, aim);
  };
  hand(joints.nearGlove, pose.nearX, pose.nearY, pose.nearAim);
  hand(joints.farGlove, pose.farX, pose.farY, pose.farAim);
  const upper = build.upperArm * scale;
  const fore = build.forearm * scale;
  solveLimb(joints.nearShoulder, joints.nearGlove, upper, fore, pose.nearElbow, joints.nearElbow);
  solveLimb(joints.farShoulder, joints.farGlove, upper, fore, pose.farElbow, joints.farElbow);

  const stance = build.hips * Math.sin(pose.pelvis) * scale;
  joints.nearHip.x = hip.x - stance;
  joints.farHip.x = hip.x + stance;
  joints.nearHip.y = joints.farHip.y = hip.y;
  const leg = (build.thigh + build.shin) * scale - 0.1;
  // Lifting the heel rolls the ankle up and over the ball of the foot. A foot
  // the hips have left behind drags along the floor instead of coming off it.
  const ankle = (out: Point, from: Point, foot: number, lift: number, heel: number) => {
    out.y = -(ANKLE + lift + Math.sin(Math.abs(heel)) * 24) * scale;
    const spread = Math.sqrt(Math.max(0, leg * leg - (out.y - from.y) ** 2));
    out.x = clamp(pose.travel + (foot + Math.sin(heel) * 9) * scale, from.x - spread, from.x + spread);
  };
  ankle(joints.nearAnkle, joints.nearHip, pose.footR, pose.liftR, pose.heelR);
  ankle(joints.farAnkle, joints.farHip, pose.footF, pose.liftF, pose.heelF);
  solveLimb(joints.nearHip, joints.nearAnkle, build.thigh * scale, build.shin * scale, -1, joints.nearKnee);
  solveLimb(joints.farHip, joints.farAnkle, build.thigh * scale, build.shin * scale, -1, joints.farKnee);
}

/** Half-widths along a limb: position (0 root, 1 joint, 2 end), front edge, back edge. */
export type Profile = readonly (readonly [at: number, front: number, back: number])[];

/** The stretch either side of a joint that bends as a curve instead of a corner. */
const ROUND = 0.24;

/**
 * A limb as one continuous muscle shape around its two bones. `at` finds any
 * point on it from a position along the limb and across it (1 is the front
 * edge, -1 the back), so outlines, cuffs, stripes and shadows all share one
 * surface and can never come apart.
 */
export class Limb {
  root: Point = point();
  joint: Point = point();
  end: Point = point();
  profile: Profile;
  width = 1;

  constructor(profile: Profile) {
    this.profile = profile;
  }

  set(root: Point, joint: Point, end: Point, width: number): void {
    this.root = root;
    this.joint = joint;
    this.end = end;
    this.width = width;
  }

  /** How squarely the front edge of the upper (0) or lower (1) bone faces a direction. */
  facing(bone: 0 | 1, x: number, y: number): number {
    const from = bone ? this.joint : this.root;
    const to = bone ? this.end : this.joint;
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    return ((to.y - from.y) * x + (from.x - to.x) * y) / length;
  }

  at(along: number, across: number, out: Point): Point {
    const { root, joint, end } = this;
    // The two bones meet in one quadratic; the tangent turns evenly through it.
    const turn = clamp((along - 1 + ROUND) / (2 * ROUND));
    let x: number;
    let y: number;
    if (turn <= 0) {
      x = mix(root.x, joint.x, along);
      y = mix(root.y, joint.y, along);
    } else if (turn >= 1) {
      x = mix(joint.x, end.x, along - 1);
      y = mix(joint.y, end.y, along - 1);
    } else {
      const a = (1 - turn) ** 2 * ROUND;
      const b = turn ** 2 * ROUND;
      x = joint.x + (root.x - joint.x) * a + (end.x - joint.x) * b;
      y = joint.y + (root.y - joint.y) * a + (end.y - joint.y) * b;
    }
    const upper = Math.hypot(joint.x - root.x, joint.y - root.y) || 1;
    const lower = Math.hypot(end.x - joint.x, end.y - joint.y) || 1;
    let dx = mix((joint.x - root.x) / upper, (end.x - joint.x) / lower, turn);
    let dy = mix((joint.y - root.y) / upper, (end.y - joint.y) / lower, turn);
    const length = Math.hypot(dx, dy) || 1;
    dx /= length;
    dy /= length;

    let index = 0;
    while (index < this.profile.length - 2 && this.profile[index + 1][0] < along) index++;
    const near = this.profile[index];
    const next = this.profile[index + 1];
    const amount = clamp((along - near[0]) / (next[0] - near[0]));
    const side = across > 0 ? 1 : 2;
    const offset = mix(near[side], next[side], amount) * this.width * across;
    // Inside a bend both edges stop where they meet, so flesh creases instead of
    // folding through itself. ax, ay points from the joint into the bend.
    const ax = (root.x - joint.x) / upper + (end.x - joint.x) / lower;
    const ay = (root.y - joint.y) / upper + (end.y - joint.y) / lower;
    const inward = (dy * ax - dx * ay) * offset > 0;
    if (inward) {
      const cos = ((root.x - joint.x) * (end.x - joint.x) + (root.y - joint.y) * (end.y - joint.y)) / (upper * lower);
      const open = Math.sqrt((1 - cos) / Math.max(0.001, 1 + cos));
      const to = along < 1 ? root : end;
      const bone = along < 1 ? upper : lower;
      const crease = Math.min(bone * 0.7, Math.abs(offset) / Math.max(open, 0.01));
      const back = Math.max(Math.abs(along - 1) * bone, crease);
      const ux = (to.x - joint.x) / bone;
      const uy = (to.y - joint.y) / bone;
      const sign = along < 1 ? -offset : offset;
      out.x = joint.x + ux * back + uy * sign;
      out.y = joint.y + uy * back - ux * sign;
      return out;
    }
    out.x = x + dy * offset;
    out.y = y - dx * offset;
    return out;
  }
}
