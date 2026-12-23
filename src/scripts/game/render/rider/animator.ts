// Turns a stream of Frames into a moving rider: picks and mixes key poses,
// springs between them, and places the result on the snow or in the air.
// Everything is read off the Frame alone, so the ghost and the replays, which
// get no events, move exactly like the live rider.

import { Quaternion, Vector3 } from "three/webgpu";
import type { Frame } from "../../sim/frame";
import { smoothstep } from "../../math";
import { R, S_FLAT, S_TRANS } from "../../sim/pipe";
import type { Phase } from "../../sim/state";
import { T } from "../../sim/tuning";
import {
  airFrame, clearance, createFlight, edgeAngle, flightProgress, planFlight, rideFrame, stanceFor, travel,
} from "./flight";
import {
  ABSORB, CELEBRATE, CHANNELS, COMPRESS, EXTEND, FLOAT, GRABS, RIDE, SPOT, TUCK, TUMBLE,
  facePose, mixPose, type GrabStyle,
} from "./poses";
import { createRig, solveHalfway, solveRig, type BoneName, type Grip, type Pose } from "./rig";
import { SpringStep } from "./spring";

/** A jump in run time longer than this is a cut (drop-in, replay rewind), not motion. */
const CUT = 0.25;
/** An air needs at least this much launch before its landing is worth a raised fist. */
const PROUD_LAUNCH = 12;
const HARDEST_LAUNCH = 22;
/** How far an edge bites into the snow. */
const BITE = 0.006;
/** Height the body turns around when it tumbles. */
const TUMBLE_PIVOT = 0.42;

/** Points that must stay out of the snow in a tumble: bone, offset, radius. */
const CONTACTS: readonly (readonly [BoneName | "board", number, number, number, number])[] = [
  ["head", 0, 0.14, 0, 0.14], ["chest", 0, 0.1, 0, 0.15], ["pelvis", 0, 0, 0, 0.15],
  ["shoulderL", 0, 0, 0, 0.08], ["shoulderR", 0, 0, 0, 0.08], ["elbowL", 0, 0, 0, 0.065], ["elbowR", 0, 0, 0, 0.065],
  ["handL", 0, -0.07, 0, 0.05], ["handR", 0, -0.07, 0, 0.05], ["kneeL", 0, 0, 0, 0.09], ["kneeR", 0, 0, 0, 0.09],
  ["board", 0.76, 0.07, 0, 0.01], ["board", -0.76, 0.07, 0, 0.01],
  ];
/** The running edge, sampled along its length: x, z. */
const EDGES: readonly (readonly [number, number])[] = [
  [0.58, 0.145], [0.3, 0.134], [0, 0.128], [-0.3, 0.134], [-0.58, 0.145],
  [0.58, -0.145], [0.3, -0.134], [0, -0.128], [-0.3, -0.134], [-0.58, -0.145],
];

const roll = new Quaternion();
const ROLL_AXIS = new Vector3(1, 0, 0);
const IDENTITY = new Quaternion();
const q = new Quaternion();
const point = new Vector3();
const gaze = new Vector3();

/** One springy number. */
class Value {
  x = 0;
  private v = 0;
  set(x: number): void {
    this.x = x;
    this.v = 0;
  }
  step(k: SpringStep, to: number): number {
    const x = k.position(this.x, this.v, to);
    this.v = k.velocity(this.x, this.v, to);
    return (this.x = x);
  }
}

export class Animator {
  readonly rig = createRig();
  /** World placement of rig space. */
  readonly position = new Vector3();
  readonly orientation = new Quaternion();
  /** Curvature of the board, 1/m: hugs the transition, springs in the air. */
  readonly bend = new Value();
  /** True on the first frame after a cut: secondary motion should start over. */
  cut = true;

  private readonly body = new SpringStep(15, 0.78);
  private readonly quick = new SpringStep(22, 0.9);
  private readonly slow = new SpringStep(8, 0.95);
  private readonly pose: Pose = { ...RIDE };
  private readonly speed: Pose = { ...RIDE };
  private readonly target: Pose = { ...RIDE };

  private readonly flight = createFlight();
  private phase: Phase = "riding";
  private lastTime = NaN;
  private lastChain = 1;
  private clock = 0;

  /** 1 riding regular, left foot leading; -1 riding switch. */
  private stance: 1 | -1 = 1;
  private readonly lead = new Value();
  private readonly edge = new Value();
  private readonly grab = new Value();
  private style: GrabStyle = GRABS.Method;
  private readonly grip: Grip = { ...GRABS.Method.grip };

