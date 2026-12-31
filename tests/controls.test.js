// Tests for the human controls (input state -> Intent), including the mouse wheel spin.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONTROLS } from '../source/src/config.js';
import { createHumanControls, readHumanIntent } from '../source/src/systems/controls.js';

const DT = 1 / 60;
const crab = { x: 0, y: 0 };

/** A fake input: held actions and a pointer. */
function fakeInput(held = /** @type {string[]} */ ([]), pointer = {}) {
  return {
    axis: (/** @type {string} */ neg, /** @type {string} */ pos) => (held.includes(pos) ? 1 : 0) - (held.includes(neg) ? 1 : 0),
    down: (/** @type {string} */ a) => held.includes(a),
    pressed: (/** @type {string} */ a) => held.includes(a),
    pointer: { x: 10, y: 0, down: false, released: false, altDown: false, altReleased: false, wheel: 0, ...pointer }
  };
}

test('turning the wheel spins for a while, in the wheel direction, then stops', () => {
  const c = createHumanControls();
  let intent = readHumanIntent(c, fakeInput([], { wheel: 100 }), crab, DT);
  assert.deepEqual([intent.spin, intent.spinDir], [true, 1]);
  intent = readHumanIntent(c, fakeInput([], { wheel: -100 }), crab, DT);
  assert.equal(intent.spinDir, -1, 'wheel up turns the other way');
  for (let t = 0; t < CONTROLS.wheelSpinHold - 2 * DT; t += DT) intent = readHumanIntent(c, fakeInput(), crab, DT);
  assert.equal(intent.spin, true, 'still spinning shortly after the last wheel movement');
  for (let i = 0; i < 5; i++) intent = readHumanIntent(c, fakeInput(), crab, DT);
  assert.equal(intent.spin, false);
});

test('no key spins: only the mouse wheel does', () => {
  const c = createHumanControls();
  const held = ['spin', 'Space', 'ShiftLeft'];
  const fake = { ...fakeInput(held), down: () => true }; // every key action held
  assert.equal(readHumanIntent(c, fake, crab, DT).spin, false);
});

test('the emote key shows the happy face', () => {
  const c = createHumanControls();
  assert.equal(readHumanIntent(c, fakeInput(['emote']), crab, DT).emote, true);
  assert.equal(readHumanIntent(c, fakeInput(), crab, DT).emote, false, 'once per press');
});

test('movement, aim and mouse buttons map to the intent', () => {
  const c = createHumanControls();
  const intent = readHumanIntent(c, fakeInput(['right', 'up'], { x: 0, y: 10, down: true, altReleased: true }), crab, DT);
  assert.deepEqual([intent.moveX, intent.moveY, intent.preview, intent.slash, intent.stab], [1, -1, 'stab', true, false]);
  assert.ok(Math.abs(intent.aim - Math.PI / 2) < 1e-9);
});
