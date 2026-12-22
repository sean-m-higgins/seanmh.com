// The scarf's two tails: verlet ropes dressed as ribbons. Simulated around
// their own anchor, with the rider's motion arriving as wind, so a 100 km/h
// launch can never stretch or fling them. Fixed steps, interpolated when
// drawn, which keeps them smooth in slow motion too.

import * as THREE from "three/webgpu";

const TAILS = 2;
const NODES = 11;
const LENGTHS = [0.74, 0.56] as const;
const WIDTHS = [0.1, 0.088] as const;
const ACROSS = 3;
/** Ribbon rows drawn per link, on a smooth curve through the nodes. */
const FINE = 3;
const ROWS = (NODES - 1) * FINE + 1;
const STEP = 1 / 120;
const MAX_STEPS = 12;
const DRAG = 7;
/** Pull saturates near this wind, m/s: any more only pins the rope straight. */
const FULL_PULL = 5;
/** Radians a second: a lazy roll in still air, about three beats a second flat out, slow enough never to strobe. */
const SLOW_BEAT = 7;
const FAST_BEAT = 12;
/** Phase from one node to the next: a wave and a quarter down each tail. */
const RIPPLE = (2 * Math.PI * 1.25) / (NODES - 1);
/** A moment in the wave when both tails are curved, since reduced motion freezes it here. */
const FIRST_PHASE = 5;
/** Sideways push at the tip, m/s², in a breath of wind and in a gale. */
const SOFT_FLAP = 8;
const HARD_FLAP = 47;
/** The same along the ribbon's width: a hint, since cloth is stiff that way. */
const SIDE_FLAP = 9;
const GRAVITY = -9;
const SOLVES = 6;
/** Knit has thickness: keep the ribbon this far off the jacket. */
const SKIN = 0.02;

/** A round part of the body the scarf must stay outside of. */
export interface Obstacle {
  center: THREE.Vector3;
  radius: number;
}

export interface Wind {
  /** Air moving past the rider, m/s, world axes. */
  flow: THREE.Vector3;
  /** 0 freezes the wave into a soft bend. */
  gusts: number;
}

const SPLINE: readonly ((t: number) => number)[] = [
  (t) => ((2 - t) * t - 1) * t * 0.5,
  (t) => (t * t * (3 * t - 5) + 2) * 0.5,
  (t) => ((4 - 3 * t) * t + 1) * t * 0.5,
  (t) => (t - 1) * t * t * 0.5,
];

export class Scarf {
  readonly geometry = new THREE.BufferGeometry();
  private readonly now = new Float32Array(TAILS * NODES * 3);
  private readonly was = new Float32Array(TAILS * NODES * 3);
  private readonly positions = new THREE.BufferAttribute(new Float32Array(TAILS * ROWS * ACROSS * 3), 3);
  private readonly normals = new THREE.BufferAttribute(new Float32Array(TAILS * ROWS * ACROSS * 3), 3);
  private left = 0;
  /** Where the wave has got to. Accumulated, so a change of speed never makes it jump. */
  private phase = FIRST_PHASE;

  private readonly node = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly face = new THREE.Vector3();
  private readonly push = new THREE.Vector3();
  private readonly pull = new THREE.Vector3();
  private readonly flap = new THREE.Vector3();

  constructor(private readonly obstacles: readonly Obstacle[]) {
    const uv: number[] = [];
    const index: number[] = [];
    for (let tail = 0; tail < TAILS; tail++)
      for (let i = 0; i < ROWS; i++)
        for (let a = 0; a < ACROSS; a++) {
          uv.push(a / (ACROSS - 1), i / (ROWS - 1));
          if (!i || !a) continue;
          const n = (tail * ROWS + i) * ACROSS + a;
          index.push(n, n - 1, n - ACROSS - 1, n, n - ACROSS - 1, n - ACROSS);
        }
    this.positions.setUsage(THREE.DynamicDrawUsage);
    this.normals.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute("position", this.positions);
    this.geometry.setAttribute("normal", this.normals);
    this.geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    this.geometry.setIndex(index);
  }

  /** `anchor` and the obstacles are in world space; `across` is the ribbon's width direction at the neck. */
  update(anchor: THREE.Vector3, across: THREE.Vector3, wind: Readonly<Wind>, dt: number, restart: boolean): void {
    if (restart) this.hang(wind);
    this.left = Math.min(this.left + dt, STEP * MAX_STEPS);
    while (this.left >= STEP) {
      this.left -= STEP;
      this.step(anchor, across, wind);
    }
    this.dress(anchor, across, this.left / STEP);
  }

  /** Start already trailing in the wind. */
  private hang(wind: Readonly<Wind>): void {
    this.left = 0;
    this.phase = FIRST_PHASE;
    this.along.copy(wind.flow).multiplyScalar(DRAG);
    this.along.y += GRAVITY;
    this.along.normalize();
    for (let tail = 0; tail < TAILS; tail++)
      for (let i = 0; i < NODES; i++) {
        this.node.copy(this.along).multiplyScalar((LENGTHS[tail]! * i) / (NODES - 1));
        this.node.toArray(this.now, (tail * NODES + i) * 3);
      }
    this.was.set(this.now);
  }

