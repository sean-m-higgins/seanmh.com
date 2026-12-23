import { PerspectiveCamera, Vector3 } from "three/webgpu";
import { expect, test } from "vitest";
import { createCameraRig } from "../src/scripts/game/render/camera";
import { REPLAY_LAPS } from "../src/scripts/game/render/framing";
import { Animator } from "../src/scripts/game/render/rider/animator";
import { mulberry32 } from "../src/scripts/game/rng";
import { Bot } from "../src/scripts/game/sim/bot";
import { FrameView, type Frame } from "../src/scripts/game/sim/frame";
import { Simulation } from "../src/scripts/game/sim/simulation";
import { T } from "../src/scripts/game/sim/tuning";

function run() {
  const view = new FrameView();
  const bot = new Bot(mulberry32(3), 0.9);
  const sim = new Simulation();
  const frames: Frame[] = [];
  for (let i = 0; i < 30 / T.DT; i++) {
    sim.step(bot.think(sim.st));
    view.advance(sim.st);
    frames.push({ ...view.sample(sim.st, bot.input, 1, 0) });
  }
  return frames;
}

const frames = run();
test("scrubbing to a grab resets the rider and camera even one step apart", () => {
  const animator = new Animator(true);
  const camera = new PerspectiveCamera();
  const rig = createCameraRig(camera, false);
  const target = frames.findIndex((f) => f.grabbing && f.grab && f.height > 0.5);
  expect(target).toBeGreaterThan(0);
  const seek = (index: number) => {
    animator.resetPose();
    const frame = frames[index]!;
    animator.update(frame, 0);
    rig.setCinema("side");
    rig.update(frame, 0);
    return JSON.stringify([animator.rig, animator.orientation, camera.position, camera.quaternion, camera.fov]);
  };
  seek(target - 1);
  const first = seek(target);
  expect(animator.grabWeight).toBe(1);
  for (const f of frames.slice(target + 1, target + 120)) {
    animator.update(f, T.DT);
    rig.update(f, T.DT);
  }
  seek(target + 1);
  expect(seek(target)).toEqual(first);
});

test.each(["chase", ...REPLAY_LAPS] as const)("the %s camera keeps the board in view across the pipe", (angle) => {
  for (const aspect of [390 / 844, 16 / 9]) {
    const camera = new PerspectiveCamera(58, aspect);
    const rig = createCameraRig(camera, false);
    const point = new Vector3();
    rig.setCinema(angle);
    let edge = 0;
    for (const frame of frames) {
      rig.update(frame, T.DT);
      camera.updateMatrixWorld();
      for (const h of [0, 1.8]) {
        point.set(frame.x + h * frame.nx, frame.y + h * frame.ny, 0).project(camera);
        edge = Math.max(edge, Math.abs(point.x), Math.abs(point.y));
      }
    }
    expect(edge).toBeLessThan(0.94);
  }
});
