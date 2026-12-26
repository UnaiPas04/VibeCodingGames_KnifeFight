// Won krill flying to the krill row under a trial, and the golden pair of the pairs trial.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TRIALS } from '../source/src/config.js';
import { createPrizeTracker, flightAt, landed, trackPrize } from '../source/src/scenes/trials/prize-flight.js';
import { pairsPrizeFrom, drawPairs } from '../source/src/scenes/trials/pairs-render.js';
import { createTrial, trialPlayer } from '../source/src/systems/trial.js';
import { GOLD_PAIR, cardRect, dealBoard, flipCard } from '../source/src/systems/trials/pairs.js';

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

test('pairs: one pair of each board is golden; found, it stays as two krill; clearing the board sends them from there', () => {
  assert.equal(dealBoard(1, 0, 0).filter((c) => c === GOLD_PAIR).length, 2);
  const trial = createTrial('pairs', [{ id: 0, bot: null }], 4);
  trial.time = 1;
  const me = /** @type {any} */ (trialPlayer(trial, 0));
  drawPairs(noCanvas, trial, me);
  const board = me.state.board;
  const center = (/** @type {number} */ i) => ({ x: cardRect(i).x + cardRect(i).w / 2, y: cardRect(i).y + cardRect(i).h / 2 });
  const goldSpots = board.flatMap((/** @type {number} */ c, /** @type {number} */ i) => (c === GOLD_PAIR ? [center(i)] : []));
  // Clear the board pair by pair, the golden one first.
  for (const color of [GOLD_PAIR, 0, 1, 2]) {
    const [a, b] = board.flatMap((/** @type {number} */ c, /** @type {number} */ i) => (c === color ? [i] : []));
    flipCard(trial, me, a, trial.time);
    flipCard(trial, me, b, trial.time);
  }
  assert.equal(me.state.boards, 1, 'board cleared and a new one dealt');
  drawPairs(noCanvas, trial, me);
  assert.deepEqual(pairsPrizeFrom(trial, me), goldSpots, 'the krill fly from the golden pair of the cleared board');
});
