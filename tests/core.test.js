// Unit tests for core helpers. Run with: npm test

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { circleRectOverlap, circlesOverlap, clamp, fitGrid, rectsOverlap } from '../source/src/core/math.js';
import { createRng } from '../source/src/core/rng.js';
import { createEvents } from '../source/src/core/events.js';

test('clamp keeps values in range', () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-1, 0, 3), 0);
  assert.equal(clamp(2, 0, 3), 2);
});

test('rectsOverlap detects overlap and touching edges as separate', () => {
  const a = { x: 0, y: 0, w: 10, h: 10 };
  assert.equal(rectsOverlap(a, { x: 5, y: 5, w: 10, h: 10 }), true);
  assert.equal(rectsOverlap(a, { x: 10, y: 0, w: 10, h: 10 }), false);
});

test('circle overlaps', () => {
  assert.equal(circlesOverlap({ x: 0, y: 0, r: 5 }, { x: 8, y: 0, r: 5 }), true);
  assert.equal(circlesOverlap({ x: 0, y: 0, r: 5 }, { x: 11, y: 0, r: 5 }), false);
  assert.equal(circleRectOverlap({ x: -3, y: 5, r: 4 }, { x: 0, y: 0, w: 10, h: 10 }), true);
});

test('rng shuffles a copy: the same items, every order as likely', () => {
  const rng = createRng(1);
  const list = [1, 2, 3];
  /** @type {Record<string, number>} */
  const seen = {};
  for (let i = 0; i < 6000; i++) {
    const order = rng.shuffle(list).join('');
    seen[order] = (seen[order] ?? 0) + 1;
  }
  assert.deepEqual(list, [1, 2, 3]);
  assert.deepEqual(Object.keys(seen).sort(), ['123', '132', '213', '231', '312', '321']);
  assert.ok(Object.values(seen).every((n) => Math.abs(n - 1000) < 150));
});

test('rng is deterministic for a seed', () => {
  const a = createRng(42);
  const b = createRng(42);
  const seqA = Array.from({ length: 5 }, () => a.next());
  const seqB = Array.from({ length: 5 }, () => b.next());
  assert.deepEqual(seqA, seqB);
  for (const v of seqA) assert.ok(v >= 0 && v < 1);
  const r = createRng(1);
  for (let i = 0; i < 100; i++) {
    const n = r.int(1, 6);
    assert.ok(n >= 1 && n <= 6 && Number.isInteger(n));
  }
});

test('events: on, emit, unsubscribe', () => {
  const events = createEvents();
  let got = 0;
  const off = events.on('hit', (n) => (got += n));
  events.emit('hit', 2);
  off();
  events.emit('hit', 5);
  assert.equal(got, 2);
});

test('fitGrid: boxes shrink only when they do not fit', () => {
  const box = { w: 100, h: 100 };
  assert.equal(fitGrid(4, { w: 1000, h: 1000 }, box, 10), 1);
  assert.equal(fitGrid(4, { w: 105, h: 105 }, box, 10), 0.5, 'two rows of two');
});
