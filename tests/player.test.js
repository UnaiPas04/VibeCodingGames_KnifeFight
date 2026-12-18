// Tests for the player circle movement.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPlayer, playerBox, updatePlayer } from '../source/src/entities/player.js';

const bounds = { w: 320, h: 180 };
const tuning = { speed: 100, accel: 10000 };
const DT = 1 / 60;

test('player moves in the input direction', () => {
  const p = createPlayer(100, 100, 6);
  updatePlayer(p, { x: 0, y: -1 }, tuning, bounds, DT);
  assert.ok(p.y < 100);
  assert.equal(p.x, 100);
});

test('the whole circle stays inside the bounds', () => {
  const p = createPlayer(310, 170, 6);
  for (let i = 0; i < 120; i++) updatePlayer(p, { x: 1, y: 1 }, tuning, bounds, DT);
  assert.equal(p.x, bounds.w - p.r);
  assert.equal(p.y, bounds.h - p.r);
  for (let i = 0; i < 600; i++) updatePlayer(p, { x: -1, y: -1 }, tuning, bounds, DT);
  assert.equal(p.x, p.r);
  assert.equal(p.y, p.r);
});

test('diagonal movement is not faster', () => {
  const p = createPlayer(100, 100, 6);
  updatePlayer(p, { x: 1, y: 1 }, tuning, bounds, DT);
  assert.ok(Math.hypot(p.vx, p.vy) <= tuning.speed + 1e-9);
});

test('player stops when there is no input', () => {
  const p = createPlayer(100, 100, 6);
  updatePlayer(p, { x: 1, y: 0 }, tuning, bounds, DT);
  for (let i = 0; i < 10; i++) updatePlayer(p, { x: 0, y: 0 }, tuning, bounds, DT);
  assert.equal(p.vx, 0);
});

test('playerBox wraps the circle', () => {
  assert.deepEqual(playerBox(createPlayer(10, 20, 5)), { x: 5, y: 15, w: 10, h: 10 });
});
