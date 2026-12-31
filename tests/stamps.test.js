// Stamps: costly drawings kept as pictures (core/stamps.js).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStamps, stampScale } from '../source/src/core/stamps.js';

/** A canvas context at a scale, counting the pictures copied onto it. @param {number} scale */
function screen(scale) {
  const ctx = { copied: 0, getTransform: () => ({ a: scale, b: 0 }), drawImage: () => void ctx.copied++ };
  return /** @type {any} */ (ctx);
}
const makeCanvas = (/** @type {number} */ side) => /** @type {any} */ ({ addEventListener() {}, width: side, getContext: () => ({ setTransform() {} }) });

test('stamps: a drawing is painted once, then copied', () => {
  const stamps = createStamps({ makeCanvas });
  const ctx = screen(2);
  let painted = 0;
  for (let i = 0; i < 10; i++) stamps.draw(ctx, 'a', 10, () => painted++);
  assert.deepEqual([painted, ctx.copied], [1, 10]);
  stamps.draw(ctx, 'b', 10, () => painted++);
  assert.equal(painted, 2, 'another drawing');
});

test('stamps: few sizes, never smaller than shown', () => {
  const sizes = new Set();
  for (let s = 1; s <= 2; s += 0.01) {
    assert.ok(stampScale(s) >= s);
    sizes.add(stampScale(s));
  }
  assert.ok(sizes.size <= 4, `${sizes.size} sizes`);
});

test('stamps: only the most recent ones are kept', () => {
  const stamps = createStamps({ max: 2, makeCanvas });
  /** @type {string[]} */
  const painted = [];
  for (const key of ['a', 'b', 'a', 'c', 'a', 'b']) stamps.draw(screen(1), key, 5, () => painted.push(key));
  assert.deepEqual(painted, ['a', 'b', 'c', 'b'], 'b was the oldest when c came');
});

test('stamps: drawn directly when too large or without a page', () => {
  const ctx = screen(100);
  /** @type {any[]} */
  const on = [];
  createStamps({ makeCanvas }).draw(ctx, 'a', 50, (to) => on.push(to));
  createStamps().draw(ctx, 'a', 1, (to) => on.push(to));
  assert.ok(on.length === 2 && on.every((to) => to === ctx) && ctx.copied === 0);
});