  /** Leftover turn from the last change of phase, melting away. */
  private readonly slip = new Quaternion();
  private slipRate = 9;
  private lift = 0;
  private tumbleDir = 1;

  private sinceLanding = 10;
  private impact = 0;
  private sketchy = false;
  /** This landing topped everything else in the run. */
  private proud = false;
  private bestFeat = 0;

  constructor(private readonly breathes: boolean) {}

  /** What the hand is doing, 0..1. */
  get grabWeight(): number {
    return Math.min(Math.max(this.grab.x, 0), 1);
  }
  get gripping(): Readonly<Grip> {
    return this.grip;
  }

  /** Even a one-step seek must ignore the previous pose and reset the scarf. */
  resetPose(): void {
    this.lastTime = NaN;
    this.clock = 0;
    this.impact = 0;
    this.tumbleDir = 1;
    this.orientation.identity();
    this.rig.chest.quat.identity();
  }

  update(f: Readonly<Frame>, dt: number): void {
    this.cut = !(f.time >= this.lastTime && f.time - this.lastTime < CUT);
    if (this.cut) this.restart(f);
    else if (f.phase !== this.phase) this.changePhase(f);
    this.phase = f.phase;
    this.lastTime = f.time;
    this.lastChain = f.chain;
    this.clock += dt;
    this.sinceLanding += dt;

    this.body.prepare(dt);
    this.quick.prepare(dt);
    this.slow.prepare(dt);
    if (this.cut) this.lead.set(this.stance);
    else this.lead.step(this.slow, this.stance);

    this.chooseGrab(f);
    this.block(f);
    this.settle();
    this.orient(f, dt);
    solveRig(this.pose, this.grip, this.grabWeight, this.rig);
    solveHalfway(this.rig);
    this.place(f, dt);
  }

  private restart(f: Readonly<Frame>): void {
    this.stance = 1;
    if (f.phase === "air") planFlight(f.side, f.launchSpeed, this.flight);
    this.slip.identity();
    this.grab.set(f.grabbing && f.grab ? 1 : 0);
    this.edge.set(0);
    this.bend.set(0);
    this.lift = 0;
    this.sinceLanding = 10;
    this.sketchy = false;
    this.proud = false;
    this.bestFeat = 0;
  }

  private changePhase(f: Readonly<Frame>): void {
    if (f.phase === "air") {
      planFlight(f.side, f.launchSpeed, this.flight);
      this.slipRate = 9;
    } else if (this.phase === "air") {
      const clean = f.chain > this.lastChain;
      this.sinceLanding = 0;
      this.impact = Math.min(f.launchSpeed / HARDEST_LAUNCH, 1);
      this.sketchy = f.phase === "riding" && !clean;
      const feat = f.launchSpeed * (180 + Math.abs(f.netRot));
      this.proud = clean && f.launchSpeed > PROUD_LAUNCH && feat > this.bestFeat;
      if (clean) this.bestFeat = Math.max(this.bestFeat, feat);
      this.slipRate = clean ? 11 : 6;
      this.stance = stanceFor(this.orientation, f);
      // Momentum carries the body over the edge that caught
      point.set(0, 0, 1).applyQuaternion(this.orientation);
      this.tumbleDir = point.dot(travel(f, gaze)) >= 0 ? 1 : -1;
    }
    // Carry the old attitude across the change, then let it melt into the new one
    this.frameFor(f, q);
    this.slip.copy(this.orientation).multiply(q.invert());
  }

  private frameFor(f: Readonly<Frame>, out: Quaternion): Quaternion {
    if (f.phase === "air") return airFrame(f, this.flight, this.stance, out);
    return rideFrame(f, this.stance, out).multiply(rolled(this.edge.x));
  }

  private orient(f: Readonly<Frame>, dt: number): void {
    const riding = f.phase !== "air";
    let edge = riding ? edgeAngle(f, this.stance) : 0;
    if (f.phase === "down") edge = 0;
    if (this.sketchy) edge += 0.2 * Math.exp(-2.6 * this.sinceLanding) * Math.sin(9 * this.sinceLanding);
    if (this.cut) this.edge.set(edge);
    else this.edge.step(this.body, edge);

    this.slip.slerp(IDENTITY, 1 - Math.exp(-this.slipRate * dt));
    this.frameFor(f, this.orientation).premultiply(this.slip);

    // Snow bends the board to its own curve; in the air it springs back past flat
    const curved = riding && Math.abs(f.s) > S_FLAT && Math.abs(f.s) < S_TRANS;
    point.set(1, 0, 0).applyQuaternion(this.orientation);
    this.bend.step(this.quick, curved ? (1 - point.z * point.z) / R : riding ? 0.02 : -0.06);
  }

