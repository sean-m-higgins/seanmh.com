import { afterEach, describe, expect, test, vi } from "vitest";
import { launchGame } from "./game";

afterEach(() => vi.unstubAllGlobals());

/** Booted, dropped in, and pumping: straight airs, sketchy landings, over in about 40 seconds. */
async function dropIn(opts?: Parameters<typeof launchGame>[0]) {
  const g = await launchGame(opts);
  const game = await g.boot();
  g.hands.action = true;
  game.start();
  return { ...g, game };
}

describe("boot", () => {
  test("builds one world however many times it is asked", async () => {
    const g = await launchGame();
    const [a, b] = await Promise.all([g.boot(), g.boot()]);
    expect(a).toBe(b);
    expect(g.createStage).toHaveBeenCalledTimes(1);
  });

  test("rejects for every caller without a GPU", async () => {
    const g = await launchGame({ noGpu: true });
    await expect(g.boot()).rejects.toThrow("no GPU");
    await expect(g.boot()).rejects.toThrow("no GPU");
  });

  test("the title opens mid-run without replaying the skipped seconds as events", async () => {
    const g = await launchGame();
    await g.boot();
    expect(g.last().frame.time).toBeCloseTo(7.5, 1);
    expect(g.stageEvents).toEqual([]);
    g.play(5);
    expect(g.stageEvents.length).toBeGreaterThan(0);
  });
});

describe("starting", () => {
  test("pressing start twice still runs one loop and one run", async () => {
    const g = await dropIn();
    g.game.start();
    expect(g.pendingFrames()).toBe(1);
    g.play(1);
    expect(g.last().frame.time).toBeCloseTo(1, 1);
  });

  test("restarting out of a slow-motion replay drops in at full speed", async () => {
    const g = await dropIn();
    g.finishRun();
    while (g.last().dt > g.last().realDt * 0.4) g.play(1 / 60);
    g.actions().start();
    g.play(1);
    expect(g.last().frame.time).toBeCloseTo(1, 1);
  });

  test("restarting mid-run starts from the top", async () => {
    const g = await dropIn();
    g.play(3);
    g.actions().start();
    g.play(0.5);
    expect(g.last().frame.time).toBeCloseTo(0.5, 1);
  });
});

describe("time", () => {
  test("a stalled tab slows the run instead of fast-forwarding it", async () => {
    const g = await dropIn();
    g.play(10, 2);
    expect(g.last().frame.time).toBeCloseTo(20 * 0.1, 1);
  });

  test("time never runs backwards when a frame is stamped before the click that started it", async () => {
    const g = await dropIn();
    g.frame(g.now() - 6);
    expect(g.last().realDt).toBeGreaterThanOrEqual(0);
    expect(g.last().dt).toBeGreaterThanOrEqual(0);
  });

  test.each([30, 60, 144])("ten seconds is ten seconds at %i Hz", async (fps) => {
    const g = await dropIn();
    g.play(10, fps);
    expect(g.last().frame.time).toBeCloseTo(10, 1);
  });
});

describe("pausing", () => {
  test("freezes the run and picks it up where it was", async () => {
    const g = await dropIn();
    g.play(3);
    g.actions().togglePause();
    const before = g.drawn.length;
    g.play(5);
    expect(g.drawn.length).toBe(before + 1);
    g.resize();
    g.play(1);
    expect(g.drawn.length).toBe(before + 2);
    expect(g.last().frame.time).toBeCloseTo(3, 1);
    g.actions().togglePause();
    g.play(1);
    expect(g.last().frame.time).toBeCloseTo(4, 1);
  });

  test("hiding the tab pauses a run, and coming back waits for the player", async () => {
    const g = await dropIn();
    g.play(3);
    g.setHidden(true);
    g.play(30);
    g.setHidden(false);
    g.play(1);
    expect(g.screens.at(-1)).toBe("paused");
    expect(g.last().frame.time).toBeCloseTo(3, 1);
  });

  test("the title and the replay go quiet in a hidden tab and come back as they were", async () => {
    const g = await launchGame();
    const game = await g.boot();
    g.setHidden(true);
    expect(g.audioModes.at(-1)).toBe("paused");
    g.setHidden(false);
    expect(g.audioModes.at(-1)).toBe("title");
    g.hands.action = true;
    game.start();
    g.finishRun();
    g.setHidden(true);
    expect(g.audioModes.at(-1)).toBe("paused");
    g.setHidden(false);
    expect(g.audioModes.at(-1)).toBe("replay");
    expect(g.screens.at(-1)).toBe("over");
  });
});

