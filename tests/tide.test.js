// The looping curve (core/curve.js) and the tide made with it. The shape of the match's tide is data
// that changes with every retune (npm run tide): only its validity is checked here.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ARENA } from '../source/src/config.js';
import { constantCurve, curveAt, curveMax, formatCurve } from '../source/src/core/curve.js';
import { isInRing, shoreRadius, widestShore } from '../source/src/systems/arena.js';
import { TIDE, normalizeTide, shoreShare } from '../source/src/systems/tide.js';

/** @param {number} t @param {number} value @param {string} ease @param {number} [h] Length of flat handles. */
const point = (t, value, ease, h = 0) => ({ t, value, ease, in: { t: -h, value: 0 }, out: { t: h, value: 0 } });
const near = (/** @type {number} */ a, /** @type {number} */ b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);

test('curve: straight stretches, the last one back to the first point, and it loops', () => {
  const c = normalizeTide({ length: 10, points: [point(0, 0.8, 'linear'), point(4, 0.4, 'linear')] });
  near(curveAt(c, 0), 0.8);
  near(curveAt(c, 1), 0.7);
  near(curveAt(c, 4), 0.4);
  near(curveAt(c, 7), 0.6);
  near(curveAt(c, 21), 0.7);
  near(curveAt(c, -3), 0.6);
});

test('curve: bezier stretches pass through the points and ease in and out with flat handles', () => {
  const c = normalizeTide({ length: 20, points: [point(0, 0.8, 'bezier', 4), point(10, 0.4, 'bezier', 4)] });
  near(curveAt(c, 0), 0.8);
  near(curveAt(c, 10), 0.4);
  near(curveAt(c, 5), 0.6, 1e-5);
  assert.ok(curveAt(c, 1) > 0.76 + 0.02, 'slower than a straight line at the start');
  assert.ok(curveAt(c, 9) < 0.44 - 0.02, 'and at the end');
});

test('curve: handles longer than their stretch never make time go back; steep ones stay inside the limits', () => {
  const p = { ...point(0, 0.9, 'bezier', 100), out: { t: 100, value: 40 } };
  const c = normalizeTide({ length: 10, points: [p, point(5, 0.3, 'bezier', 100)] });
  for (let t = 0; t < 10; t += 0.01) {
    const v = shoreShare(c, t);
    assert.ok(v >= ARENA.tide.min && v <= ARENA.tide.max);
    assert.ok(Number.isFinite(curveAt(c, t)));
  }
});

test('curve: what is not valid is refused with a clear message; a saved curve reads back the same', () => {
  const ok = [point(0, 0.8, 'linear'), point(4, 0.4, 'bezier', 1)];
  const bad = (/** @type {any} */ data, /** @type {RegExp} */ message) => assert.throws(() => normalizeTide(data), message);
  bad(null, /length/);
  bad({ length: 0, points: ok }, /length/);
  bad({ length: 10, points: [] }, /at least one/);
  bad({ length: 10, points: [point(1, 0.8, 'linear')] }, /first point/);
  bad({ length: 4, points: ok }, /in order/);
  bad({ length: 10, points: [ok[0], point(4, 2, 'linear')] }, /value/);
  bad({ length: 10, points: [point(0, 0.8, 'wavy')] }, /ease/);
  bad({ length: 10, points: [{ ...ok[0], out: { t: -1, value: 0 } }] }, /wrong way/);
  const c = normalizeTide({ length: 10, points: ok });
  assert.deepEqual(normalizeTide(JSON.parse(formatCurve(c))), c);
});

test('the tide of the match is valid, saved as the editor saves it, and never jumps at the end of its loop', () => {
  const text = readFileSync(new URL('../source/assets/data/tide.json', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  assert.equal(text, formatCurve(normalizeTide(JSON.parse(text))));
  near(curveAt(TIDE, TIDE.length - 1e-7), curveAt(TIDE, 0), 1e-3);
  near(widestShore, ARENA.radius * Math.min(curveMax(TIDE), ARENA.tide.max));
});

test('the tide moves the shore: a crab between two shores is in the water only when the island is small', () => {
  const tide = normalizeTide({ length: 10, points: [point(0, 0.9, 'linear'), point(5, 0.5, 'linear')] });
  near(shoreRadius(5, tide), ARENA.radius * 0.5);
  const crab = { x: ARENA.x + ARENA.radius * 0.7, y: ARENA.y };
  assert.equal(isInRing(crab, 0, tide), false);
  assert.equal(isInRing(crab, 5, tide), true);
  assert.equal(isInRing(crab, 5, constantCurve(0.9)), false);
});