  /** 1 at a hard touchdown, gone in about half a second. */
  private get absorb(): number {
    return this.impact * Math.exp(-5.5 * this.sinceLanding);
  }

  private chooseGrab(f: Readonly<Frame>): void {
    if (f.grabbing && f.grab) {
      this.style = GRABS[f.grab];
      const { grip } = this.style;
      this.grip.edge = grip.edge;
      this.grip.x = grip.x * this.stance;
      this.grip.hand = (grip.hand === "L") === this.stance > 0 ? "L" : "R";
    }
    if (!this.cut) this.grab.step(this.body, f.grabbing && f.grab ? 1 : 0);
  }

  /** Mix this frame's target pose. */
  private block(f: Readonly<Frame>): void {
    const t = this.target;
    Object.assign(t, RIDE);
    if (f.phase === "air") this.blockAir(f, t);
    else if (f.phase === "down") this.blockDown(f, t);
    else this.blockRide(f, t);
    mixPose(t, this.style.pose, this.grabWeight);
    facePose(t, this.lead.x);
    if (f.phase === "air") this.leadSpin(f, t);
    else if (f.phase === "riding") this.windUp(f, t);
  }

  private blockRide(f: Readonly<Frame>, t: Pose): void {
    const a = Math.abs(f.s);
    const moving = smoothstep(0.5, 5, Math.abs(f.v));
    const climbed = Math.min(Math.max((a - S_FLAT) / (S_TRANS - S_FLAT), 0), 1);
    // Pumping is standing up against the curve: load before it, tall by the end of it
    const driven = Math.sign(f.v) === Math.sign(f.s) ? climbed : 1 - climbed;
    const crouch = f.pumping ? 1 - smoothstep(0.05, 0.8, a > S_FLAT ? driven : 0) : 0.45;
    const c = 0.35 + (crouch - 0.35) * moving;
    mixPose(t, EXTEND, 1 - smoothstep(0, 0.45, c));
    mixPose(t, COMPRESS, smoothstep(0.45, 1, c));
    mixPose(t, ABSORB, Math.min(1.25 * this.absorb, 1));
    t.hipX += 0.05 * f.dir;

    const since = this.sinceLanding;
    if (this.proud && since > 0.25 && since < 1) mixPose(t, CELEBRATE, 1);
    if (this.breathes) {
      const breath = Math.sin(this.clock * 2.1) * (1 - moving);
      t.hipY += 0.008 * breath;
      t.spinePitch -= 0.03 * breath;
    }
    if (this.sketchy) this.windmill(t, Math.exp(-2.2 * since), since);
  }

  /** Fighting for balance. */
  private windmill(t: Pose, amount: number, since: number): void {
    t.hipRoll += 0.3 * amount * Math.sin(10 * since);
    t.spineRoll -= 0.42 * amount * Math.sin(10 * since + 0.5);
    t.leadY += 0.3 * amount * Math.sin(12 * since);
    t.leadZ += 0.26 * amount * Math.cos(12 * since);
    t.rearY += 0.34 * amount * Math.sin(12 * since + 2.2);
    t.rearZ += 0.26 * amount * Math.cos(12 * since + 2.2);
  }

  private blockAir(f: Readonly<Frame>, t: Pose): void {
    const { duration } = this.flight;
    const p = flightProgress(f, this.flight);
    const since = p * duration;
    const left = duration - since;
    const airy = smoothstep(0.15, 0.9, duration);
    const whirl = Math.min(Math.abs(f.spinVel) / T.SPIN_MAX, 1);
    const spot = 1 - smoothstep(0.1, 0.5, left);
    Object.assign(t, EXTEND);
    mixPose(t, FLOAT, smoothstep(0.02, 0.25, since));
    mixPose(t, TUCK, airy * smoothstep(0.06, 0.32, since) * (0.25 + 0.75 * whirl));
    mixPose(t, SPOT, spot);
  }

  /** Head first, then shoulders, then hips; all of it paid back before the snow. */
  private leadSpin(f: Readonly<Frame>, t: Pose): void {
    const p = flightProgress(f, this.flight);
    const whirl = f.spinVel / T.SPIN_MAX;
    const into = f.dir * (1 - Math.abs(whirl)) * 0.6 + whirl;
    const open = 1 - smoothstep(0.72, 0.95, p);
    t.hipYaw -= 0.2 * into * open;
    t.spineYaw -= 0.45 * into * open;
    t.headYaw -= 0.5 * into * open;
    this.lookAtLanding(f, t, smoothstep(0.4, 0.68, p));
  }

