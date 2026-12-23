// Where the camera wants to be, as pure functions of the frame. camera.ts
// supplies the time: springs, shake, and cuts.

import { mix, smoothstep } from "../math";
import type { Frame } from "../sim/frame";
import { LIP_X, S_FLAT, S_LIP } from "../sim/pipe";
import { T } from "../sim/tuning";

export interface Pose {
  x: number;
  y: number;
  z: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  /** Vertical, degrees. */
  fov: number;
  /** Degrees, positive leans the horizon right side down. */
  roll: number;
  /** Slides the whole picture, as a fraction of the frame, to clear a space for words. Positive is right and up. */
  slideX: number;
  slideY: number;
}

export const newPose = (): Pose => ({ x: 0, y: 7.2, z: 12.5, lookX: 0, lookY: 3, lookZ: 0, fov: 58, roll: 0, slideX: 0, slideY: 0 });

export interface View {
  aspect: number;
  reducedMotion: boolean;
}

const RAD = Math.PI / 180;
const clamp = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi);
const halfTan = (fov: number) => Math.tan((fov / 2) * RAD);

/** 0 wide, 1 phone held upright. */
const portraitness = (aspect: number) => 1 - smoothstep(0.6, 1.2, aspect);

// --- Play ---

const RIDER_HEADROOM = 2.2; // rider and a raised arm, metres above the board
const LANDING_Y = 4.2; // enough of the wall to see where the board will touch
const PUSH_IN = 2.5; // metres
const CLOSE_UP = 4.5; // metres kept below a rider at the top of an air, when the landing can wait
const FLOOR_Y = -0.6;
const CAMERA_Y = 6.7; // just above the lip, so the decks and the crowd stay in view
const LOOK_Y = 4.6; // resting aim: a third of the frame is sky...
const LOOK_Y_HOT = 0.5; // ...and a little more once the aurora is up
const DISTANCE = 9.4;
const MARGIN = 1.15; // spare frame around whatever has to be visible
const LEAD_TIME = 0.2; // seconds of travel the camera looks ahead
const SIDE_ROOM = 2.2; // metres kept between the rider and the frame's edge
const ROLL_PER_SPEED = 0.1; // degrees per m/s across the pipe

/** How far along the wall a rider heading for the lip is, 0..1. */
function climbOf(f: Readonly<Frame>): number {
  if (f.phase === "air") return 1;
  return f.v * f.s > 0 ? smoothstep(S_FLAT, S_LIP, Math.abs(f.s)) : 0;
}

/**
 * Metres the rider is about to rise, or fall if negative. On the way up
 * kinetic energy gives the whole climb before the board even leaves the snow,
 * which is what lets the camera move ahead of a big air instead of chasing it.
 */
function riseOf(f: Readonly<Frame>, climb: number): number {
  const up = f.phase === "air" ? f.vy : -f.v * f.nx;
  if (up < 0) return Math.max(up * LEAD_TIME, -f.y);
  const v = f.phase === "air" ? f.vy : f.v;
  return (climb * v * v) / (2 * T.G_AIR);
}

/** Keeps the rider, the air they are about to take, and the wall they will land on all in frame. */
export function framePlay(f: Readonly<Frame>, view: View, out: Pose): Pose {
  const { aspect, reducedMotion } = view;
  const tall = portraitness(aspect);
  const climb = climbOf(f);
  const rise = riseOf(f, climb);
  const top = f.y + rise + RIDER_HEADROOM;
  // Floating at the top is when there is a trick to look at. The wall is back before it matters
  const hang = f.phase === "air" ? smoothstep(-2, 4, f.vy) * (1 - smoothstep(9, 16, f.vy)) : 0;
  const bottom = mix(mix(FLOOR_Y, LANDING_Y, climb), Math.max(LANDING_Y, f.y - CLOSE_UP), hang);

  out.fov = mix(54, 66, tall) + (reducedMotion ? 4 : 9 * f.speed);
  const reach = halfTan(out.fov);
  const distance = Math.max(DISTANCE + 4.4 * tall - PUSH_IN * hang, (((top - bottom) / 2) * MARGIN) / reach);

  const rest = LOOK_Y + LOOK_Y_HOT * f.heat;
  out.lookY = Math.max((top + bottom) / 2, rest);
  out.y = CAMERA_Y + (out.lookY - rest) * 0.55;
  out.z = distance;
  out.lookZ = 0;

  // A wide screen shows both walls, so barely turn; a phone has to follow
  const halfWidth = distance * reach * aspect;
  const follow = clamp(1 - (halfWidth - SIDE_ROOM) / LIP_X, 0.3, 0.9);
  const across = f.phase === "air" ? 0 : f.v * f.ny;
  const ahead = clamp(f.x + across * LEAD_TIME, -LIP_X, LIP_X);
  out.lookX = ahead * follow;
  out.x = ahead * follow * 0.75;
  out.roll = reducedMotion ? 0 : across * ROLL_PER_SPEED;
  out.slideX = out.slideY = 0;
  return out;
}

