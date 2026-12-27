// Tests for the rules of the urchin lab (tools/urchin-lab/rules.js).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { curveAt } from '../source/src/core/curve.js';
import { TIDE } from '../source/src/systems/tide.js';
import { createUrchins, urchinAtWall } from '../source/src/systems/urchins.js';
import { LAB, fasterTide, keepCount } from '../tools/urchin-lab/rules.js';

const DT = 1 / 60;

test('lab: the tide does the same, twice as fast', () => {
  const fast = fasterTide(TIDE, LAB.tideSpeed);
  assert.equal(LAB.tideSpeed, 2);
  for (let t = 0; t < TIDE.length; t += 0.7) assert.ok(Math.abs(curveAt(fast, t / 2) - curveAt(TIDE, t)) < 1e-6, `at ${t}`);
});

test('lab: the number of urchins follows the slider, past the limit of the game', () => {
  const state = createUrchins();
  const timer = { wait: 0 };
  const go = (/** @type {number} */ target, /** @type {number} */ steps) => {
    for (let i = 0; i < steps; i++) keepCount(timer, state, target, DT, (id) => urchinAtWall(id, id));
    return state.items.length;
  };
  assert.equal(go(5, 1), 1, 'one by one');
  assert.equal(go(LAB.urchins.max, 600), LAB.urchins.max);
  assert.equal(go(3, 1), 3, 'extra ones go at once');
  assert.equal(go(0, 1), 0);
});