  private step(anchor: THREE.Vector3, across: THREE.Vector3, wind: Readonly<Wind>): void {
    const { now, was, node, push, pull, flap } = this;
    const speed = wind.flow.length();
    const gale = speed / (speed + FULL_PULL);
    this.phase += wind.gusts * (SLOW_BEAT + FAST_BEAT * gale) * STEP;
    pull.copy(wind.flow).multiplyScalar(DRAG / (1 + speed / FULL_PULL));
    // Cloth flaps across its face, not its width
    flap.crossVectors(across, wind.flow).normalize().multiplyScalar((SOFT_FLAP + (HARD_FLAP - SOFT_FLAP) * gale) * (0.5 + 0.5 * wind.gusts));
    const keep = Math.exp(-DRAG * STEP);
    for (let tail = 0; tail < TAILS; tail++) {
      const rest = LENGTHS[tail]! / (NODES - 1);
      for (let i = 1; i < NODES; i++) {
        const n = (tail * NODES + i) * 3;
        const wave = Math.sin(this.phase * (1 - 0.13 * tail) - i * RIPPLE + tail * 2.4);
        // Grows down the tail, and with its length so both sway in proportion
        const reach = (wave * i * rest) / LENGTHS[0];
        push.copy(pull).addScaledVector(flap, reach).addScaledVector(across, reach * gale * SIDE_FLAP);
        push.y += GRAVITY;
        for (let c = 0; c < 3; c++) {
          const x = now[n + c]!;
          now[n + c] = x + (x - was[n + c]!) * keep + push.getComponent(c) * STEP * STEP;
          was[n + c] = x;
        }
      }
      for (let pass = 0; pass < SOLVES; pass++) {
        for (let i = 1; i < NODES; i++) this.link(tail * NODES + i, rest, i === 1);
        for (let i = 1; i < NODES; i++) {
          const n = (tail * NODES + i) * 3;
          node.fromArray(now, n).add(anchor);
          for (const { center, radius } of this.obstacles) {
            const gap = node.distanceTo(center);
            if (gap < radius + SKIN) node.sub(center).multiplyScalar((radius + SKIN) / Math.max(gap, 1e-4)).add(center);
          }
          node.sub(anchor).toArray(now, n);
        }
      }
    }
  }

  /** Hold a node one link away from the node above it. */
  private link(i: number, rest: number, pinned: boolean): void {
    const { now, along } = this;
    const a = (i - 1) * 3;
    const b = i * 3;
    along.set(now[b]! - now[a]!, now[b + 1]! - now[a + 1]!, now[b + 2]! - now[a + 2]!);
    const len = Math.max(along.length(), 1e-5);
    along.multiplyScalar((len - rest) / len);
    const share = pinned ? 0 : 0.5;
    for (let c = 0; c < 3; c++) {
      now[a + c]! += along.getComponent(c) * share;
      now[b + c]! -= along.getComponent(c) * (1 - share);
    }
  }

  /** A point on the smooth curve through a tail's nodes (Catmull-Rom), `row` rows down it. */
  private at(tail: number, row: number, blend: number, out: THREE.Vector3): THREE.Vector3 {
    const link = Math.min(Math.floor(row / FINE), NODES - 2);
    const t = row / FINE - link;
    const { now, was } = this;
    out.set(0, 0, 0);
    for (let k = -1; k <= 2; k++) {
      const n = (tail * NODES + Math.min(Math.max(link + k, 0), NODES - 1)) * 3;
      const w = SPLINE[k + 1]!(t);
      for (let c = 0; c < 3; c++) out.setComponent(c, out.getComponent(c) + w * (was[n + c]! + (now[n + c]! - was[n + c]!) * blend));
    }
    return out;
  }

  /** Lay the ribbon over the ropes. */
  private dress(anchor: THREE.Vector3, across: THREE.Vector3, blend: number): void {
    const { node, along, side, face, positions, normals } = this;
    for (let tail = 0; tail < TAILS; tail++) {
      side.copy(across);
      for (let i = 0; i < ROWS; i++) {
        const n = tail * ROWS + i;
        this.at(tail, Math.min(i + 1, ROWS - 1), blend, along);
        along.sub(this.at(tail, Math.max(i - 1, 0), blend, node)).normalize();
        // Carry the width down the rope so the ribbon never twists shut
        side.addScaledVector(along, -side.dot(along)).normalize();
        face.crossVectors(side, along);
        this.at(tail, i, blend, node).add(anchor);
        const half = (WIDTHS[tail]! / 2) * (0.62 + 0.38 * Math.min(i / FINE / 3, 1));
        for (let a = 0; a < ACROSS; a++) {
          const o = a - (ACROSS - 1) / 2;
          // Gathered at the knot, cupped along its length
          const cup = (1 - Math.abs(o)) * 0.014 * (1 - (0.6 * i) / ROWS);
          positions.setXYZ(
            n * ACROSS + a,
            node.x + side.x * half * o + face.x * cup,
            node.y + side.y * half * o + face.y * cup,
            node.z + side.z * half * o + face.z * cup
          );
          normals.setXYZ(n * ACROSS + a, face.x + side.x * o * 0.3, face.y + side.y * o * 0.3, face.z + side.z * o * 0.3);
        }
      }
    }
    positions.needsUpdate = true;
    normals.needsUpdate = true;
  }
}
