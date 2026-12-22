// The skeleton and its solver: pose channels in, joint transforms out. Pure
// maths, no scene graph, so every pose can be tested in Node.
//
// Rig space: origin where the board's base touches the snow, +X toward the
// nose, +Y up off the board, +Z toward the toes. "L" limbs are on the nose
// side, "R" on the tail side.

import { Euler, Matrix4, Quaternion, Vector3 } from "three";

export const BONES = [
  "pelvis", "spine", "chest", "head",
  "upperArmL", "foreArmL", "handL", "upperArmR", "foreArmR", "handR",
  "thighL", "shinL", "footL", "thighR", "shinR", "footR",
  // Halfway bones: they turn half as far as the joint they sit on, which is
  // what keeps sleeves and trousers from collapsing at a deep bend
  "shoulderL", "elbowL", "shoulderR", "elbowR", "hipL", "kneeL", "hipR", "kneeR",
] as const;
export type BoneName = (typeof BONES)[number];

/** Radians and metres. Yaw turns toward the nose, pitch leans over the toes, roll leans to the tail. */
export interface Pose {
  boardY: number;
  boardZ: number;
  boardRoll: number;
  boardPitch: number;
  boardYaw: number;
  hipX: number;
  hipY: number;
  hipZ: number;
  hipYaw: number;
  hipPitch: number;
  hipRoll: number;
  /** Chest relative to the pelvis. */
  spineYaw: number;
  spinePitch: number;
  spineRoll: number;
  /** Head relative to the chest. */
  headYaw: number;
  headPitch: number;
  headRoll: number;
  /** Hand positions relative to the chest. */
  leadX: number;
  leadY: number;
  leadZ: number;
  rearX: number;
  rearY: number;
  rearZ: number;
}
export type Channel = keyof Pose;

/** Which hand takes the board, and where. `edge` is +1 for toes, -1 for heels. */
export interface Grip {
  hand: "L" | "R";
  x: number;
  edge: 1 | -1;
}

export interface Joint {
  pos: Vector3;
  quat: Quaternion;
}

export interface Rig extends Record<BoneName, Joint> {
  board: Joint;
}

export const BODY = {
  spineUp: 0.12,
  chestUp: 0.16,
  neckUp: 0.25,
  shoulderX: 0.165,
  shoulderY: 0.19,
  hipX: 0.095,
  hipDrop: 0.02,
  thigh: 0.39,
  shin: 0.37,
  upperArm: 0.27,
  foreArm: 0.25,
  /** Board top above its base. */
  deck: 0.018,
  /** Ankle joint above the board top. */
  ankle: 0.105,
  stance: 0.27,
  boardHalfWidth: 0.128,
} as const;

/** Where the mitten closes, in hand space; x points at the palm. */
const PALM_X = 0.026;
const PALM_Y = -0.08;
/** How far the gripping hand tips outward from the board's up. */
const GRIP_TILT = 0.5;
/** Duck stance: toes point slightly out. */
const DUCK = 0.2;
const REACH = 0.998;
const REACH_PASSES = 6;

const Y = new Vector3(0, 1, 0);
const euler = new Euler();
const m = new Matrix4();
const q = new Quaternion();
const dir = new Vector3();
const bend = new Vector3();
const ax = new Vector3();
const ay = new Vector3();
const az = new Vector3();
const pole = new Vector3();
const target = new Vector3();
const grab = new Vector3();
const gripQuat = new Quaternion();
const shift = new Vector3();
const hip = new Vector3();

export function createRig(): Rig {
  const rig: Partial<Rig> = {};
  for (const name of [...BONES, "board"] as const) rig[name] = { pos: new Vector3(), quat: new Quaternion() };
  return rig as Rig;
}

const turn = (out: Quaternion, yaw: number, pitch: number, roll: number) =>
  out.setFromEuler(euler.set(pitch, yaw, roll, "YXZ"));

/** Places `child` at an offset in `parent`'s space. */
function hang(child: Joint, parent: Joint, x: number, y: number, z: number): void {
  child.pos.set(x, y, z).applyQuaternion(parent.quat).add(parent.pos);
}

/** Orientation whose +Y runs from `below` to `above`, with +Z as near `front` as it can be. */
function aim(out: Quaternion, above: Vector3, below: Vector3, front: Vector3): void {
  ay.subVectors(above, below).normalize();
  az.copy(front).addScaledVector(ay, -front.dot(ay)).normalize();
  ax.crossVectors(ay, az);
  out.setFromRotationMatrix(m.makeBasis(ax, ay, az));
}

