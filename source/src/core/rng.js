// Seeded random numbers (mulberry32). Same seed -> same sequence: reproducible levels and bugs.

/** @param {number} seed */
export function createRng(seed = Date.now()) {
  let state = seed >>> 0;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  const int = (/** @type {number} */ min, /** @type {number} */ max) => min + Math.floor(next() * (max - min + 1));

  /** A shuffled copy (Fisher-Yates). @template T @param {T[]} list @returns {T[]} */
  function shuffle(list) {
    const mixed = [...list];
    for (let i = mixed.length - 1; i > 0; i--) {
      const j = int(0, i);
      [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
    }
    return mixed;
  }

  return {
    seed,
    /** Float in [0, 1). */
    next,
    /** Float in [min, max). */
    range: (/** @type {number} */ min, /** @type {number} */ max) => min + next() * (max - min),
    /** Integer in [min, max] (inclusive). */
    int,
    shuffle,
    /** @template T @param {T[]} list @returns {T} */
    pick: (list) => list[Math.floor(next() * list.length)],
    chance: (/** @type {number} */ p) => next() < p
  };
}

/** @typedef {ReturnType<typeof createRng>} Rng */

/**
 * Mix integers into one seed (FNV-1a style): the same parts give the same seed on every machine,
 * e.g. createRng(mixSeed(trialSeed, playerId, board)) deals the same board everywhere.
 * @param {...number} parts
 */
export function mixSeed(...parts) {
  let h = 2166136261;
  for (const part of parts) {
    h = Math.imul(h ^ (part >>> 0), 16777619);
    h ^= h >>> 13;
  }
  return h >>> 0;
}
