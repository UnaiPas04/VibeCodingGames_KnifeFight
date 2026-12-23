// Reflex trial (Phase B): after a random wait a golden krill shows up; click as soon as it does.
// A click before it shows locks you out for a while and the wait starts again. Waits and spots
// come from the trial seed (the same for everyone), so only reaction times and early clicks
// make the difference. Pure logic.

import { TRIALS } from '../../config.js';
import { createRng, mixSeed } from '../../core/rng.js';

const REFLEX = TRIALS.reflex;

/**
 * @typedef {object} ReflexPlayer
 * @property {number} caught
 * @property {number} waitFrom The current wait started (or starts) at this time.
 * @property {number} tries Waits restarted this round by early clicks.
 * @property {number | null} react Reaction time of the last catch, in seconds (drawn).
 * @property {number | null} earlyAt Time of the last early click (drawn).
 * @property {number | null} botAt Bots: when they click next.
 */

/**
 * How long the current wait lasts and where the krill shows up.
 * @param {number} seed
 * @param {ReflexPlayer} s
 */
export function nextKrill(seed, s) {
  const rng = createRng(mixSeed(seed, s.caught, s.tries));
  const delay = rng.range(REFLEX.delayMin, REFLEX.delayMax);
  const a = rng.range(0, Math.PI * 2);
  const r = Math.sqrt(rng.next()) * REFLEX.spot.radius;
  return { at: s.waitFrom + delay, x: REFLEX.spot.x + Math.cos(a) * r, y: REFLEX.spot.y + Math.sin(a) * r };
}

/** The krill is out at time t. @param {number} seed @param {ReflexPlayer} s @param {number} t */
export const isOut = (seed, s, t) => t >= s.waitFrom && t >= nextKrill(seed, s).at;

/**
 * A click at time t (anywhere).
 * @param {import('../trial.js').Trial} trial
 * @param {import('../trial.js').TrialPlayer} p
 * @param {number} t
 * @returns {import('../trial.js').TrialResult}
 */
export function snap(trial, p, t) {
  /** @type {ReflexPlayer} */
  const s = p.state;
  if (t < 0 || t < s.waitFrom) return null; // locked out, or right after a catch
  const krill = nextKrill(trial.seed, s);
  if (t < krill.at) {
    s.tries++;
    s.waitFrom = t + REFLEX.early;
    s.earlyAt = t;
    return 'miss';
  }
  s.react = t - krill.at;
  s.caught++;
  s.tries = 0;
  s.waitFrom = t + REFLEX.next;
  return 'hit';
}

/** @type {import('../trial.js').TrialRules} */
export const reflexRules = {
  goal: REFLEX.goal,
  predict: true,
  cursors: false,
  createPlayer: () => /** @type {ReflexPlayer} */ ({ caught: 0, waitFrom: 0, tries: 0, react: null, earlyAt: null, botAt: null }),
  control: (trial, p, input) => (input.pressed ? [{ t: trial.time }] : []),
  act: (trial, p, a) => snap(trial, p, a.t),
  bot(trial, p, level, rng) {
    /** @type {ReflexPlayer} */
    const s = p.state;
    const t = trial.time;
    if (t < s.waitFrom) return [];
    if (s.botAt === null) {
      const skill = REFLEX.bots[level] ?? REFLEX.bots.normal;
      const krill = nextKrill(trial.seed, s);
      // Too soon: some moment of the wait; else a reaction time after the krill shows up.
      s.botAt = rng.chance(skill.early) ? rng.range(Math.max(t, s.waitFrom), krill.at) : krill.at + rng.range(skill.reactMin, skill.reactMax);
    }
    if (t < s.botAt) return [];
    const at = s.botAt;
    s.botAt = null;
    return [{ t: at }];
  },
  clean: () => ({}), // a click has nothing but its time
  score: (state) => state.caught,
  peek: (trial, p) => ({ out: isOut(trial.seed, p.state, trial.time) })
};
