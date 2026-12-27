// The paused arena behind the trials: a kept picture, taken again only when it would look different.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TRIALS } from '../source/src/config.js';
import { createMatchPainter } from '../source/src/scenes/match-render.js';
import { createEffects } from '../source/src/scenes/play-render.js';
import { createMatch } from '../source/src/systems/match.js';

const lineup = ['a', 'b'].map((id) => ({ id, name: id, color: '#ff0000', bot: false }));

/** A paused match, its painter and how many times the arena was drawn. */
function setup() {
  const canvas = { width: 640, height: 360 };
  const ctx = /** @type {any} */ ({ canvas, save() {}, restore() {}, setTransform() {}, drawImage() {} });
  const match = createMatch(lineup, ['aim']);
  match.phase = 'ranking';
  const effects = createEffects();
  const seen = { painted: 0 };
  const painter = createMatchPainter({ makeCanvas: () => /** @type {any} */ ({ width: 0, height: 0, getContext: () => ({ drawImage() {} }) }), paint: () => void seen.painted++ });
  /** @param {number} frames */
  const run = (frames) => {
    for (let i = 0; i < frames; i++) {
      match.clock += 1 / 60;
      effects.update(1 / 60, match.world.crabs, match.world.urchins.items);
      painter.draw(ctx, match, effects, 0, (key) => key);
    }
  };
  return { canvas, match, run, seen };
}

test('paused arena: drawn once while nothing changes, again in another phase or size', () => {
  const { canvas, match, run, seen } = setup();
  run(300);
  assert.equal(seen.painted, 1);
  match.phase = 'cards';
  match.clock = 0;
  run(300);
  assert.equal(seen.painted, 2);
  canvas.width = 1280;
  run(10);
  assert.equal(seen.painted, 3);
});

test('paused arena: a health bar still moving is followed a few times a second, to its end', () => {
  const { match, run, seen } = setup();
  run(1);
  match.world.crabs[0].hp *= 0.5;
  run(240);
  assert.ok(seen.painted > 3 && seen.painted <= 1 + 4 * TRIALS.backdropHz, `${seen.painted}`);
  const settled = seen.painted;
  run(240);
  assert.equal(seen.painted, settled, 'still again');
});