describe("results", () => {
  test("the best trick loops, without announcing a new run each time", async () => {
    const g = await dropIn();
    g.finishRun();
    g.stageEvents.length = 0;
    const times: number[] = [];
    for (let i = 0; i < 60; i++) {
      g.play(0.5);
      times.push(g.last().frame.time);
    }
    expect(times.some((t, i) => i > 0 && t < times[i - 1]!)).toBe(true);
    expect(g.stageEvents.some((e) => e.type === "land")).toBe(true);
    expect(g.stageEvents.some((e) => e.type === "drop")).toBe(false);
  });

  test("a best trick that ends the run is held a moment, and doesn't end the run again", async () => {
    const g = await dropIn();
    g.hands.action = false;
    g.play(33); // saves its legs, so the only real air is still going when the clock runs out
    g.hands.action = true;
    g.finishRun();
    g.stageEvents.length = 0;
    const times: number[] = [];
    for (let i = 0; i < 20 * 60; i++) {
      g.play(1 / 60);
      times.push(g.last().frame.time);
    }
    const end = Math.max(...times);
    const first = times.indexOf(end);
    expect(times.slice(first, first + 30).every((t) => t === end)).toBe(true);
    expect(times.slice(first).some((t) => t < end - 1)).toBe(true); // and round again
    expect(g.stageEvents.some((e) => e.type === "land")).toBe(true);
    expect(g.stageEvents.some((e) => e.type === "over")).toBe(false);
  });

  test("a run that never scored has results but nothing to replay or record", async () => {
    const g = await dropIn();
    g.hands.action = false;
    g.finishRun();
    expect(g.results.at(-1)!.score).toBe(0);
    const { time } = g.last().frame;
    g.play(5);
    expect(g.last().frame.time).toBeCloseTo(time, 6);
    await expect(g.actions().recordClip()).resolves.toBeNull();
    g.actions().start();
    g.play(1);
    expect(g.last().frame.time).toBeCloseTo(1, 1);
  });
});

describe("clips", () => {
  test("records the trick to its end", async () => {
    const g = await dropIn();
    g.finishRun();
    const file = g.actions().recordClip();
    expect(g.clip.recording).toBe(true);
    g.play(20);
    await expect(file).resolves.toBe(g.clip.file);
    expect(g.clip.recording).toBe(false);
  });

  test("a second request while recording is refused", async () => {
    const g = await dropIn();
    g.finishRun();
    const first = g.actions().recordClip();
    await expect(g.actions().recordClip()).resolves.toBeNull();
    g.play(20);
    await expect(first).resolves.toBe(g.clip.file);
  });

  test.each([
    ["restarting", (g: Awaited<ReturnType<typeof dropIn>>) => g.actions().start()],
    ["hiding the tab", (g: Awaited<ReturnType<typeof dropIn>>) => g.setHidden(true)],
    ["losing the GPU", (g: Awaited<ReturnType<typeof dropIn>>) => g.loseDevice()],
  ])("%s abandons the clip rather than handing over half of one", async (_, interrupt) => {
    const g = await dropIn();
    g.finishRun();
    const file = g.actions().recordClip();
    g.play(0.5);
    interrupt(g);
    await expect(file).resolves.toBeNull();
    expect(g.clip.recording).toBe(false);
  });
});

describe("the ghost", () => {
  test("rides the second run, matches the first, and leaves with it", async () => {
    const g = await dropIn();
    g.play(1);
    expect(g.last().ghost).toBeNull();
    g.finishRun();
    expect(g.last().ghost).toBeNull();
    g.actions().start();
    g.play(5);
    const { frame, ghost } = g.last();
    expect(ghost).toMatchObject({ x: frame.x, y: frame.y, time: frame.time, score: frame.score });
    g.finishRun();
    expect(g.last().ghost).toBeNull();
  });

  test("only appears for the run that set the record", async () => {
    const g = await dropIn();
    g.finishRun();
    const ghost = JSON.parse(g.store.get(g.GHOST_KEY)!);
    g.store.set(g.GHOST_KEY, JSON.stringify({ ...ghost, score: ghost.score - 1 }));
    g.actions().start();
    g.play(1);
    expect(g.last().ghost).toBeNull();
  });

  test.each([{}, { log: [[0, 1e9, 1]] }, { log: [null] }, { steps: "x", log: [] }])(
    "a damaged recording %j costs the ghost, not the game",
    async (damage) => {
      const g = await dropIn();
      g.finishRun();
      g.store.set(g.GHOST_KEY, JSON.stringify({ score: g.results.at(-1)!.score, ...damage }));
      g.actions().start();
      g.play(1);
      expect(g.last().ghost).toBeNull();
      expect(g.last().frame.time).toBeCloseTo(1, 1);
    }
  );
});

