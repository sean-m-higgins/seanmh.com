// The rider's pose maths, run headless over whole autopilot runs.
import { Quaternion, Vector3 } from "three/webgpu";
import { describe, expect, test } from "vitest";
import { mulberry32 } from "../src/scripts/game/rng";
import { Animator } from "../src/scripts/game/render/rider/animator";
import { clearance, createFlight, planFlight, travel } from "../src/scripts/game/render/rider/flight";
import { FLOAT, GRABS, RIDE, TUCK, facePose } from "../src/scripts/game/render/rider/poses";
import { BODY, BONES, createRig, edgePoint, palmPoint, solveRig, type Grip } from "../src/scripts/game/render/rider/rig";
import { Scarf } from "../src/scripts/game/render/rider/scarf";
import { SpringStep } from "../src/scripts/game/render/rider/spring";
import { tailorBody } from "../src/scripts/game/render/rider/tailor";
import { Bot } from "../src/scripts/game/sim/bot";
import { FrameView, type Frame } from "../src/scripts/game/sim/frame";
import { Simulation, type GameEvent } from "../src/scripts/game/sim/simulation";
import type { InputState } from "../src/scripts/game/sim/state";
import { T } from "../src/scripts/game/sim/tuning";

const deg = (rad: number) => (rad * 180) / Math.PI;

interface Ride {
  fps?: number;
  seconds?: number;
  drive?: (sim: Simulation, bot: Bot) => InputState;
  onEvent?: (e: GameEvent) => void;
}

/** Plays a run the way the game loop does and calls `look` after every drawn frame. */
function ride(seed: number, opts: Ride, look: (a: Animator, f: Readonly<Frame>, sim: Simulation) => void): void {
  const { fps = 60, seconds = 60, drive = (sim, bot) => bot.think(sim.st), onEvent } = opts;
  const sim = new Simulation(onEvent);
  const bot = new Bot(mulberry32(seed), 0.9);
  const view = new FrameView();
  const animator = new Animator(true);
  view.snap(sim.st);
  let input: InputState = { dir: 0, action: false };
  let acc = 0;
  for (let i = 0; i < seconds * fps && sim.st.phase !== "over"; i++) {
    for (acc += 1 / fps; acc >= T.DT; acc -= T.DT) {
      input = drive(sim, bot);
      sim.step(input);
      view.advance(sim.st);
    }
    const f = view.sample(sim.st, input, acc / T.DT, 0);
    animator.update(f, 1 / fps);
    look(animator, f, sim);
  }
}

/** Holds a spin and lets the landing be whatever it is: plenty of sketchy ones and bails. */
const reckless = (seed: number) => {
  const rand = mulberry32(seed);
  const input: InputState = { dir: 0, action: true };
  let was = "";
  return (sim: Simulation): InputState => {
    const { phase } = sim.st;
    if (phase === "air" && was !== "air") input.dir = rand() * 2 - 1;
    if (phase !== "air") input.dir = 0;
    input.action = phase === "air" ? sim.st.vy > 0 : true;
    was = phase;
    return input;
  };
};

