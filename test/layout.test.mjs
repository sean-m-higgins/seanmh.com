import test from "node:test";
import assert from "node:assert/strict";
import { FLASH_GAP } from '../src/scripts/game/render/arena.ts';
import { approach, fit, FOCUS, layerView, SET } from "../src/scripts/game/render/layout.ts";
import { WORLD } from "../src/scripts/game/render/world.ts";

const onScreen = (view, x, y) => [x * view.scale + view.x, y * view.scale + view.y];
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} is not ${expected}`);

const STAGES = {
  desktop: { x: 40, y: 90, width: 1360, height: 690 },
  "portrait phone": { x: 0, y: 100, width: 390, height: 520 },
  "landscape phone": { x: 130, y: 44, width: 584, height: 330 },
  ultrawide: { x: 60, y: 110, width: 2440, height: 820 },
};

for (const [name, stage] of Object.entries(STAGES)) {
  test(`the whole action box is inside the stage: ${name}`, () => {
    const view = fit(stage, { width: 9999, height: 9999 });
    const [left, top] = onScreen(view, WORLD.action.left, WORLD.action.top);
    const [right, bottom] = onScreen(view, WORLD.action.right, WORLD.action.bottom);
    const slack = 1e-6;
    assert.ok(left >= stage.x - slack && right <= stage.x + stage.width + slack);
    assert.ok(top >= stage.y - slack && bottom <= stage.y + stage.height + slack);
    // Centred, and touching the stage on at least one axis.
    near(left - stage.x, stage.x + stage.width - right);
    near(top - stage.y, stage.y + stage.height - bottom);
    assert.ok(Math.min(left - stage.x, top - stage.y) < 1e-6);
  });
}

test("a stage with no size yet falls back to the viewport", () => {
  const viewport = { width: 800, height: 600 };
  assert.deepEqual(fit({ x: 0, y: 0, width: 0, height: 0 }, viewport), fit({ x: 0, y: 0, ...viewport }, viewport));
});

test("easing lands in the same place at any frame rate", () => {
  const target = { scale: 2, x: 300, y: -40 };
  const run = (steps) => {
    const view = { scale: 1, x: 0, y: 0 };
    for (let i = 0; i < steps; i++) approach(view, target, 5, 0.5 / steps);
    return view;
  };
  const slow = run(5);
  const fast = run(60);
  near(slow.x, fast.x);
  near(slow.scale, fast.scale);
});

test("the camera at rest leaves every layer on the fitted view", () => {
  const base = fit(STAGES.desktop, { width: 1440, height: 900 });
  const out = { scale: 0, x: 0, y: 0 };
  for (const depth of [0, 0.4, 1, 1.4]) {
    layerView(base, { x: 0, y: 0, zoom: 1 }, depth, out);
    near(out.scale, base.scale);
    near(out.x, base.x);
    near(out.y, base.y);
  }
});

test("nearer layers move more, and depth 0 does not move at all", () => {
  const base = fit(STAGES.desktop, { width: 1440, height: 900 });
  const camera = { x: 30, y: -10, zoom: 1.1 };
  const focusAt = (depth) => onScreen(layerView(base, camera, depth, { scale: 0, x: 0, y: 0 }), FOCUS.x, FOCUS.y)[0];
  const rest = onScreen(base, FOCUS.x, FOCUS.y)[0];
  near(focusAt(0), rest);
  assert.ok(rest - focusAt(1) > rest - focusAt(0.4));
  assert.ok(rest - focusAt(0.4) > 0);
});

const SCREENS = [
  { size: [390, 844], title: [22, 190, 346, 250], bout: [0, 110, 390, 420] },
  { size: [844, 390], title: [470, 60, 340, 300], bout: [130, 60, 584, 310] },
  { size: [1440, 900], title: [460, 480, 512, 380], bout: [40, 100, 1360, 680] },
  { size: [2560, 1080], title: [1300, 160, 1180, 860], bout: [40, 120, 2480, 820] },
];
const rect = ([x, y, width, height]) => ({ x, y, width, height });

for (const { size: [width, height], title, bout } of SCREENS) {
  test(`the set covers the screen through every move at ${width}x${height}`, () => {
    // The hardest the springs in scene.ts can throw the camera, with room to spare.
    const cameras = [-90, 0, 90].flatMap((x) => [0.8, 1, 1.25].map((zoom) => ({ x, y: 0, zoom })));
    for (const [from, to] of [[title, bout], [bout, title]]) {
      const base = fit(rect(from), { width, height });
      const target = fit(rect(to), { width, height });
      for (let frame = 0; frame <= 60; frame++) {
        for (const camera of cameras) {
          for (const depth of [0.2, 0.3, 0.4, 0.52, 0.66, 0.75, 1, 1.2, 1.4]) {
            const view = layerView(base, camera, depth, { scale: 0, x: 0, y: 0 });
            assert.ok(onScreen(view, SET.left, 0)[0] <= 0);
            assert.ok(onScreen(view, SET.left + SET.width, 0)[0] >= width);
          }
        }
        approach(base, target, 5, 1 / 60);
      }
    }
  });
}

test('camera flashes stay under three a second', () => {
  assert.ok(FLASH_GAP > 1 / 3, `${FLASH_GAP}s apart`);
});
