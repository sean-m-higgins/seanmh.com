import { PerspectiveCamera, Quaternion, Vector3 } from "three/webgpu";
import { describe, expect, test } from "vitest";
import { createCameraRig, Spring } from "../src/scripts/game/render/camera";
import { REPLAY_LAPS, frameReplay, newPose } from "../src/scripts/game/render/framing";
import { Governor, LEVELS, initialTier, pixelRatioFor } from "../src/scripts/game/render/quality";
import { mulberry32 } from "../src/scripts/game/rng";
import { Bot } from "../src/scripts/game/sim/bot";
import { FrameView, type Frame } from "../src/scripts/game/sim/frame";
import { LIP_X } from "../src/scripts/game/sim/pipe";
import { Simulation } from "../src/scripts/game/sim/simulation";

/** Plays a bot run through the real rig at `fps`, calling back with every drawn frame. */
function film(
  opts: { aspect: number; fps?: number; seed?: number; reducedMotion?: boolean },
  each: (f: Readonly<Frame>, camera: PerspectiveCamera, seconds: number) => void
): void {
  const { aspect, fps = 60, seed = 1, reducedMotion = false } = opts;
  const camera = new PerspectiveCamera(58, aspect, 0.1, 900);
  const rig = createCameraRig(camera, reducedMotion);
  const view = new FrameView();
  const sim = new Simulation((e) => rig.event(e, view.frame));
  const bot = new Bot(mulberry32(seed), 1);
  view.snap(sim.st);
  rig.setShot("play");
  for (let drawn = 0; sim.st.phase !== "over"; drawn++) {
    for (let i = 0; i < 120 / fps; i++) {
      sim.step(bot.think(sim.st));
      view.advance(sim.st);
    }
    const f = view.sample(sim.st, bot.input, 1, 0);
    rig.update(f, 1 / fps);
    camera.updateMatrixWorld();
    each(f, camera, drawn / fps);
  }
}

const point = new Vector3();
const onScreen = (camera: PerspectiveCamera, x: number, y: number) => point.set(x, y, 0).project(camera);

describe.each([
  ["desktop", 16 / 9],
  ["phone upright", 390 / 844],
  ["phone sideways", 844 / 390],
  ["square", 1],
])("play camera, %s", (_name, aspect) => {
  test.each([1, 2, 3])("never loses the rider or the landing (run %i)", (seed) => {
    let highest = 0;
    let airborne = 0;
    let rider = 0;
    let landing = 0;
    film({ aspect, seed }, (f, camera, seconds) => {
      highest = Math.max(highest, f.height);
      airborne = f.phase === "air" ? airborne + 1 : 0;
      if (seconds < 1) return; // still gliding down from the title
      for (const up of [0, 1.8]) {
        const p = onScreen(camera, f.x + f.nx * up, f.y + f.ny * up);
        rider = Math.max(rider, Math.abs(p.x), Math.abs(p.y));
      }
      // At the top of a big air the camera moves in on the trick; the wall is back with time to spare
      if (airborne > 20 && f.vy < -11) {
        const p = onScreen(camera, f.side * (LIP_X - 0.4), 5);
        landing = Math.max(landing, Math.abs(p.x), Math.abs(p.y));
      }
    });
    expect(highest).toBeGreaterThan(9);
    expect(rider).toBeLessThan(0.93);
    expect(landing).toBeLessThan(0.96);
  });
});

test("the camera takes the same path at 30 and 120 fps", () => {
  const paths = [30, 120].map((fps) => {
    const at: number[] = [];
    film({ aspect: 16 / 9, fps }, (_f, camera, seconds) => {
      const second = Math.round(seconds * 30) / 30;
      if (Math.abs(seconds - second) < 1e-6 && second % 1 === 0 && second > 1 && second < 12) at.push(camera.position.y);
    });
    return at;
  });
  expect(paths[0]!.length).toBeGreaterThan(8);
  paths[0]!.forEach((y, i) => expect(Math.abs(y - paths[1]![i]!)).toBeLessThan(0.8));
});

test.each([16 / 9, 390 / 844])("riding leaves a steady third or more of the frame to the sky (aspect %f)", (aspect) => {
  const shares: number[] = [];
  const far = new Vector3();
  film({ aspect }, (f, camera, seconds) => {
    if (seconds < 1 || f.phase !== "riding") return;
    far.set(camera.position.x, camera.position.y, -1e5).project(camera);
    shares.push((1 - far.y) / 2);
  });
  shares.sort((a, b) => a - b);
  const at = (p: number) => shares[Math.floor(shares.length * p)];
  expect(at(0.5)).toBeGreaterThan(0.3);
  expect(at(0.5)).toBeLessThan(0.45);
});

test("play never whips the view around", () => {
  const before = new Quaternion();
  const rates: number[] = [];
  film({ aspect: 16 / 9 }, (_f, camera, seconds) => {
    if (seconds > 1) rates.push((before.angleTo(camera.quaternion) * 180 / Math.PI) * 60);
    before.copy(camera.quaternion);
  });
  rates.sort((a, b) => a - b);
  expect(rates[Math.floor(rates.length * 0.95)]).toBeLessThan(40);
});

