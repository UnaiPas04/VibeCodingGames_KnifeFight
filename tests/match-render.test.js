// The map of the card pick: a kept picture of the paused arena, painted again only when it would look
// different; nothing is painted in the other pauses.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARENA, TRIALS } from '../source/src/config.js';
import { createMatchPainter } from '../source/src/scenes/match-render.js';
import { createEffects } from '../source/src/scenes/play-render.js';
import { createMatch } from '../source/src/systems/match.js';

const lineup = ['a', 'b'].map((id) => ({ id, name: id, color: '#ff0000', bot: false }));

/** A match in the card pick, its painter, its map and how many times the arena was painted. */
function setup() {
  const canvas = { width: 640, height: 360 };
  const ctx = /** @type {any} */ (new Proxy({ canvas }, { get: (target, key) => (key in target ? /** @type {any} */ (target)[key] : () => ({ addColorStop() {} })) }));
  /** @type {number[]} */
  let placed = [];
  /** @type {(() => void)[]} What the map calls when it is given back. */
  const listeners = [];
  const map = /** @type {any} */ ({ width: 0, height: 0, addEventListener: (/** @type {string} */ _, /** @type {() => void} */ fn) => void listeners.push(fn), getContext: () => ({ setTransform: (/** @type {number[]} */ ...to) => void (placed = to) }) });
  const match = createMatch(lineup, ['aim']);
  match.phase = 'cards';
  const effects = createEffects();
  const seen = { painted: 0 };
  const painter = createMatchPainter({ paint: () => void seen.painted++ });
  /** @param {number} frames */
  const run = (frames) => {
    for (let i = 0; i < frames; i++) {
      match.clock += 1 / 60;
      effects.update(1 / 60, match.world.crabs, match.world.urchins.items);
      painter.draw(ctx, match, effects, 0, (key) => key, null, match.phase === 'cards' ? map : null);
    }
  };
  return { canvas, listeners, map, match, placed: () => placed, run, seen };
}

test('map: painted once while nothing changes, again in another size; not in the ranking', () => {
  const { canvas, match, run, seen } = setup();
  match.phase = 'ranking';
  run(60);
  assert.equal(seen.painted, 0);
  match.phase = 'cards';
  match.clock = 0;
  run(300);
  assert.equal(seen.painted, 1);
  canvas.width = 1280;
  run(10);
  assert.equal(seen.painted, 2);
});

test('map: painted again when the browser lost it, listening only once', () => {
  const { listeners, run, seen } = setup();
  run(10);
  assert.deepEqual([seen.painted, listeners.length], [1, 1]);
  listeners[0]();
  run(10);
  assert.deepEqual([seen.painted, listeners.length], [2, 1]);
});

test('map: a health bar still moving is followed a few times a second, to its end', () => {
  const { match, run, seen } = setup();
  run(1);
  match.world.crabs[0].hp *= 0.5;
  run(240);
  assert.ok(seen.painted > 3 && seen.painted <= 1 + 4 * TRIALS.mapHz, `${seen.painted}`);
  const settled = seen.painted;
  run(240);
  assert.equal(seen.painted, settled, 'still again');
});

test('map: it shows the whole arena, in its middle', () => {
  const { canvas, map, placed, run } = setup();
  canvas.width = 1280;
  run(1);
  const [unit, , , , x, y] = placed();
  assert.equal(unit, 2);
  assert.ok(map.width === map.height && map.width >= ARENA.radius * 2 * unit);
  assert.ok(Math.abs(ARENA.x * unit + x - map.width / 2) <= 1 && Math.abs(ARENA.y * unit + y - map.height / 2) <= 1);
});
