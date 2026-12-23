// Aim trial (Phase B), the rules of one player: a knife swings across a target, edge to edge,
// fast at first and slower over time; a click throws it. Inside the golden krill at the center it
// is a hit; a miss leaves the knife stuck in the target for a while. Pure logic.
// Times are trial seconds: 0 is when play starts (after the intro), so the swing is the same on
// every machine and the host can judge a guest's throw from the moment it was made.

import { TRIALS } from '../../config.js';

const AIM = TRIALS.aim;
const TAU = Math.PI * 2;

/**
 * @typedef {object} AimPlayer
 * @property {number} hits
 * @property {number} knifeFrom When the current knife started swinging, from the right edge.
 * @property {{x: number, hit: boolean, at: number, until: number} | null} stuck The last thrown
 *   knife: where it landed (-1 to 1 across the target), and until when it blocks the next one.
 * @property {number | null} botNext Bots only: when they throw next.
 */

/** @returns {AimPlayer} */
export const createAimPlayer = () => ({ hits: 0, knifeFrom: 0, stuck: null, botNext: null });

/**
 * Swing angle travelled from the start of play to time t (one swing, edge to edge and back, is
 * 2π). Its speed falls from swingStart towards swingEnd swings per second.
 * @param {number} t
 */
export function swingPhase(t) {
  const s = Math.max(0, t);
  const fall = AIM.swingFall;
  return TAU * (AIM.swingEnd * s + (AIM.swingStart - AIM.swingEnd) * fall * (1 - Math.exp(-s / fall)));
}

/**
 * Where the swinging knife is at time t, from -1 (left edge) to 1 (right edge) of the target,
 * or null while the last thrown knife is still stuck.
 * @param {AimPlayer} p
 * @param {number} t
 */
export function knifeAt(p, t) {
  if (p.stuck && t < p.stuck.until) return null;
  return Math.cos(swingPhase(t) - swingPhase(p.knifeFrom));
}

/**
 * Throw the knife at time t. Bots pass the outcome (`forced`); people get what the knife hits.
 * @param {AimPlayer} p
 * @param {number} t
 * @param {boolean} [forced]
 * @returns {'hit' | 'miss' | null} null when no throw is possible (intro, knife stuck, finished).
 */
export function throwKnife(p, t, forced) {
  if (t < 0 || p.hits >= AIM.goal) return null;
  const x = knifeAt(p, t);
  if (x === null) return null;
  const hit = forced ?? Math.abs(x) <= AIM.hitZone;
  const until = t + (hit ? AIM.hitPause : AIM.missLock);
  p.stuck = { x, hit, at: t, until };
  p.knifeFrom = until;
  if (hit) p.hits++;
  return hit ? 'hit' : 'miss';
}

/**
 * A bot's turn at time t: once its knife swings, it waits a random moment and throws, hitting
 * with the chance of its difficulty (the outcome is forced, see throwKnife).
 * @param {AimPlayer} p
 * @param {number} t
 * @param {import('../bot.js').BotLevel} level
 * @param {import('../../core/rng.js').Rng} rng
 * @returns {{t: number, force: boolean}[]}
 */
export function aimBot(p, t, level, rng) {
  if (t < 0) return [];
  if (p.botNext === null || p.botNext < p.knifeFrom) p.botNext = Math.max(t, p.knifeFrom) + rng.range(AIM.botWaitMin, AIM.botWaitMax);
  if (t < p.botNext || knifeAt(p, t) === null) return [];
  p.botNext = null;
  return [{ t, force: rng.chance(AIM.botHit[level] ?? AIM.botHit.normal) }];
}

/** @type {import('../trial.js').TrialRules} */
export const aimRules = {
  goal: AIM.goal,
  predict: true,
  cursors: false,
  createPlayer: () => createAimPlayer(),
  control: (trial, p, input) => (input.pressed ? [{ t: trial.time }] : []),
  act: (trial, p, a) => throwKnife(p.state, a.t, a.force),
  bot: (trial, p, level, rng) => aimBot(p.state, trial.time, level, rng),
  clean: () => ({}), // a throw has nothing but its time (a guest never forces the outcome)
  score: (state) => state.hits,
  peek: (trial, p) => ({ knife: p.doneAt === null ? knifeAt(p.state, trial.time) : null })
};
