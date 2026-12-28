// What the crabs of the room list are doing at a given time: they walk on the spot, and now and then
// they turn a bit and stab. Pure (no canvas); ui/crab-avatars.js draws it. Everything comes from a
// seed, so each crab goes at its own pace, whatever the moment it is looked at.

import { ATTACKS, ROOM_CRABS } from '../config.js';
import { lerp } from '../core/math.js';
import { createRng, mixSeed } from '../core/rng.js';

/** What a random number is for: each thing draws its own. */
const DRAW = { pace: 1, stab: 2, turn: 3 };

/** @param {{min: number, max: number}} span @param {import('../core/rng.js').Rng} rng */
const within = ({ min, max }, rng) => rng.range(min, max);

/**
 * @param {number} seed One per crab.
 * @param {number} time Seconds.
 * @returns {{aim: number, stab: number | null, walk: number}} aim: radians, 0 to the right; stab:
 *   seconds into a stab, null between them; walk: the clock of the walk animation.
 */
export function idleCrabAt(seed, time) {
  const { stab, turn, walk } = ROOM_CRABS;
  const own = createRng(mixSeed(seed, DRAW.pace));
  const pace = within(walk, own);
  const stabEvery = within(stab.every, own);
  const turnEvery = within(turn.every, own);
  // Each clock starts somewhere else.
  const [walkFrom, stabFrom, turnFrom] = [own.range(0, 10), own.range(0, stabEvery), own.range(0, turnEvery)];

  // One stab in each stretch of time, at any moment of it.
  const stabClock = time + stabFrom;
  const stretch = Math.floor(stabClock / stabEvery);
  const into = stabClock - stretch * stabEvery - createRng(mixSeed(seed, DRAW.stab, stretch)).range(0, stabEvery - ATTACKS.stab.duration);

  // One turn at the start of each stretch, from the last angle to a new one.
  const turnClock = time + turnFrom;
  const n = Math.floor(turnClock / turnEvery);
  const angle = (/** @type {number} */ i) => createRng(mixSeed(seed, DRAW.turn, i)).range(-turn.by, turn.by);
  const k = Math.min(1, (turnClock - n * turnEvery) / turn.time);
  const aim = lerp(angle(n - 1), angle(n), k * k * (3 - 2 * k));

  return { aim, stab: into >= 0 && into < ATTACKS.stab.duration ? into : null, walk: time * pace + walkFrom };
}