describe("over whole runs", () => {
  test.each([30, 60, 144, 240])("every joint stays finite and together at %i fps", (fps) => {
    let furthest = 0;
    let loosest = 0;
    let broken = 0;
    for (const drive of [undefined, reckless(fps)]) {
      ride(3, { fps, drive }, ({ rig, position, orientation }) => {
        if (!Number.isFinite(position.x + position.y + orientation.w + rig.board.quat.w)) broken++;
        for (const b of BONES) {
          const reach = rig[b].pos.length() + rig[b].quat.w;
          if (!Number.isFinite(reach)) broken++;
          furthest = Math.max(furthest, rig[b].pos.length());
        }
        for (const [hip, knee, foot] of [["thighL", "shinL", "footL"], ["thighR", "shinR", "footR"]] as const) {
          loosest = Math.max(loosest, Math.abs(rig[hip].pos.distanceTo(rig[knee].pos) - BODY.thigh));
          loosest = Math.max(loosest, Math.abs(rig[knee].pos.distanceTo(rig[foot].pos) - BODY.shin));
        }
      });
    }
    expect(broken).toBe(0);
    expect(furthest).toBeLessThan(2.2);
    expect(loosest).toBeLessThan(1e-4);
  });

  test("the board and body never jump, launches and landings included", () => {
    const board = new Quaternion();
    const last = new Quaternion();
    const head = new Vector3();
    const lastHead = new Vector3();
    let worst = 0;
    let worstHead = 0;
    let drawn = 0;
    ride(5, { fps: 120, drive: reckless(5) }, (a, f) => {
      board.copy(a.orientation).multiply(a.rig.board.quat);
      // Relative to the contact point, whose own motion belongs to the simulation
      head.copy(a.rig.head.pos).applyQuaternion(a.orientation).add(a.position);
      head.x -= f.x;
      head.y -= f.y;
      if (drawn++ > 0) {
        const step = Math.abs(f.phase === "air" ? f.spinVel : 0) / 120;
        worst = Math.max(worst, deg(board.angleTo(last)) - step);
        worstHead = Math.max(worstHead, head.distanceTo(lastHead));
      }
      last.copy(board);
      lastHead.copy(head);
    });
    expect(worst).toBeLessThan(14);
    expect(worstHead).toBeLessThan(0.15);
  });

  test("in the last moment of an air the board tells the truth about the landing", () => {
    const nose = new Vector3();
    const path = new Vector3();
    let shown = 0;
    let checked = 0;
    const onEvent = (e: GameEvent): void => {
      if (e.type !== "land" || e.result.airTime < 0.5) return;
      const mod = Math.abs(e.netRot) % 180;
      expect(Math.abs(shown - Math.min(mod, 180 - mod))).toBeLessThan(11);
      checked++;
    };
    ride(7, { fps: 120, drive: reckless(11), onEvent }, (a, f, sim) => {
      if (f.phase !== "air" || f.vy > 0) return;
      const { st } = sim;
      const flight = planFlight(st.side, st.launchSpeed, createFlight());
      nose.set(1, 0, 0).applyQuaternion(a.orientation);
      // Travel just after touchdown: back down the wall it came off
      travel({ ...f, s: st.side * (Math.abs(f.x) >= 7.9 ? 11 : 3 + 5 * Math.asin((Math.abs(flight.x) - 3) / 5)), v: -st.side * f.launchSpeed }, path);
      shown = deg(Math.acos(Math.min(Math.abs(nose.dot(path)), 1)));
    });
    expect(checked).toBeGreaterThan(10);
  });

  test("picking a run up partway through, as the lab and replays do, is a clean cut", () => {
    for (const seconds of [3, 17, 26, 31]) {
      const sim = new Simulation();
      const bot = new Bot(mulberry32(7), 0.7);
      const view = new FrameView();
      const animator = new Animator(true);
      view.snap(sim.st);
      animator.update(view.sample(sim.st, bot.input, 0, 0), 0);
      while (sim.st.time < seconds) sim.step(bot.think(sim.st));
      view.snap(sim.st);
      for (let i = 0; i < 240; i++) {
        const f = view.sample(sim.st, bot.input, 0, 1);
        animator.update(f, 1 / 120);
        expect(animator.position.distanceTo(new Vector3(f.x, f.y, 0))).toBeLessThan(1);
        for (const b of BONES) expect(animator.rig[b].pos.length()).toBeLessThan(2.2);
        sim.step(bot.think(sim.st));
        view.advance(sim.st);
      }
    }
  });

  test("a tumble stays on top of the snow", () => {
    const p = new Vector3();
    let frames = 0;
    ride(9, { fps: 60, drive: reckless(2) }, (a, f) => {
      if (f.phase !== "down") return;
      frames++;
      for (const b of ["head", "chest", "pelvis", "handL", "handR", "kneeL", "kneeR"] as const) {
        p.copy(a.rig[b].pos).applyQuaternion(a.orientation).add(a.position);
        expect(clearance(p.x, p.y)).toBeGreaterThan(-0.03);
      }
    });
    expect(frames).toBeGreaterThan(20);
  });

  test("the board rides on the snow, not in it", () => {
    const p = new Vector3();
    let deepest = Infinity;
    ride(4, { fps: 60, drive: reckless(4) }, (a, f) => {
      if (f.phase !== "riding") return;
      for (const x of [-0.5, 0, 0.5])
        for (const z of [-0.13, 0.13]) {
          p.set(x, 0.5 * a.bend.x * x * x, z).applyQuaternion(a.rig.board.quat).add(a.rig.board.pos);
          p.applyQuaternion(a.orientation).add(a.position);
          deepest = Math.min(deepest, clearance(p.x, p.y));
        }
    });
    expect(deepest).toBeGreaterThan(-0.012);
  });

  test("a held grab gets its hand onto the board", () => {
    const palm = new Vector3();
    const edge = new Vector3();
    let held = 0;
    ride(2, { fps: 60 }, (a) => {
      if (a.grabWeight < 0.98) return;
      held++;
      palmPoint(a.rig, a.gripping.hand, palm);
      expect(palm.distanceTo(edgePoint(a.rig, a.gripping, edge))).toBeLessThan(0.03);
    });
    expect(held).toBeGreaterThan(60);
  });
});