test.each(REPLAY_LAPS)("the %s replay angle keeps the rider large and central", (shot) => {
  const camera = new PerspectiveCamera();
  const pose = newPose();
  film({ aspect: 16 / 9 }, (f) => {
    if (f.phase !== "air") return;
    const at = frameReplay(shot, 2, f, { aspect: 16 / 9, reducedMotion: false }, pose);
    camera.fov = at.fov;
    camera.aspect = 16 / 9;
    camera.position.set(at.x, at.y, at.z);
    camera.lookAt(at.lookX, at.lookY, at.lookZ);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    const feet = onScreen(camera, f.x, f.y).y;
    const head = onScreen(camera, f.x, f.y + 1.6).y;
    expect(Math.max(Math.abs(feet), Math.abs(head))).toBeLessThan(0.6);
    expect((head - feet) / 2).toBeGreaterThan(0.2); // of the frame's height
  });
});

test("reduced motion never rolls or zooms", () => {
  let fov = 0;
  film({ aspect: 16 / 9, reducedMotion: true }, (_f, camera, seconds) => {
    const right = point.set(1, 0, 0).applyQuaternion(camera.quaternion);
    expect(Math.abs(right.y)).toBeLessThan(1e-9);
    if (seconds < 3) fov = camera.fov;
    else expect(camera.fov).toBeCloseTo(fov, 1);
  });
});

test("a new shot does not flinch from the last one's landing", () => {
  const f = new FrameView().sample(new Simulation(() => {}).st, { dir: 0, action: false }, 1, 0);
  const cutTo = (landings: number): Vector3 => {
    const camera = new PerspectiveCamera(58, 16 / 9, 0.1, 900);
    const rig = createCameraRig(camera, false);
    rig.setShot("play");
    rig.update(f, 1 / 60);
    const result = { quality: "bail", rotDeg: 0, grabTime: 0, airTime: 2, flatBail: false, grabbedAtLanding: false } as const;
    for (let i = 0; i < landings; i++)
      rig.event({ type: "land", result, netRot: 0, side: 1, grab: null, points: 0, chain: 1 }, { ...f, vy: -20 });
    rig.setShot("replay");
    for (let i = 0; i < 5; i++) rig.update(f, 1 / 60);
    return camera.position.clone();
  };
  expect(cutTo(40).distanceTo(cutTo(0))).toBeLessThan(1e-9);
});

test("a spring lands in the same place however time is sliced", () => {
  const whole = new Spring(0);
  const sliced = new Spring(0);
  whole.step(10, 6, 0.5);
  for (let i = 0; i < 50; i++) sliced.step(10, 6, 0.01);
  expect(sliced.x).toBeCloseTo(whole.x, 9);
  expect(whole.x).toBeLessThan(10);
});

describe("governor", () => {
  /** Runs `frames` against a machine whose frame time depends on the level. */
  function drive(g: Governor, frames: number, cost: (index: number) => number, calm = true, idle = true): number[] {
    const moves: number[] = [];
    for (let i = 0; i < frames; i++) if (g.observe(cost(g.index), calm, idle)) moves.push(g.index);
    return moves;
  }

  test("leaves a fast machine alone", () => {
    expect(drive(new Governor(0), 5000, () => 8.3)).toEqual([]);
  });

  test("steps down until it holds, then stays put", () => {
    const g = new Governor(0);
    expect(drive(g, 20_000, (i) => Math.max(36 * 0.7 ** i, 16.7))).toEqual([1, 2]);
  });

  test("offers a better level once and never oscillates", () => {
    const g = new Governor(3);
    expect(drive(g, 60_000, (i) => (i >= 2 ? 16.7 : 25))).toEqual([2, 1, 2]);
  });

  test("changes nothing mid-air, and climbs only off-play", () => {
    expect(drive(new Governor(0), 2000, () => 30, false, false)).toEqual([]);
    expect(drive(new Governor(3), 5000, () => 16.7, true, false)).toEqual([]);
  });

  test("gives the picture back when fewer pixels do not help", () => {
    const g = new Governor(0);
    drive(g, 20_000, () => 33.3);
    expect(g.index).toBe(0);
  });

  test("ignores tab switches", () => {
    expect(drive(new Governor(0), 5000, () => 400)).toEqual([]);
  });

  test("survives the bottom of the ladder", () => {
    const g = new Governor(LEVELS.length - 1);
    expect(drive(g, 5000, () => 50)).toEqual([]);
  });
});

test("pixel ratio respects the display, the budget, and the level", () => {
  expect(pixelRatioFor(LEVELS[0]!, 800, 600, 1)).toBe(1);
  expect(pixelRatioFor(LEVELS[0]!, 390, 844, 3)).toBe(2);
  const huge = pixelRatioFor(LEVELS[0]!, 3840, 2160, 2);
  expect(huge * huge * 3840 * 2160).toBeLessThan(5e6);
});

test("phones on the fallback start low, desktops on WebGPU start high", () => {
  expect(initialTier({ backend: "webgl2", touch: true, cores: 8 })).toBe("low");
  expect(initialTier({ backend: "webgpu", touch: false, cores: 8 })).toBe("high");
});