/** Analytic two-bone reach. Places `lower.pos` at the middle joint and `end.pos` as near `to` as it goes. */
export function reach(upper: Joint, lower: Joint, end: Joint, to: Vector3, a: number, b: number, toward: Vector3): void {
  dir.subVectors(to, upper.pos);
  const full = dir.length();
  const d = Math.min(Math.max(full, 0.05), (a + b) * REACH);
  dir.divideScalar(full || 1);
  bend.copy(toward).addScaledVector(dir, -toward.dot(dir)).normalize();
  const along = (a * a + d * d - b * b) / (2 * d);
  const out = Math.sqrt(Math.max(a * a - along * along, 0));
  lower.pos.copy(upper.pos).addScaledVector(dir, along).addScaledVector(bend, out);
  end.pos.copy(upper.pos).addScaledVector(dir, d);
  aim(upper.quat, upper.pos, lower.pos, bend);
  aim(lower.quat, lower.pos, end.pos, bend);
}

/** The point on the board's edge a grip is holding, in rig space. */
export function edgePoint(rig: Rig, grip: Readonly<Grip>, out: Vector3): Vector3 {
  return out
    .set(grip.x, BODY.deck / 2, grip.edge * BODY.boardHalfWidth)
    .applyQuaternion(rig.board.quat)
    .add(rig.board.pos);
}

/** The middle of a closed mitten, in rig space. */
export function palmPoint(rig: Rig, hand: "L" | "R", out: Vector3): Vector3 {
  const j = hand === "L" ? rig.handL : rig.handR;
  return out.set(hand === "L" ? PALM_X : -PALM_X, PALM_Y, 0).applyQuaternion(j.quat).add(j.pos);
}

function placeTorso(p: Readonly<Pose>, rig: Rig): void {
  const { pelvis, spine, chest, head, upperArmL, upperArmR, thighL, thighR } = rig;
  hang(spine, pelvis, 0, BODY.spineUp, 0);
  turn(q, p.spineYaw / 2, p.spinePitch / 2, p.spineRoll / 2);
  spine.quat.multiplyQuaternions(pelvis.quat, q);
  hang(chest, spine, 0, BODY.chestUp, 0);
  turn(q, p.spineYaw, p.spinePitch, p.spineRoll);
  chest.quat.multiplyQuaternions(pelvis.quat, q);
  hang(head, chest, 0, BODY.neckUp, 0);
  turn(q, p.headYaw, p.headPitch, p.headRoll);
  head.quat.multiplyQuaternions(chest.quat, q);
  hang(upperArmL, chest, BODY.shoulderX, BODY.shoulderY, 0);
  hang(upperArmR, chest, -BODY.shoulderX, BODY.shoulderY, 0);
  hang(thighL, pelvis, BODY.hipX, -BODY.hipDrop, 0);
  hang(thighR, pelvis, -BODY.hipX, -BODY.hipDrop, 0);
}

/** Returns true if the body had to move. */
function keepFootInReach(pelvis: Joint, foot: Joint, hipX: number): boolean {
  hip.set(hipX, -BODY.hipDrop, 0).applyQuaternion(pelvis.quat).add(pelvis.pos);
  shift.subVectors(foot.pos, hip);
  const d = shift.length();
  const leg = (BODY.thigh + BODY.shin) * 0.985;
  if (d <= leg) return false;
  pelvis.pos.addScaledVector(shift, (d - leg) / d);
  return true;
}

/** Pull the body in until the gripping hand and both feet can all reach the board. */
function keepInReach(p: Readonly<Pose>, rig: Rig, grip: Readonly<Grip>, grabWeight: number): void {
  const { pelvis } = rig;
  const shoulder = grip.hand === "L" ? rig.upperArmL : rig.upperArmR;
  const arm = (BODY.upperArm + BODY.foreArm) * 0.985;
  for (let i = 0; i < REACH_PASSES; i++) {
    placeTorso(p, rig);
    let moved = false;
    if (grabWeight > 0) {
      shift.subVectors(grab, shoulder.pos);
      const d = shift.length();
      if (d > arm) {
        pelvis.pos.addScaledVector(shift, (grabWeight * (d - arm)) / d);
        moved = true;
      }
    }
    moved = keepFootInReach(pelvis, rig.footL, BODY.hipX) || moved;
    moved = keepFootInReach(pelvis, rig.footR, -BODY.hipX) || moved;
    if (!moved) return;
  }
  placeTorso(p, rig);
}

function solveArm(p: Readonly<Pose>, rig: Rig, hand: "L" | "R", grabWeight: number): void {
  const left = hand === "L";
  const side = left ? 1 : -1;
  const upper = left ? rig.upperArmL : rig.upperArmR;
  const lower = left ? rig.foreArmL : rig.foreArmR;
  const end = left ? rig.handL : rig.handR;
  target.set(left ? p.leadX : p.rearX, left ? p.leadY : p.rearY, left ? p.leadZ : p.rearZ);
  target.applyQuaternion(rig.chest.quat).add(rig.chest.pos).lerp(grab, grabWeight);
  // Elbows hang down, out, and behind
  pole.set(side * 0.55, -0.7, -0.6).applyQuaternion(rig.chest.quat);
  reach(upper, lower, end, target, BODY.upperArm, BODY.foreArm, pole);
  end.quat.copy(lower.quat).slerp(gripQuat, grabWeight);
}

