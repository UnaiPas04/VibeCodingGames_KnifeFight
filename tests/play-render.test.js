// Tests for where the arena goes on the canvas in combat, and the bars and the name of a crab.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARENA, BARS, NAMES, VIEW } from '../source/src/config.js';
import { createCrab } from '../source/src/entities/crab.js';
import { barsTop } from '../source/src/scenes/play-render.js';
import { CANVAS_TOP, applyArenaView, toCanvas } from '../source/src/systems/arena-view.js';

const crabAt = (/** @type {number} */ y) => Object.assign(createCrab({ id: 1, color: '#ffffff', x: ARENA.x, y }), { name: 'Player' });
const near = (/** @type {number} */ a, /** @type {number} */ b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ~ ${b}`);

test('arena view: the drawing and the pointer agree on where everything is', () => {
  let [k, dx, dy] = [1, 0, 0];
  const ctx = /** @type {any} */ ({
    scale: (/** @type {number} */ s) => void (k *= s),
    translate: (/** @type {number} */ x, /** @type {number} */ y) => void ([dx, dy] = [dx + x * k, dy + y * k])
  });
  applyArenaView(ctx);
  for (const p of [{ x: 0, y: 0 }, { x: ARENA.x, y: ARENA.y }, { x: 471, y: 33 }]) {
    near(toCanvas(p).x, p.x * k + dx);
    near(toCanvas(p).y, p.y * k + dy);
  }
  near(toCanvas({ x: 0, y: CANVAS_TOP }).y, 0);
});

test('arena view: the whole wall fits in the canvas', () => {
  const reach = ARENA.radius + ARENA.edge.foamGap + 2;
  assert.ok(toCanvas({ x: 0, y: ARENA.y - reach }).y > 0);
  assert.ok(toCanvas({ x: 0, y: ARENA.y + reach }).y < VIEW.height);
});

test('bars: always over the crab, and the name fits in the canvas even against the top wall', () => {
  for (const y of [ARENA.y, ARENA.y - ARENA.radius + crabAt(0).r]) {
    const c = crabAt(y);
    near(barsTop(c) + BARS.height * 2 + BARS.gap + BARS.offset, c.y - c.r);
    assert.ok(barsTop(c) - NAMES.gap - NAMES.height >= CANVAS_TOP);
  }
});

test('bars: those of a crab in the air at the top stay in the canvas', () => {
  const c = Object.assign(crabAt(ARENA.y - ARENA.radius + 9), { stun: 0.5, stunTotal: 1 });
  near(barsTop(c) - NAMES.gap - NAMES.height, CANVAS_TOP);
});
