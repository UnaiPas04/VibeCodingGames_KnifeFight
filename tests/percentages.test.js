// Percentages that add up to 100, as the odds panel of the card preview shares them out (npm run cards).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rebalance } from '../source/src/core/percentages.js';

const total = (/** @type {Record<string, number>} */ v) => Object.values(v).reduce((sum, x) => sum + Math.round(x * 10), 0) / 10;

test('changing a percentage shares the rest out in proportion, and the total stays 100', () => {
  assert.deepEqual(rebalance({ a: 40, b: 40, c: 20 }, 'a', 70), { a: 70, b: 20, c: 10 });
  assert.deepEqual(rebalance({ a: 100, b: 0, c: 0 }, 'a', 50), { a: 50, b: 25, c: 25 }, 'nothing to keep the proportion of');
  for (let v = 0; v <= 100; v += 0.7) assert.equal(total(rebalance({ a: 33.3, b: 33.3, c: 33.4, d: 0 }, 'a', v)), 100);
});

test('locked percentages do not move: the changed one takes what is left at most', () => {
  assert.deepEqual(rebalance({ a: 40, b: 40, c: 20 }, 'a', 50, ['b']), { a: 50, b: 40, c: 10 });
  assert.deepEqual(rebalance({ a: 40, b: 40, c: 20 }, 'a', 90, ['b']), { a: 60, b: 40, c: 0 });
  assert.deepEqual(rebalance({ a: 40, b: 60 }, 'a', 10, ['b']), { a: 40, b: 60 }, 'nobody to give it to');
  assert.deepEqual(rebalance({ a: 100 }, 'a', 10), { a: 100 }, 'alone in its group');
  assert.deepEqual(rebalance({ a: 40, b: 60 }, 'a', NaN), { a: 0, b: 100 });
});
