// Which way the board points. On snow it follows the true direction of
// travel, down the hill included. In the air it is the launch heading turned
// by exactly the rider's rotation, and nothing smooths or hides that: players
// judge landings from it.

import { Matrix4, Quaternion, Vector3 } from "three/webgpu";
import { FLAT_HALF, LIP_X, LIP_Y, R, S_FLAT, S_TRANS, landingS, normalAt, surfaceYAtX, tangentAt } from "../../sim/pipe";
import { downhillSpeed } from "../../sim/simulation";
import { smoothstep } from "../../math";
import { T } from "../../sim/tuning";
import type { Frame } from "../../sim/frame";

/** How far a big air levels out from the wall, and how far it corks toward the camera. */
const LEVEL_OUT = 1.15;
const CORK = 0.42;
/** A carving rider never lays over further than this; one perched at the lip stands nearly upright. */
const MAX_EDGE = 0.62;
const PERCHED_EDGE = 1.1;

const ax = new Vector3();
const ay = new Vector3();
const az = new Vector3();
const m = new Matrix4();
const spin = new Quaternion();
const DOWNHILL = new Vector3(0, 0, -1);
const NOSE = new Vector3(1, 0, 0);

/** Down-pipe speed for a given cross-pipe speed. */
const downhillAt = (v: number): number => downhillSpeed(Math.min(Math.abs(v) / T.SPEED_CAP, 1));

/** Distance from the snow, measured inward from the pipe's surface. Negative is buried. */
export function clearance(x: number, y: number): number {
  const a = Math.abs(x);
  if (y >= R) return LIP_X - a;
  if (a <= FLAT_HALF) return y;
  return R - Math.hypot(a - FLAT_HALF, R - y);
}

/** Orthonormal rider frame from a nose direction and an up. */
function basis(out: Quaternion, nose: Vector3, up: Vector3): Quaternion {
  ay.copy(up).normalize();
  ax.copy(nose).addScaledVector(ay, -nose.dot(ay)).normalize();
  az.crossVectors(ax, ay);
  return out.setFromRotationMatrix(m.makeBasis(ax, ay, az));
}

/** Unit direction of travel over the snow. */
export function travel(f: Readonly<Frame>, out: Vector3): Vector3 {
  const { tx, ty } = tangentAt(f.s);
  return out.set(tx * f.v, ty * f.v, -downhillAt(f.v)).normalize();
}

const nose = new Vector3();
const up = new Vector3();

/** Board flat on the snow, pointed along travel. `stance` is -1 when riding tail first. */
export function rideFrame(f: Readonly<Frame>, stance: number, out: Quaternion): Quaternion {
  return basis(out, travel(f, nose).multiplyScalar(stance), up.set(f.nx, f.ny, 0));
}

/** How far a rider leans onto an edge here: into the balance of gravity and the pipe's push. */
export function edgeAngle(f: Readonly<Frame>, stance: number): number {
  travel(f, nose).multiplyScalar(stance);
  az.crossVectors(nose, up.set(f.nx, f.ny, 0));
  const curved = Math.abs(f.s) > S_FLAT && Math.abs(f.s) < S_TRANS;
  const push = (curved ? (f.v * f.v) / R : 0) + T.G * f.ny + 4;
  const lean = Math.atan2(T.G * az.y, push);
  const most = PERCHED_EDGE + (MAX_EDGE - PERCHED_EDGE) * smoothstep(0, 4, Math.abs(f.v));
  return Math.min(Math.max(lean, -most), most);
}

export interface Flight {
  /** Seconds from lip to snow. */
  duration: number;
  side: 1 | -1;
  /** Heading above the downhill at takeoff and touchdown, radians. */
  leave: number;
  meet: number;
  /** How far the landing surface has already tipped from vertical. */
  tip: number;
  /** Touchdown point. */
  x: number;
  y: number;
}

export const createFlight = (): Flight => ({ duration: 1, side: 1, leave: 0, meet: 0, tip: 0, x: LIP_X, y: LIP_Y });

/** Where and when an air that just left the lip will come down. */
export function planFlight(side: 1 | -1, launchSpeed: number, out: Flight): Flight {
  const vx = -side * (T.DRIFT_BASE + T.DRIFT_PER_SPEED * launchSpeed);
  let x: number = side * LIP_X;
  let y: number = LIP_Y;
  let vy = launchSpeed;
  let t = 0;
  do {
    vy -= T.G_AIR * T.DT;
    x += vx * T.DT;
    y += vy * T.DT;
    t += T.DT;
  } while (vy >= 0 || y > surfaceYAtX(x));
  const s = landingS(x, y);
  const { tx, ty } = tangentAt(s);
  const after = vx * tx + vy * ty;
  out.duration = t;
  out.side = side;
  out.leave = Math.atan2(downhillAt(launchSpeed), launchSpeed);
  out.meet = Math.atan2(downhillAt(after), Math.abs(after));
  out.tip = Math.asin(Math.min(normalAt(s).ny, 1));
  out.x = x;
  out.y = y;
  return out;
}

/** 0 at the lip, 1 at touchdown. Read from vertical speed, which is interpolated between steps. */
export function flightProgress(f: Readonly<Frame>, flight: Readonly<Flight>): number {
  return Math.min(Math.max((f.launchSpeed - f.vy) / (T.G_AIR * flight.duration), 0), 1);
}

/**
 * The rider's frame in the air. The spin axis starts square to the wall,
 * levels out and corks through the middle, and is square to the snow again
 * by touchdown; the turn about that axis is always exactly `netRot`.
 */
export function airFrame(f: Readonly<Frame>, flight: Readonly<Flight>, stance: number, out: Quaternion): Quaternion {
  const p = flightProgress(f, flight);
  const { side } = flight;
  const amount = smoothstep(0.25, 1.2, flight.duration) * smoothstep(0, 0.35, p) * (1 - smoothstep(0.6, 0.96, p));
  const level = flight.tip * smoothstep(0.5, 1, p) + LEVEL_OUT * amount;
  const cork = CORK * amount * smoothstep(90, 540, Math.abs(f.netRot));
  up.set(-side * Math.cos(level), Math.sin(level), 0);
  ax.set(side * Math.sin(level), Math.cos(level), 0);
  const heading = flight.leave + (-flight.meet - flight.leave) * smoothstep(0, 1, p);
  nose.copy(ax).multiplyScalar(Math.cos(heading)).addScaledVector(DOWNHILL, Math.sin(heading)).multiplyScalar(stance);
  up.multiplyScalar(Math.cos(cork)).addScaledVector(DOWNHILL, -Math.sin(cork));
  basis(out, nose, up);
  spin.setFromAxisAngle(ay.set(0, 1, 0), (-f.netRot * Math.PI) / 180);
  return out.multiply(spin);
}

/** +1 if the nose is leading along travel, -1 if the tail is. */
export function stanceFor(board: Quaternion, f: Readonly<Frame>): 1 | -1 {
  return ax.copy(NOSE).applyQuaternion(board).dot(travel(f, nose)) >= 0 ? 1 : -1;
}
