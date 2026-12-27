// The rules the urchin lab changes, on top of the game's own (npm run urchins). Pure functions with
// no imports: the page loads the game from /src and the tests from source/src, so both pass in
// whatever they need from it.

/** Every tunable value of the lab. */
export const LAB = {
  bots: 1,
  restartDelay: 2.5, // seconds the result shows before the next combat
  spawnEvery: 0.1, // seconds between two new urchins while there are fewer than asked for
  tideSpeed: 2, // times faster than the tide of the game
  urchins: { max: 60, min: 0, start: 15 } // the slider: urchins in the arena at once
};

/**
 * The same tide, some times faster.
 * @param {import('../../source/src/core/curve.js').Curve} tide
 * @param {number} times
 * @returns {import('../../source/src/core/curve.js').Curve}
 */
export function fasterTide({ length, points }, times) {
  const handle = (/** @type {import('../../source/src/core/curve.js').Handle} */ h) => ({ t: h.t / times, value: h.value });
  return { length: length / times, points: points.map((p) => ({ ...p, t: p.t / times, in: handle(p.in), out: handle(p.out) })) };
}

/**
 * Bring the urchins to the number asked for: extra ones go at once (the newest first), missing
 * ones come one by one. The game's own arrivals (by cards) must be off: due = Infinity.
 * @param {{wait: number}} timer Seconds until another one may come.
 * @param {import('../../source/src/systems/urchins.js').Urchins} state
 * @param {number} target
 * @param {number} dt
 * @param {(id: number) => import('../../source/src/systems/urchins.js').Urchin} create
 */
export function keepCount(timer, state, target, dt, create) {
  timer.wait = Math.max(0, timer.wait - dt);
  if (state.items.length > target) state.items.length = target;
  if (state.items.length === target || timer.wait > 0) return;
  state.items.push(create(state.nextId++));
  timer.wait = LAB.spawnEvery;
}