/** Works out where the wrist goes, and how it turns, to hold the edge. */
function planGrip(rig: Rig, grip: Readonly<Grip>): void {
  const { board } = rig;
  const side = grip.hand === "L" ? 1 : -1;
  // Palm faces the board's centre line; fingers wrap down over the edge
  ax.set(0, 0, -side * grip.edge);
  ay.set(0, Math.cos(GRIP_TILT), grip.edge * Math.sin(GRIP_TILT));
  ax.addScaledVector(ay, -ax.dot(ay)).normalize();
  az.crossVectors(ax, ay);
  gripQuat.setFromRotationMatrix(m.makeBasis(ax, ay, az)).premultiply(board.quat);
  edgePoint(rig, grip, grab);
  grab.sub(target.set(side * PALM_X, PALM_Y, 0).applyQuaternion(gripQuat));
}

function solveLeg(rig: Rig, side: 1 | -1): void {
  const upper = side > 0 ? rig.thighL : rig.thighR;
  const lower = side > 0 ? rig.shinL : rig.shinR;
  const end = side > 0 ? rig.footL : rig.footR;
  // Knees track over the toes, pushed slightly apart
  pole.set(side * 0.35, 0.25, 1).applyQuaternion(rig.board.quat);
  reach(upper, lower, end, target.copy(end.pos), BODY.thigh, BODY.shin, pole);
}

/** Fill `rig` from a pose. `grabWeight` 0..1 blends one hand onto the board. */
export function solveRig(p: Readonly<Pose>, grip: Readonly<Grip>, grabWeight: number, rig: Rig): Rig {
  const { board, pelvis } = rig;
  board.pos.set(0, p.boardY, p.boardZ);
  turn(board.quat, p.boardYaw, p.boardRoll, p.boardPitch);
  hang(rig.footL, board, BODY.stance, BODY.deck + BODY.ankle, -0.015);
  hang(rig.footR, board, -BODY.stance, BODY.deck + BODY.ankle, -0.015);
  rig.footL.quat.copy(board.quat).multiply(q.setFromAxisAngle(Y, DUCK));
  rig.footR.quat.copy(board.quat).multiply(q.setFromAxisAngle(Y, -DUCK));

  pelvis.pos.set(p.hipX, p.hipY, p.hipZ);
  turn(pelvis.quat, p.hipYaw, p.hipPitch, p.hipRoll);
  planGrip(rig, grip);
  keepInReach(p, rig, grip, grabWeight);
  solveArm(p, rig, "L", grip.hand === "L" ? grabWeight : 0);
  solveArm(p, rig, "R", grip.hand === "R" ? grabWeight : 0);
  solveLeg(rig, 1);
  solveLeg(rig, -1);
  return rig;
}

const HALFWAY: readonly [BoneName, BoneName, BoneName][] = [
  ["shoulderL", "chest", "upperArmL"], ["elbowL", "upperArmL", "foreArmL"],
  ["shoulderR", "chest", "upperArmR"], ["elbowR", "upperArmR", "foreArmR"],
  ["hipL", "pelvis", "thighL"], ["kneeL", "thighL", "shinL"],
  ["hipR", "pelvis", "thighR"], ["kneeR", "thighR", "shinR"],
];

/** The pose the body is sculpted in: symmetric, every joint half bent, so no joint ever strays far from it. */
const BIND_POSE: Pose = {
  boardY: 0, boardZ: 0, boardRoll: 0, boardPitch: 0, boardYaw: 0,
  hipX: 0, hipY: 0.74, hipZ: -0.05, hipYaw: 0, hipPitch: 0.12, hipRoll: 0,
  spineYaw: 0, spinePitch: 0.02, spineRoll: 0, headYaw: 0, headPitch: -0.1, headRoll: 0,
  leadX: 0.45, leadY: -0.04, leadZ: 0.16, rearX: -0.45, rearY: -0.04, rearZ: 0.16,
};

function solveBind(): Rig {
  const rig = solveRig(BIND_POSE, { hand: "L", x: 0, edge: 1 }, 0, createRig());
  for (const [half, , child] of HALFWAY) {
    rig[half].pos.copy(rig[child].pos);
    rig[half].quat.copy(rig[child].quat);
  }
  return rig;
}

export const BIND: Readonly<Rig> = solveBind();

const REST_TURN = HALFWAY.map(([, parent, child]) =>
  BIND[parent].quat.clone().invert().multiply(BIND[child].quat)
);

/** Fill in the halfway bones once the rest of the rig is solved. */
export function solveHalfway(rig: Rig): void {
  for (let i = 0; i < HALFWAY.length; i++) {
    const [half, parent, child] = HALFWAY[i]!;
    rig[half].pos.copy(rig[child].pos);
    rig[half].quat.multiplyQuaternions(rig[parent].quat, REST_TURN[i]!).slerp(rig[child].quat, 0.5);
  }
}
