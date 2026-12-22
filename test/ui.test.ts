import * as fc from "fast-check";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { todayString } from "../src/scripts/game/rng";
import { LIP_Y } from "../src/scripts/game/sim/pipe";
import { newRun, type LandingResult } from "../src/scripts/game/sim/state";
import { FrameView } from "../src/scripts/game/sim/frame";
import { T } from "../src/scripts/game/sim/tuning";
import { deadzone } from "../src/scripts/game/ui/input";
import { cleanInitials, parseBoard, placeOf, qualifies } from "../src/scripts/game/ui/leaderboard";
import { Coach, timeToLip, type Lesson } from "../src/scripts/game/ui/lessons";
import { bestLine, verdict, type Results } from "../src/scripts/game/ui/results";
import { load, loadGhost, saveGhost, saveLearned, saveRun, setInitials } from "../src/scripts/game/ui/storage";
import { describeTrick, grabFor, landingError } from "../src/scripts/game/sim/tricks";

const landing = (over: Partial<LandingResult> = {}): LandingResult => ({
  quality: "clean", rotDeg: 0, grabTime: 0, airTime: 1, flatBail: false, grabbedAtLanding: false, ...over,
});

describe("trick names", () => {
  const RIGHT = 1;
  const LEFT = -1;

  test.each([
    [-540, RIGHT, 0.5, "Frontside 540 Melon"],
    [540, LEFT, 0, "Backside 540"],
    [360, RIGHT, 0, "Alley-oop backside 360"],
    [-360, LEFT, 0.5, "Alley-oop frontside 360 Indy"],
    [0, RIGHT, 0, "Frontside air"],
    [20, LEFT, 0, "Backside air"],
    [0, LEFT, 1, "Backside Method"],
  ] as const)("%i° off the %i wall is a %s", (netRot, side, grabTime, name) => {
    expect(describeTrick(landing({ rotDeg: Math.abs(netRot), grabTime }), netRot, side, grabFor(netRot, side)).name).toBe(name);
  });

  test("the spin is the nearest half turn, and a grab is named once it is held", () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1300, max: 1300, noNaN: true }),
        fc.double({ min: 0, max: 2, noNaN: true }),
        fc.constantFrom(RIGHT, LEFT),
        (netRot, grabTime, side) => {
          const r = landing({ rotDeg: Math.abs(netRot), grabTime });
          const { name } = describeTrick(r, netRot, side, grabFor(netRot, side));
          expect(Number(name.match(/\d+/)?.[0] ?? 0)).toBe(Math.round(r.rotDeg / 180) * 180);
          expect(/Indy|Mute|Melon|Method/.test(name)).toBe(grabTime > 0.2);
        }
      )
    );
  });

  test("says why a landing wasn't clean, and nothing when it was", () => {
    const fault = (over: Partial<LandingResult>) => describeTrick(landing(over), 1, RIGHT, null).fault;
    expect(fault({ rotDeg: 310 })).toBe("");
    expect(fault({ quality: "bail", rotDeg: 360, flatBail: true })).toBe("to flat");
    expect(fault({ quality: "sketchy", rotDeg: 360, grabbedAtLanding: true })).toBe("late grab");
    expect(fault({ quality: "sketchy", rotDeg: 318 })).toBe("42° short");
    expect(fault({ quality: "bail", rotDeg: 440 })).toBe("80° over");
    expect(fault({ quality: "bail", rotDeg: 400, grabbedAtLanding: true })).toBe("late grab, 40° over");
  });

  test("landing error is measured from the nearest half turn", () => {
    expect([0, 90, 100, 170, 200, 730].map(landingError)).toEqual([0, -90, -80, -10, 20, 10]);
  });
});