  private lookAtLanding(f: Readonly<Frame>, t: Pose, weight: number): void {
    const { flight } = this;
    const left = flight.duration * (1 - flightProgress(f, flight));
    gaze.set(flight.x - f.x, flight.y - f.y - 0.8, -1 - 5 * left).normalize();
    gaze.applyQuaternion(q.copy(this.orientation).multiply(this.rig.chest.quat).invert());
    const yaw = Math.atan2(gaze.x, gaze.z);
    // A neck only turns so far: past that, keep leading the spin instead
    const w = weight * (1 - smoothstep(1.5, 2.4, Math.abs(yaw)));
    t.headYaw += (Math.min(Math.max(yaw, -1.2), 1.2) - t.headYaw) * w;
    t.headPitch += (Math.min(Math.max(-Math.asin(gaze.y), -0.7), 0.6) - t.headPitch) * w;
  }

  /** Shoulders turn against the coming spin while the wall steepens. */
  private windUp(f: Readonly<Frame>, t: Pose): void {
    const outward = f.v * f.s > 0 ? 1 : 0;
    const w = outward * f.dir * smoothstep(6, 10.5, Math.abs(f.s));
    t.spineYaw += 0.5 * w;
    t.hipYaw += 0.12 * w;
  }

  private blockDown(f: Readonly<Frame>, t: Pose): void {
    const u = 1 - f.downTimer / T.DOWN_TIME;
    mixPose(t, COMPRESS, 1 - smoothstep(0.8, 1, u));
    const loose = smoothstep(0, 0.12, u) * (1 - smoothstep(0.62, 0.86, u));
    mixPose(t, TUMBLE, loose);
    this.windmill(t, 0.7 * loose, this.sinceLanding);
  }

  private settle(): void {
    const { pose, speed, target } = this;
    for (const c of CHANNELS) {
      const k = this.sinceLanding < 0.12 || c.startsWith("lead") || c.startsWith("rear") ? this.quick : this.body;
      const x = this.cut ? target[c] : k.position(pose[c], speed[c], target[c]);
      speed[c] = this.cut ? 0 : k.velocity(pose[c], speed[c], target[c]);
      pose[c] = x;
    }
  }

  /** Put rig space in the world so that what should touch the snow does. */
  private place(f: Readonly<Frame>, dt: number): void {
    const { position, orientation, rig } = this;
    position.set(f.x, f.y, 0);
    if (f.phase === "air") {
      this.lift *= Math.exp(-14 * dt);
    } else if (f.phase === "down") {
      const u = 1 - f.downTimer / T.DOWN_TIME;
      const angle = this.tumbleDir * Math.PI * 2 * smoothstep(0.02, 0.8, u);
      // Turn about the middle of the body rather than the board
      position.addScaledVector(point.set(0, 1, 0).applyQuaternion(orientation), TUMBLE_PIVOT);
      orientation.multiply(rolled(angle));
      position.addScaledVector(point.set(0, 1, 0).applyQuaternion(orientation), -TUMBLE_PIVOT);
      this.lift = Math.max(this.lowest(rig), this.lowestEdge(rig)) - BITE;
    } else {
      this.lift = Math.max(this.lowestEdge(rig) - BITE, this.lift * Math.exp(-14 * dt));
    }
    position.x += f.nx * this.lift;
    position.y += f.ny * this.lift;
  }

  /** How far the body has to rise along the snow's normal for its lowest point to rest on it. */
  private lowest(rig: typeof this.rig): number {
    let low = Infinity;
    for (const [bone, x, y, z, r] of CONTACTS) {
      const joint = rig[bone];
      point.set(x, y, z).applyQuaternion(joint.quat).add(joint.pos).applyQuaternion(this.orientation).add(this.position);
      low = Math.min(low, clearance(point.x, point.y) - r);
    }
    return -low;
  }

  /** The same for the bent board alone. */
  private lowestEdge(rig: typeof this.rig): number {
    let low = Infinity;
    for (const [x, z] of EDGES) {
      point.set(x, 0.5 * this.bend.x * x * x, z).applyQuaternion(rig.board.quat).add(rig.board.pos);
      point.applyQuaternion(this.orientation).add(this.position);
      low = Math.min(low, clearance(point.x, point.y));
    }
    return -low;
  }
}

/** A turn about the board's long axis. */
function rolled(angle: number): Quaternion {
  return roll.setFromAxisAngle(ROLL_AXIS, angle);
}
