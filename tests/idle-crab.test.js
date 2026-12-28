// The crabs of the room list: what each one is doing at a given time.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ATTACKS, ROOM_CRABS } from '../source/src/config.js';
import { idleCrabAt } from '../source/src/scenes/idle-crab.js';

const DT = 1 / 60;
const SEEDS = [1, 2, 3, 4, 5, 6];
/** Everything a crab does in two minutes. @param {number} seed */
const film = (seed) => Array.from({ length: 120 * 60 }, (_, i) => idleCrabAt(seed, i * DT));

test('room crabs: they stab now and then, whole stabs, one per stretch', () => {
  for (const seed of SEEDS) {
    const frames = film(seed);
    const starts = frames.flatMap((f, i) => (f.stab !== null && (i === 0 || frames[i - 1].stab === null) ? [i * DT] : []));
    assert.ok(starts.length >= 120 / ROOM_CRABS.stab.every.max - 1 && starts.length <= 120 / ROOM_CRABS.stab.every.min + 1, `${starts.length} stabs`);
    const stabbing = frames.filter((f) => f.stab !== null).length * DT;
    assert.ok(Math.abs(stabbing / starts.length - ATTACKS.stab.duration) < DT * 2, 'none is cut short');
    const waits = starts.slice(1).map((t, i) => t - starts[i]);
    assert.ok(Math.max(...waits) - Math.min(...waits) > 0.5, 'not like a clock');
  }
});

test('room crabs: they turn smoothly, a bit to each side', () => {
  for (const seed of SEEDS) {
    const aims = film(seed).map((f) => f.aim);
    assert.ok(aims.every((a) => Math.abs(a) <= ROOM_CRABS.turn.by));
    assert.ok(Math.min(...aims) < 0 && Math.max(...aims) > 0);
    const fastest = (1.5 * 2 * ROOM_CRABS.turn.by * DT) / ROOM_CRABS.turn.time; // of a smooth step across the whole way
    assert.ok(aims.slice(1).every((a, i) => Math.abs(a - aims[i]) <= fastest + 1e-9), 'no jumps');
  }
});

test('room crabs: each one goes on its own', () => {
  const all = SEEDS.map((seed) => idleCrabAt(seed, 10));
  for (const key of /** @type {const} */ (['aim', 'walk'])) assert.equal(new Set(all.map((f) => f[key])).size, SEEDS.length, key);
  assert.deepEqual(idleCrabAt(1, 10), idleCrabAt(1, 10), 'the same crab at the same time');
});
