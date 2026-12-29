// Won krill flying to the krill row under a trial, and where the pairs trial's fly from.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TRIALS } from '../source/src/config.js';
import { createPrizeTracker, flightAt, landed, trackPrize } from '../source/src/scenes/trials/prize-flight.js';
import { pairsPrizeFrom, drawPairs } from '../source/src/scenes/trials/pairs-render.js';
import { createTrial, trialPlayer } from '../source/src/systems/trial.js';
import { cardRect, flipCard } from '../source/src/systems/trials/pairs.js';

const FLY = TRIALS.prizeFly;

/** A canvas context that does nothing (the drawing is not checked here). */
const noCanvas = /** @type {any} */ (new Proxy({ createLinearGradient: () => ({ addColorStop() {} }) }, { get: (t, k) => (k in t ? /** @type {any} */ (t)[k] : () => {}), set: (t, k, v) => (((/** @type {any} */ (t))[k] = v), true) }));

test('prize flight: new krill fly one after another from where they were won, and fill their slot when they land', () => {
  const tr = createPrizeTracker();
  trackPrize(tr, 0, 0, () => assert.fail('nothing won yet'));
  assert.equal(landed(tr, 0), false);
  const spots = [{ x: 10, y: 20 }, { x: 30, y: 40 }];
  trackPrize(tr, 2, 1, () => spots);
  assert.deepEqual(tr.label, { n: 2, at: 1 }, '"+2" next to the row');
  assert.deepEqual(tr.flights.map((f) => [f.slot, f.from, f.start]), [[0, spots[0], 1], [1, spots[1], 1 + FLY.stagger]]);
  assert.equal(landed(tr, 0), false, 'still flying');
  const to = { x: 100, y: 300 };
  assert.deepEqual(flightAt(tr.flights[0], to, 1), spots[0], 'takes off where it was won');
  assert.equal(flightAt(tr.flights[1], to, 1), null, 'the second waits its turn');
  const end = /** @type {{x: number, y: number}} */ (flightAt(tr.flights[0], to, 1 + FLY.time));
  assert.ok(Math.abs(end.x - to.x) < 1e-9 && Math.abs(end.y - to.y) < 1e-9, 'lands in its slot');
  trackPrize(tr, 2, 1 + FLY.time + 0.01, () => spots);
  assert.equal(landed(tr, 0), true, 'landed: the slot shows it');
  assert.equal(landed(tr, 1), false, 'the second is still on its way');
  trackPrize(tr, 2, 1 + FLY.stagger + FLY.time + 0.01, () => spots);
  assert.deepEqual([landed(tr, 1), landed(tr, 2)], [true, false]);
  // The trial started over (the tutorial's videos loop): nothing flies, the row empties.
  trackPrize(tr, 0, 0, () => spots);
  assert.deepEqual([tr.flights.length, landed(tr, 0)], [0, false]);
});

test('prize flight: joining a trial already scored shows the krill without flights', () => {
  const tr = createPrizeTracker();
  trackPrize(tr, 3, 5, () => assert.fail('no flight on the first look'));
  assert.deepEqual([landed(tr, 2), landed(tr, 3), tr.flights.length], [true, false, 0]);
});

test('pairs: the krill of a pair flies from between its two cards', () => {
  const trial = createTrial('pairs', [{ id: 0, bot: null }], 4);
  trial.time = 1;
  const me = /** @type {any} */ (trialPlayer(trial, 0));
  const { board } = me.state;
  for (const color of [2, 0, 3, 1]) {
    const [a, b] = board.flatMap((/** @type {number} */ c, /** @type {number} */ i) => (c === color ? [i] : []));
    flipCard(trial, me, a, trial.time);
    flipCard(trial, me, b, trial.time);
    drawPairs(noCanvas, trial, me);
    const [p, q] = [cardRect(a), cardRect(b)];
    assert.deepEqual(pairsPrizeFrom(trial, me), [{ x: (p.x + q.x + p.w) / 2, y: (p.y + q.y + p.h) / 2 }]);
  }
});