describe("storage", () => {
  const KEY = "seanmh:d-3d-game:halfpipe:v1";
  const GHOST = "seanmh:d-3d-game:halfpipe:ghost:v1";
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  test("reads what the first release saved, before lessons existed", () => {
    const old = { best: 9000, dailyBest: 4000, dailyDate: todayString(), runs: [4000, 9000], initials: "SMH" };
    store.set(KEY, JSON.stringify(old));
    expect(load()).toEqual({ ...old, learned: [] });
  });

  test("keeps the good fields when others are damaged", () => {
    store.set(KEY, JSON.stringify({ best: 9000, runs: "x", initials: "<b>", dailyBest: "7", learned: ["spin", "fly"] }));
    expect(load()).toMatchObject({ best: 9000, runs: [], initials: "", dailyBest: 0, learned: ["spin"] });
  });

  test.each(["", "null", "[]", "7", "{oops", '{"best":-1}', '{"best":null}'])("survives %j", (raw) => {
    store.set(KEY, raw);
    expect(load().best).toBe(0);
    expect(saveRun(100)).toEqual({ best: 100, prevBest: 0, isNewBest: true });
  });

  test("yesterday's daily best doesn't count today", () => {
    store.set(KEY, JSON.stringify({ best: 900, dailyBest: 900, dailyDate: "2020-01-01" }));
    expect(load().dailyBest).toBe(0);
  });

  test("a lower run leaves the best alone, and nothing overwrites anything else", () => {
    saveRun(500);
    setInitials("AB1");
    saveLearned("pump");
    saveLearned("pump");
    expect(saveRun(200)).toMatchObject({ best: 500, prevBest: 500, isNewBest: false });
    expect(load()).toMatchObject({ best: 500, runs: [200, 500], initials: "AB1", learned: ["pump"] });
  });

  test("plays on when storage is blocked", () => {
    vi.stubGlobal("localStorage", {
      getItem() { throw new Error("denied"); },
      setItem() { throw new Error("denied"); },
    });
    expect(saveRun(50).best).toBe(50);
    expect(loadGhost()).toBeNull();
    // Nothing outlives the page, but while it is open the best still stands
    expect(saveRun(20)).toEqual({ best: 50, prevBest: 50, isNewBest: false });
    vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} });
    saveRun(1); // storage is back, so the next test starts clean
  });

  test("a ghost round-trips", () => {
    const rec = { score: 1200, steps: 4800, log: [[0, 0, 1], [90, -127, 0]] as [number, number, 0 | 1][] };
    saveGhost(rec);
    expect(loadGhost()).toEqual(rec);
  });

  test.each([
    ["not an object", 7],
    ["no log", { score: 1, steps: 10 }],
    ["endless", { score: 1, steps: 1e12, log: [] }],
    ["no steps", { score: 1, steps: 0, log: [] }],
    ["negative time", { score: 1, steps: 10, log: [[-1, 0, 0]] }],
    ["steering past full lock", { score: 1, steps: 10, log: [[0, 900, 0]] }],
    ["short entry", { score: 1, steps: 10, log: [[0, 0]] }],
  ])("refuses a ghost that is %s", (_, rec) => {
    store.set(GHOST, JSON.stringify(rec));
    expect(loadGhost()).toBeNull();
  });
});

describe("leaderboard", () => {
  const board = (...scores: number[]) => scores.map((s) => ({ i: "AAA", s }));
  const full = board(100, 90, 80, 70, 60, 50, 40, 30, 20, 10);
  const run = { dur: 60, landings: 10 };

  test("offers a place only to scores that would take one", () => {
    expect(qualifies(full, 11, run)).toBe(true);
    expect(qualifies(full, 10, run)).toBe(false); // ties stay with whoever was first
    expect(qualifies(board(100), 1, run)).toBe(true);
    expect(qualifies([], 0, run)).toBe(false);
  });

  test("never offers a run the server would turn away", () => {
    expect(qualifies([], 500, { dur: 4, landings: 1 })).toBe(false);
    expect(qualifies([], 500, { dur: 30, landings: 11 })).toBe(false);
    expect(qualifies([], 500, { dur: 30, landings: 10 })).toBe(true);
    expect(qualifies([], 500, { dur: 30, landings: 0 })).toBe(false);
  });

  test("cleans up initials", () => {
    expect(["smh", " a1 ", "", "abcd", "é", "a b"].map(cleanInitials)).toEqual(["SMH", "A1", null, null, null, null]);
  });

  test("finds a claim whose reply was lost", () => {
    expect(placeOf([{ i: "BOB", s: 90 }, { i: "SMH", s: 80 }], "SMH", 80)).toBe(2);
    expect(placeOf(full, "SMH", 80)).toBeNull();
  });

  test("reads only well-formed boards", () => {
    expect(parseBoard({ top: [{ i: "A", s: 1 }, null, { i: 3, s: 1 }], rank: 1 })).toEqual({ ok: true, top: [{ i: "A", s: 1 }], rank: 1 });
    for (const bad of [null, "hi", {}, { top: "x" }]) expect(parseBoard(bad).ok).toBe(false);
  });
});

