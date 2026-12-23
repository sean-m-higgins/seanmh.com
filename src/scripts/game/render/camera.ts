// The camera operator. framing.ts says where to stand; this adds weight:
// critically damped springs in play, cuts and slow moves elsewhere, and a
// flinch when the rider lands hard.

import type * as THREE from "three/webgpu";
import type { Frame } from "../sim/frame";
import type { GameEvent } from "../sim/simulation";
import {
  REPLAY_LAPS, TITLE_SHOTS, TITLE_SHOT_SECONDS, framePlay, frameReplay, frameTitle, newPose, type Pose, type ReplayShot,
} from "./framing";

/** Replay cuts around the results, clip centres the highlight, cinema holds the chosen angle. */
export type Shot = "title" | "play" | "replay" | "clip" | "cinema";

export interface CameraRig {
  /** Exposure multiplier: low behind the title, and dipping to black between its moves. */
  readonly light: number;
  setShot(shot: Shot): void;
  setCinema(angle: ReplayShot): void;
  /** `dt` is real time, so the camera keeps moving through slow motion. */
  update(f: Readonly<Frame>, dt: number): void;
  event(e: GameEvent, f: Readonly<Frame>): void;
}

/** Critically damped, solved exactly: the same path at any frame rate, stable at any dt. */
export class Spring {
  v = 0;
  constructor(public x = 0) {}

  step(target: number, omega: number, dt: number): number {
    const gap = this.x - target;
    const pull = (this.v + omega * gap) * dt;
    const decay = Math.exp(-omega * dt);
    this.x = target + (gap + pull) * decay;
    this.v = (this.v - omega * pull) * decay;
    return this.x;
  }

  snap(x: number): void {
    this.x = x;
    this.v = 0;
  }
}

const CHANNELS = ["x", "y", "z", "lookX", "lookY", "lookZ", "fov", "roll", "slideX", "slideY"] as const;

/** Spring stiffness per channel, rad/s: the aim is quick, the body is heavy, the lens is slow. */
const STIFFNESS: Record<Exclude<Shot, "clip">, Pose> = {
  play: { x: 6, y: 5.5, z: 5, lookX: 8, lookY: 5.5, lookZ: 6, fov: 3, roll: 4, slideX: 5, slideY: 5 },
  title: { x: 2, y: 2, z: 2, lookX: 2, lookY: 2, lookZ: 2, fov: 2, roll: 2, slideX: 2, slideY: 2 },
  // Full-speed playback crosses the entire pipe. Aim faster than the rig moves
  // to keep the rider on narrow screens as they pass under the lens.
  cinema: { x: 10, y: 10, z: 10, lookX: 42, lookY: 34, lookZ: 16, fov: 14, roll: 5, slideX: 8, slideY: 8 },
  replay: { x: 9, y: 9, z: 9, lookX: 16, lookY: 16, lookZ: 16, fov: 8, roll: 5, slideX: 8, slideY: 8 },
};

const FADE_SECONDS = 0.7;
const TITLE_LIGHT = 0.78; // darker behind the text, coming up as the rider drops in

const KICK_STIFFNESS = 13;
const KICK_PER_FALL = 0.32; // m/s of camera drop per m/s of landing speed
const BAIL_KICK = 1.6;
const SHAKE_DECAY = 2.6;
const SHAKE_METRES = 0.22;
const SHAKE_DEGREES = 1.1;

/** Smooth, repeatable wobble in -1..1. */
const wobble = (t: number, seed: number) =>
  0.6 * Math.sin(t * 31 + seed * 5.1) + 0.4 * Math.sin(t * 47 + seed * 11.7);