describe("losing the GPU", () => {
  test("leaves the fallback card up whatever the player presses", async () => {
    const g = await dropIn();
    g.play(1);
    g.loseDevice();
    const draws = g.drawn.length;
    g.actions().start();
    g.actions().togglePause();
    g.setHidden(true);
    g.setHidden(false);
    g.resize();
    g.play(1);
    expect(g.screens.at(-1)).toBe("fallback");
    expect(g.audioModes.at(-1)).toBe("paused");
    expect(g.drawn.length).toBe(draws);
    expect(g.pendingFrames()).toBe(0);
  });
});

describe("reduced motion", () => {
  test("the title holds still, survives a resize, and wakes on the first drop-in", async () => {
    const g = await launchGame({ reducedMotion: true });
    const game = await g.boot();
    expect(g.pendingFrames()).toBe(0);
    expect(g.drawn).toHaveLength(1);
    g.resize();
    expect(g.drawn).toHaveLength(2);
    expect(g.drawn[1]!.frame).toEqual(g.drawn[0]!.frame);
    game.start();
    expect(g.pendingFrames()).toBe(1);
    g.play(1);
    expect(g.last().frame.time).toBeCloseTo(1, 1);
  });

  test("the results hold a still of the best trick, and can still make a clip of it", async () => {
    const g = await dropIn({ reducedMotion: true });
    g.finishRun();
    g.play(1);
    const still = g.last().frame;
    expect(still.phase).toBe("air");
    const before = g.drawn.length;
    g.play(10);
    expect(g.drawn.length).toBe(before);
    expect(g.last().frame).toEqual(still);
    const file = g.actions().recordClip();
    g.play(0.5);
    expect(g.last().frame.time).not.toBe(still.time);
    g.play(20);
    await expect(file).resolves.toBe(g.clip.file);
    g.play(1);
    expect(g.last().frame).toEqual(still);
  });
});

describe("practice", () => {
  test("a long session and restarts leave ranked runs untouched", async () => {
    const g = await dropIn();
    g.finishRun();
    const saved = [...g.store];
    g.actions().start(true);
    g.play(180, 10);
    expect(g.last().frame.time).toBeCloseTo(180, 1);
    expect(g.last().ghost).toBeNull();
    g.actions().start();
    g.play(65, 10);
    expect(g.screens.at(-1)).toBe("play");
    expect(g.results).toHaveLength(1);
    expect([...g.store]).toEqual(saved);
    g.actions().start(false);
    g.play(1);
    expect(g.last().frame.clock).toBeCloseTo(39, 1);
    expect(g.last().ghost).not.toBeNull();
    g.finishRun();
    expect(g.results).toHaveLength(2);
  });
});

describe("cinema", () => {
  test("seeks to the same pose in either direction without replaying skipped events", async () => {
    const g = await dropIn({ reducedMotion: true });
    g.finishRun();
    const saved = [...g.store];
    expect(g.openCinema()).toBeGreaterThan(3600);
    const c = g.cinema();
    g.stageEvents.length = 0;
    c.seek(1200);
    g.play(1);
    const pose = g.last().frame;
    expect(pose.time).toBeCloseTo(10, 6);
    c.seek(3600);
    g.play(1);
    c.seek(1200);
    g.play(1);
    expect(g.last().frame).toEqual(pose);
    expect(g.stageEvents).toEqual([]);
    g.closeCinema();
    g.play(1);
    expect(g.last().frame.phase).toBe("air");
    expect([...g.store]).toEqual(saved);
  });

  test("records the chosen interval at normal speed and stops on the out point", async () => {
    const g = await dropIn();
    g.finishRun();
    g.openCinema();
    const c = g.cinema();
    c.angle("side");
    const file = c.exportClip(600, 840);
    g.play(1);
    expect(g.last().frame.time).toBeCloseTo(6, 1);
    expect(g.angles.at(-1)).toBe("side");
    g.play(2);
    await expect(file).resolves.toBe(g.clip.file);
    expect(g.last().frame.time).toBeCloseTo(7, 6);
    expect(g.results).toHaveLength(1);
  });

  test("closing or hiding while filming discards the partial clip", async () => {
    const g = await dropIn();
    g.finishRun();
    g.openCinema();
    const file = g.cinema().exportClip(0, 240);
    g.play(0.5);
    g.setHidden(true);
    await expect(file).resolves.toBeNull();
    g.setHidden(false);
    const retry = g.cinema().exportClip(0, 240);
    g.closeCinema();
    await expect(retry).resolves.toBeNull();
    expect(g.clip.recording).toBe(false);
  });
});