describe("results", () => {
  const results = (over: Partial<Results> = {}): Results => ({
    score: 5000, best: 8000, prevBest: 8000, isNewBest: false,
    landings: 8, bails: 0, bestTrick: 1500, topChain: 3, seconds: 48, ...over,
  });

  test("measures the run against the best", () => {
    expect(bestLine(results())).toBe("3,000 short of your best, 8,000");
    expect(bestLine(results({ score: 9000, best: 9000, isNewBest: true }))).toBe("New personal best, up 1,000");
    expect(bestLine(results({ prevBest: 0, isNewBest: true }))).toBe("Your first score, and the one to beat");
    expect(bestLine(results({ score: 8000 }))).toBe("Dead level with your best");
    expect(bestLine(results({ score: 0, best: 0 }))).toBe("");
  });

  test("the verdict is true of the run", () => {
    expect(verdict(results({ landings: 0, bails: 9 }))).toMatch(/^Nothing landed/);
    expect(verdict(results({ landings: 2, bails: 3 }))).toMatch(/^More falls/);
    expect(verdict(results({ bails: 1 }))).toMatch(/^One bail,/);
    expect(verdict(results({ topChain: 9 }))).toMatch(/^Not one bail.*×9/);
    expect(verdict(results({ topChain: 1 }))).toMatch(/never clean/);
  });
});

describe("lessons", () => {
  test("time to the lip matches the simulation's gravity", () => {
    expect(timeToLip(LIP_Y, 10)).toBeCloseTo((2 * 10) / T.G_AIR);
    expect(timeToLip(LIP_Y + 5, 0)).toBeCloseTo(Math.sqrt(10 / T.G_AIR));
    expect(timeToLip(LIP_Y - 1, -4)).toBe(0);
  });

  test("each hint shows until the thing is done, then never again", () => {
    const learned: Lesson[] = [];
    const coach = new Coach([], (l) => learned.push(l));
    const f = { ...new FrameView().sample(newRun(), { dir: 0, action: false }, 1, 0) };

    expect(coach.frame(f)).toBe("pump");
    f.pumping = true;
    for (let i = 0; i < 60; i++) coach.frame({ ...f, time: i / 60 });
    expect(coach.frame({ ...f, time: 1 })).toBeNull();

    f.phase = "air";
    expect(coach.frame(f)).toBe("spin");
    f.netRot = -170;
    expect(coach.frame(f)).toBe("clean");
    coach.event({ type: "land", result: landing({ rotDeg: 170 }), netRot: -170, side: 1, grab: null, points: 200, chain: 1 });
    expect(coach.frame(f)).toBe("grab");
    f.grabbing = true;
    expect(coach.frame(f)).toBeNull();
    coach.event({ type: "land", result: landing({ grabTime: 0.4 }), netRot: 0, side: 1, grab: "Indy", points: 80, chain: 2 });
    f.grabbing = false;
    expect(coach.frame(f)).toBeNull();
    expect(learned).toEqual(["pump", "spin", "clean", "grab"]);

    expect(new Coach(learned, () => {}).frame(f)).toBeNull();
  });
});

test("the dead zone is silent inside and continuous at its edge", () => {
  expect(deadzone(0.19, 0.2)).toBe(0);
  expect(deadzone(-0.2, 0.2)).toBe(0);
  expect(deadzone(0.21, 0.2)).toBeCloseTo(0.0125);
  expect(deadzone(-1, 0.2)).toBe(-1);
});
