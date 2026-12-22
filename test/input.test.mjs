import assert from 'node:assert/strict';
import test from 'node:test';

import { keyAction, readPad, swipeAction } from '../src/scripts/game/input.ts';

test('every documented key maps to its action, and nothing else does', () => {
  const expected = {
    left: ['ArrowLeft', 'KeyA'],
    right: ['ArrowRight', 'KeyD'],
    duck: ['ArrowDown', 'KeyS'],
    counter: ['Space', 'KeyJ'],
  };
  for (const [action, codes] of Object.entries(expected)) {
    for (const code of codes) assert.equal(keyAction(code), action, code);
  }
  for (const code of ['ArrowUp', 'KeyW', 'Enter', 'Tab', 'KeyR', '']) assert.equal(keyAction(code), null, code);
});

test('a swipe is judged on its main direction once it is long enough', () => {
  assert.equal(swipeAction(-40, 12), 'left');
  assert.equal(swipeAction(40, -12), 'right');
  assert.equal(swipeAction(10, 40), 'duck');
  assert.equal(swipeAction(5, -60), null, 'up means nothing');
  assert.equal(swipeAction(12, 12), null, 'too short to be a swipe');
});

const pad = (pressed = [], axes = [0, 0]) => ({
  buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: pressed.includes(index) })),
  axes,
});
const none = new Set();

test('the d-pad, face button and start button are read from the standard mapping', () => {
  assert.deepEqual([...readPad(pad([14]), none)], ['left']);
  assert.deepEqual([...readPad(pad([15]), none)], ['right']);
  assert.deepEqual([...readPad(pad([13]), none)], ['duck']);
  assert.deepEqual([...readPad(pad([0]), none)], ['counter']);
  assert.deepEqual([...readPad(pad([9]), none)], ['pause']);
  assert.equal(readPad({ buttons: [], axes: [] }, none).size, 0, 'a pad with nothing on it is harmless');
});

test('the stick needs a firm push, and a wobble does not press it twice', () => {
  assert.equal(readPad(pad([], [-0.5, 0]), none).size, 0);
  const held = readPad(pad([], [-0.9, 0]), none);
  assert.deepEqual([...held], ['left']);
  assert.deepEqual([...readPad(pad([], [-0.5, 0]), held)], ['left'], 'still held while it wobbles');
  assert.equal(readPad(pad([], [-0.2, 0]), held).size, 0, 'released once it falls back');
  assert.deepEqual([...readPad(pad([], [0, 0.9]), none)], ['duck']);
});