// --- Title ---

export const TITLE_SHOTS = 2;
export const TITLE_SHOT_SECONDS = 18;
/** The title stands lower on a phone, so there is more room to use. */
const TITLE_LIFT = 0.1;
const TITLE_LIFT_TALL = 0.2;

/** Slow moves that lift the pipe clear of the title. `t` is 0..1 through the shot. */
export function frameTitle(shot: number, t: number, f: Readonly<Frame>, view: View, out: Pose): Pose {
  const tall = portraitness(view.aspect);
  const sweep = t * 2 - 1;
  out.roll = 0;
  out.lookZ = -4;
  out.slideX = 0;
  out.slideY = mix(TITLE_LIFT, TITLE_LIFT_TALL, tall);
  if (shot === 0) {
    // Wide and symmetrical, sinking toward the lip
    out.x = sweep * 1.6;
    out.y = mix(11.5, 8.5, t);
    out.z = mix(19, 16.5, t);
    out.lookX = sweep * -0.6;
    out.lookY = 6.6;
    out.fov = 60;
  } else {
    // Hanging over one lip, gliding down the hill
    out.x = mix(6.2, 4.6, t);
    out.y = mix(8.4, 9.6, t);
    out.z = 15.5;
    out.lookX = -1.2;
    out.lookY = 6.2;
    out.fov = 54;
  }
  out.fov += 12 * tall;
  out.z += 3 * tall;
  out.x += f.x * 0.45 * tall;
  out.lookX += f.x * 0.45 * tall;
  return out;
}

// --- Replay ---

export type ReplayShot = "chase" | "coping" | "side" | "longLens";

/** One angle per lap of the replay, in this order. */
export const REPLAY_LAPS: readonly ReplayShot[] = ["coping", "side", "longLens"];

/** Metres of world the frame shows top to bottom at the rider, per angle. */
const REPLAY_SPAN: Record<ReplayShot, number> = { chase: 6.5, coping: 4.6, side: 5, longLens: 5.4 };

/** The results stand on the left of a wide screen and the bottom of a tall one. */
const REPLAY_SLIDE_X = 0.2;
const REPLAY_SLIDE_Y = 0.3;
const REPLAY_SINK = 0.06;
const REPLAY_WIDEN = 0.12;

/** `t` is seconds since the cut; each angle creeps so that no shot is ever quite still. */
export function frameReplay(shot: ReplayShot, t: number, f: Readonly<Frame>, view: View, out: Pose, fullRun = false): Pose {
  // A full run crosses the pipe repeatedly. Slide along with the rider instead
  // of flipping between walls at each launch as a cutaway shot can.
  const side = fullRun ? clamp(f.x / LIP_X, -1, 1) : f.side;
  const creep = view.reducedMotion ? 1 : 1 - Math.exp(-t * 0.25);
  if (shot === "coping") {
    out.x = side * mix(4.6, 3.9, creep);
    out.y = mix(6.3, 7.1, creep) + f.height * 0.45;
    out.z = mix(6.6, 5.4, creep);
  } else if (shot === "side") {
    out.x = side * mix(-6.2, -4.6, creep);
    out.y = 7 + f.height * 0.75;
    out.z = mix(8, 9.5, creep);
  } else if (shot === "longLens") {
    out.x = side * mix(-2, -0.8, creep);
    out.y = mix(7.2, 8.4, creep) + f.height * 0.8;
    out.z = 31;
  } else {
    out.x = f.x * 0.45;
    out.y = 5 + f.height * 0.6;
    out.z = 9.5;
  }
  // Sink and widen a little with height: an air only looks big beside the lip it left
  out.lookX = f.x + f.nx * 0.85;
  out.lookY = f.y + f.ny * 0.85 - f.height * (fullRun ? 0.025 : REPLAY_SINK);
  out.lookZ = 0;
  out.roll = 0;
  const tall = view.aspect < 1;
  out.slideX = tall ? 0 : REPLAY_SLIDE_X;
  out.slideY = tall ? REPLAY_SLIDE_Y : 0;
  const distance = Math.hypot(out.lookX - out.x, out.lookY - out.y, out.z);
  // Allow room for the transport controls and a full-speed landing.
  const room = fullRun ? 1.4 : 1;
  const span = (REPLAY_SPAN[shot] * room + f.height * REPLAY_WIDEN) / Math.min(view.aspect * 1.25, 1);
  out.fov = clamp((2 * Math.atan(span / 2 / distance)) / RAD, 8, 70);
  return out;
}