export function createCameraRig(camera: THREE.PerspectiveCamera, reducedMotion: boolean): CameraRig {
  const view = { aspect: 1, reducedMotion };
  const want = newPose();
  const springs = Object.fromEntries(CHANNELS.map((c) => [c, new Spring()])) as Record<keyof Pose, Spring>;
  const now = newPose();
  const kick = new Spring();
  let shot: Shot = "title";
  let cut = true;
  let clock = FADE_SECONDS; // seconds since the last cut; the first shot opens already lit
  let shake = 0;
  let fade = 1;
  const level = new Spring(TITLE_LIGHT);

  let titleShot = 0;
  let lap = -1;
  let angle: ReplayShot = "chase";
  let lastTime = Infinity;
  let wasAir = false;

  function cutTo(): void {
    cut = true;
    clock = 0;
    // A new shot must not flinch from the last one's landing
    kick.snap(0);
    shake = 0;
  }

  function aimTitle(f: Readonly<Frame>): void {
    if (clock >= TITLE_SHOT_SECONDS) {
      titleShot = (titleShot + 1) % TITLE_SHOTS;
      cutTo();
    }
    fade = reducedMotion ? 1 : Math.min(clock / FADE_SECONDS, (TITLE_SHOT_SECONDS - clock) / FADE_SECONDS, 1);
    frameTitle(titleShot, clock / TITLE_SHOT_SECONDS, f, view, want);
  }

  /** Cuts only when the replay loops, and as the board leaves the lip. */
  function aimReplay(f: Readonly<Frame>): void {
    if (f.time < lastTime) {
      lap++;
      angle = REPLAY_LAPS[lap % REPLAY_LAPS.length] === "longLens" ? "longLens" : "chase";
      wasAir = f.phase === "air";
      cutTo();
    }
    lastTime = f.time;
    const air = f.phase === "air";
    if (air && !wasAir && angle === "chase") {
      angle = REPLAY_LAPS[lap % REPLAY_LAPS.length]!;
      cutTo();
    }
    wasAir = air;
    frameReplay(angle, clock, f, view, want);
    if (shot === "clip") want.slideX = want.slideY = 0;
  }

  return {
    get light() { return level.x * fade; },
    setShot(next) {
      if (next === shot) return;
      // Dropping in glides down from the title; everything else is an edit
      if (!(shot === "title" && next === "play")) cutTo();
      shot = next;
      fade = 1;
      lap = -1;
      lastTime = Infinity;
    },
    setCinema(next) {
      this.setShot("cinema");
      angle = next;
      cutTo();
    },
    update(f, dt) {
      view.aspect = camera.aspect;
      clock += dt;
      if (shot === "title") aimTitle(f);
      else if (shot === "play") framePlay(f, view, want);
      else if (shot === "cinema") {
        frameReplay(angle, f.time, f, view, want, true);
        want.slideX = want.slideY = 0;
      } else aimReplay(f);

      const stiffness = STIFFNESS[shot === "clip" ? "replay" : shot];
      for (const c of CHANNELS) {
        if (cut) springs[c].snap(want[c]);
        now[c] = springs[c].step(want[c], stiffness[c], dt);
      }
      cut = false;
      level.step(shot === "title" ? TITLE_LIGHT : 1, 4, dt);

      shake *= Math.exp(-SHAKE_DECAY * dt);
      const jolt = shake * shake;
      const drop = kick.step(0, KICK_STIFFNESS, dt);
      camera.position.set(
        now.x + jolt * SHAKE_METRES * wobble(clock, 1),
        now.y + drop + jolt * SHAKE_METRES * wobble(clock, 2),
        now.z
      );
      camera.lookAt(now.lookX, now.lookY + drop * 0.5, now.lookZ);
      camera.rotateZ((-now.roll + jolt * SHAKE_DEGREES * wobble(clock, 3)) * (Math.PI / 180));
      camera.fov = now.fov;
      const { aspect } = view;
      camera.setViewOffset(aspect, 1, -now.slideX * aspect, now.slideY, aspect, 1); // updates the projection too
    },
    event(e, f) {
      if (reducedMotion || e.type !== "land" || shot === "title") return;
      const bail = e.result.quality === "bail";
      kick.v -= KICK_PER_FALL * Math.abs(f.vy) * (bail ? BAIL_KICK : 1);
      if (bail) shake = 1;
    },
  };
}
