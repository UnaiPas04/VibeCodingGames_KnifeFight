// The island of the arena, and the same sand and water in the trials (scenes/island-art.js).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARENA, TRIALS } from '../source/src/config.js';
import { edgePath, widened } from '../source/src/scenes/island-art.js';
import { STRIP } from '../source/src/scenes/trials/scenery.js';

/** Points of an edge. @param {import('../source/src/scenes/island-art.js').Shape} shape @param {{time: number, phase: number} | null} [waves] */
function edge(shape, waves) {
  /** @type {{x: number, y: number}[]} */
  const points = [];
  const add = (/** @type {number} */ x, /** @type {number} */ y) => void points.push({ x, y });
  edgePath(/** @type {any} */ ({ beginPath() {}, closePath() {}, moveTo: add, lineTo: add }), shape, waves);
  return points;
}

test('island: without waves the edge is the exact shape; with them it moves, but never further than their height', () => {
  const circle = { x: 10, y: 20, w: 50, h: 50 };
  for (const p of edge(circle)) assert.ok(Math.abs(Math.hypot(p.x - 10, p.y - 20) - 50) < 1e-9);
  const reach = ARENA.waves.amp * 1.2 + 1e-9; // both sets of waves (0.7) and the wash (0.5)
  for (const time of [0, 0.7, 2, 9]) for (const p of edge(circle, { time, phase: 1.2 })) assert.ok(Math.abs(Math.hypot(p.x - 10, p.y - 20) - 50) <= reach);
  assert.notDeepEqual(edge(circle, { time: 0, phase: 0 }), edge(circle, { time: 1, phase: 0 }));
});

test('arena wall: its waves stay close to the real wall', () => {
  const look = ARENA.edge.waves;
  const circle = { x: 0, y: 0, w: ARENA.radius, h: ARENA.radius };
  const off = [0, 1, 4, 9].flatMap((time) => edge(circle, { time, phase: 0, look }).map((p) => Math.abs(Math.hypot(p.x, p.y) - ARENA.radius)));
  assert.ok(Math.max(...off) > 0.2 && Math.max(...off) < 1.5);
});

test('island: a square shape reaches its sides, and grows on every side', () => {
  const xs = edge(widened({ x: 0, y: 0, w: 40, h: 20, square: 12 }, 5)).map((p) => p.x);
  assert.ok(Math.abs(Math.max(...xs) - 45) < 0.5 && Math.abs(Math.min(...xs) + 45) < 0.5);
});

test('current: the waves of the shore never uncover the middle of the sides of the water to cross', () => {
  const { h, w, x, y } = TRIALS.current.strip;
  for (let time = 0; time < 12; time += 0.25) {
    for (const p of edge(STRIP, { time, phase: 2.6 })) {
      if (Math.abs(p.y - y) < h * 0.3) assert.ok(Math.abs(p.x - x) >= w / 2 - 1, `side at ${time}`);
      if (Math.abs(p.x - x) < w * 0.3) assert.ok(Math.abs(p.y - y) >= h / 2 - 1, `shore at ${time}`);
    }
  }
});