test.each(Object.entries(GRABS))("%s reaches the edge from either stance", (_name, { pose, grip }) => {
  const rig = createRig();
  for (const lead of [1, -1]) {
    const p = { ...pose };
    facePose(p, lead);
    const flipped: Grip = { ...grip, x: grip.x * lead, hand: (grip.hand === "L") === lead > 0 ? "L" : "R" };
    solveRig(p, flipped, 1, rig);
    const gap = palmPoint(rig, flipped.hand, new Vector3()).distanceTo(edgePoint(rig, flipped, new Vector3()));
    expect(gap).toBeLessThan(0.01);
  }
});

test("both boots stay in their bindings in every key pose", () => {
  const rig = createRig();
  for (const pose of [RIDE, FLOAT, TUCK]) {
    solveRig(pose, GRABS.Method.grip, 0, rig);
    for (const [foot, x] of [[rig.footL, BODY.stance], [rig.footR, -BODY.stance]] as const) {
      const local = foot.pos.clone().sub(rig.board.pos).applyQuaternion(rig.board.quat.clone().invert());
      expect(local.x).toBeCloseTo(x, 5);
      expect(local.y).toBeCloseTo(BODY.deck + BODY.ankle, 5);
    }
  }
});

test("the clothed body is finite, and every vertex is fully held by its bones", () => {
  const { attributes, index } = tailorBody(true);
  const held = attributes.skinWeight!.array;
  let worst = 0;
  for (let i = 0; i < held.length; i += 4) {
    worst = Math.max(worst, Math.abs(held[i]! + held[i + 1]! + held[i + 2]! + held[i + 3]! - 1));
  }
  expect(worst).toBeLessThan(1e-5);
  for (const { array, size } of Object.values(attributes)) {
    expect(array.every(Number.isFinite)).toBe(true);
    expect(array.length / size).toBe(held.length / 4);
  }
  expect(index.every((i) => i < held.length / 4)).toBe(true);
});

test("springs land on the same value whatever the frame rate", () => {
  const at = (fps: number) => {
    const k = new SpringStep(15, 0.78);
    k.prepare(1 / fps);
    let x = 0;
    let v = 3;
    for (let i = 0; i < fps / 2; i++) [x, v] = [k.position(x, v, 1), k.velocity(x, v, 1)];
    return x;
  };
  expect(at(30)).toBeCloseTo(at(240), 8);
});

describe("the scarf", () => {
  const LENGTHS = [0.74, 0.56];
  const ROWS = 31;

  /** Blows on a free scarf for five seconds and follows the middle of each tail. */
  function blow(speed: number, gusts: number) {
    const scarf = new Scarf([]);
    const wind = { flow: new Vector3(0, 0.8, 0.6).multiplyScalar(speed), gusts };
    const across = new Vector3(1, 0, 0);
    scarf.update(new Vector3(), across, wind, 0, true);
    const at = (tail: number, node: number) =>
      new Vector3().fromBufferAttribute(scarf.geometry.getAttribute("position"), (tail * ROWS + node) * 3 + 1);
    const frames: Vector3[][] = [];
    for (let i = 0; i < 300; i++) {
      scarf.update(new Vector3(), across, wind, 1 / 60, false);
      if (i >= 60) frames.push([at(0, ROWS - 1), at(1, ROWS - 1)]);
    }
    return LENGTHS.map((length, tail) => {
      const tips = frames.map((f) => f[tail]!);
      const mean = tips.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(tips.length);
      const face = mean.clone().cross(across).normalize();
      const sway = tips.map((p) => p.clone().sub(mean).dot(face) / length);
      const tip = tips.at(-1)!.clone().normalize();
      const off = Array.from({ length: ROWS }, (_, i) => at(tail, i)).map((p) => p.addScaledVector(tip, -p.dot(tip)).length());
      return {
        sway,
        reach: Math.max(...sway.map(Math.abs)),
        beats: sway.filter((s, i) => i && s * sway[i - 1]! < 0).length / 8,
        bend: Math.max(...off) / length,
      };
    });
  }

  test.each([4, 8, 30])("waves at %d m/s: a visible sway, too slow to strobe, tails out of step", (speed) => {
    const tails = blow(speed, 1);
    for (const { reach, beats } of tails) {
      expect(reach).toBeGreaterThan(0.15);
      expect(reach).toBeLessThan(0.3);
      expect(beats).toBeGreaterThan(1);
      expect(beats).toBeLessThan(4);
    }
    const [a, b] = tails.map((t) => t.sway) as [number[], number[]];
    const dot = (p: number[], q: number[]) => p.reduce((sum, x, i) => sum + x * q[i]!, 0);
    expect(Math.abs(dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b)))).toBeLessThan(0.5);
  });

  test("holds still in a soft bend with reduced motion", () => {
    for (const speed of [4, 30])
      for (const { reach, bend } of blow(speed, 0)) {
        expect(reach).toBeLessThan(0.05);
        expect(bend).toBeGreaterThan(0.08);
      }
  });
});
