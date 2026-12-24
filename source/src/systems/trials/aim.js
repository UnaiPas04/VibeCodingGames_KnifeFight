// Aim trial (Phase B), the rules of one player: a knife swings across a target, edge to edge along
// a line through the center at a random angle (a new one for every knife), fast at first and
// slower over time; a click throws it. Inside the golden krill at the center it is a hit; a miss
// leaves the knife stuck in the target for a while. Everyone sees where the others' knives land
// (the trial's cursors), not their aim. Pure logic.
// Times are trial seconds: 0 is when play starts (after the intro), so the swing is the same on
// every machine and the host can judge a guest's throw from the moment it was made.

import { TRIALS } from '../../config.js';
import { createRng, mixSeed } from '../../core/rng.js';

const AIM = TRIALS.aim;
const TAU = Math.PI * 2;

/**
 * @typedef {object} AimPlayer
 * @property {number} hits
 * @property {number} knifeFrom When the current knife started swinging, from the right edge.
 * @property {{x: number, angle: number, hit: boolean, at: number, until: number} | null} stuck The
 *   last thrown knife: where it landed (-1 to 1 along its line, at that angle), and until when it
 *   blocks the next one.
 * @property {number} throws Knives thrown so far (each new knife swings along its own line).
 * @property {number} lineSeed Picks the angle of each knife's line: the same on every machine.
 * @property {number | null} botNext Bots only: when they throw next.
 * @property {boolean} botHit Bots only: whether their next throw is meant to hit.
 */

/**
 * @param {number} [seed] The trial seed.
 * @param {number} [id] The player's crab id.
 * @returns {AimPlayer}
 */
export const createAimPlayer = (seed = 0, id = 0) => ({ hits: 0, knifeFrom: 0, stuck: null, throws: 0, lineSeed: mixSeed(seed, 1000 + id), botNext: null, botHit: false });

/**
 * The angle of the line the current knife swings along (radians, 0 is left to right).
 * @param {AimPlayer} p
 */
export const swingAngle = (p) => createRng(mixSeed(p.lineSeed, p.throws)).range(0, Math.PI);

/**
 * A spot on the target: `across` (-1 to 1) along the line at `angle` through its center.
 * @param {number} across
 * @param {number} angle
 */
export const targetPoint = (across, angle) => ({
  x: AIM.target.x + Math.cos(angle) * across * AIM.target.radius,
  y: AIM.target.y + Math.sin(angle) * across * AIM.target.radius
});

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
 * Throw the knife at time t: it hits when it is over the krill, for people and bots alike.
 * @param {AimPlayer} p
 * @param {number} t
 * @returns {'hit' | 'miss' | null} null when no throw is possible (intro, knife stuck, finished).
 */
export function throwKnife(p, t) {
  if (t < 0 || p.hits >= AIM.goal) return null;
  const x = knifeAt(p, t);
  if (x === null) return null;
  const hit = Math.abs(x) <= AIM.hitZone;
  const until = t + (hit ? AIM.hitPause : AIM.missLock);
  p.stuck = { x, angle: swingAngle(p), hit, at: t, until };
  p.throws++;
  p.knifeFrom = until;
  if (hit) p.hits++;
  return hit ? 'hit' : 'miss';
}

/**
 * A bot's turn at time t: once its knife swings, it waits a random moment and decides whether this
 * throw hits (the chance of its difficulty); then it throws when the knife is there: well over the
 * krill for a hit, clearly off it for a miss. The throw is judged like a person's, so where its
 * knife lands always matches the outcome.
 * @param {AimPlayer} p
 * @param {number} t
 * @param {import('../bot.js').BotLevel} level
 * @param {import('../../core/rng.js').Rng} rng
 * @returns {{t: number}[]}
 */
export function aimBot(p, t, level, rng) {
  if (t < 0) return [];
  if (p.botNext === null || p.botNext < p.knifeFrom) {
    p.botNext = Math.max(t, p.knifeFrom) + rng.range(AIM.botWaitMin, AIM.botWaitMax);
    p.botHit = rng.chance(AIM.botHit[level] ?? AIM.botHit.normal);
  }
  const x = knifeAt(p, t);
  if (t < p.botNext || x === null) return [];
  const ready = p.botHit ? Math.abs(x) <= AIM.hitZone * AIM.botHitAim : Math.abs(x) >= AIM.hitZone * AIM.botMissAim;
  if (!ready) return [];
  p.botNext = null;
  return [{ t }];
}

/** @type {import('../trial.js').TrialRules} */
export const aimRules = {
  goal: AIM.goal,
  predict: true,
  cursors: true, // where each player's last knife landed (shown to the others)
  createPlayer: (trial, id) => createAimPlayer(trial.seed, id),
  control: (trial, p, input) => (input.pressed ? [{ t: trial.time }] : []),
  act(trial, p, a) {
    const result = throwKnife(p.state, a.t);
    if (result && p.state.stuck) p.cursor = targetPoint(p.state.stuck.x, p.state.stuck.angle);
    return result;
  },
  bot: (trial, p, level, rng) => aimBot(p.state, trial.time, level, rng),
  clean: () => ({}), // a throw has nothing but its time (a guest never forces the outcome)
  score: (state) => state.hits,
  peek: (trial, p) => ({ knife: p.doneAt === null ? knifeAt(p.state, trial.time) : null })
};
