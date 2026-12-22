import test from "node:test";
import assert from "node:assert/strict";
import { flatInks, flatLight, INK_RGB, plateInks, plateLight, sheer, STOCK } from "../src/scripts/game/render/inks.ts";

const channels = (style) => style.match(/[\d.]+/g).map(Number);

test("each ink prints from its own channel of the plate", () => {
  const inks = plateInks();
  assert.deepEqual(channels(inks("red")), [255, 0, 0]);
  assert.deepEqual(channels(inks("cream")), [0, 255, 0]);
  assert.deepEqual(channels(inks("gold")), [0, 0, 255]);
  assert.deepEqual(channels(inks("key")), [0, 0, 0]);
});

test("density is clamped and rises with the value asked for", () => {
  const inks = plateInks();
  assert.equal(inks("cream", 4), inks("cream", 1));
  assert.equal(inks("cream", -1), inks("cream", 0));
  assert.ok(channels(inks("cream", 0.3))[1] < channels(inks("cream", 0.6))[1]);
});

test("without a press, inks are the real colours on the real stock", () => {
  const inks = flatInks();
  assert.deepEqual(channels(inks("red")), [...INK_RGB.red]);
  assert.deepEqual(channels(inks("gold", 0)), [...STOCK]);
  assert.deepEqual(channels(inks("key")), [...STOCK]);
});

test("the house turns from cream to red as the fight heats up", () => {
  const [, smoke] = channels(plateLight.smoke(0.3));
  assert.ok(smoke > 0);
  assert.deepEqual(channels(plateLight.wash(0)), [0, 255, 255]);
  const [red, cream] = channels(plateLight.wash(1));
  assert.equal(red, 255);
  assert.ok(cream < 128);
  // Flat colour starts untouched.
  assert.deepEqual(channels(flatLight(flatInks()).wash(0)), [255, 255, 255]);
});

test("a sheer ink keeps its colour and gains an alpha", () => {
  assert.equal(sheer("rgb(1 2 3)", 0.5), "rgb(1 2 3 / 0.5)");
});
