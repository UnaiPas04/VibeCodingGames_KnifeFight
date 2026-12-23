// Current trial (Phase B): cross a strip of sand with the movement keys to grab the golden krill
// on the other side, while a stream pushes you sideways; touching a sea urchin sends you back to
// the start of that crossing. Each crossing goes the other way. Pure logic.
// Each player moves their own crab on their own machine and reports the crossings; the host
// checks that a crossing did not come impossibly fast. Urchins come from the trial seed (the
// same for everyone). Everyone sees the other crabs (the trial's cursors: each crab's position);
// bots show where their timed attempt would be.

import { TRIALS } from '../../config.js';
import { clamp } from '../../core/math.js';
import { createRng, mixSeed } from '../../core/rng.js';

const CUR = TRIALS.current;
const STRIP = CUR.strip;
const TOP = STRIP.y - STRIP.h / 2;
const BOTTOM = STRIP.y + STRIP.h / 2;
const LEFT = STRIP.x - STRIP.w / 2;
const RIGHT = STRIP.x + STRIP.w / 2;
/** Urchins stay away from both ends of the strip (the start and the krill). */
const URCHIN_MARGIN = 40;
/** Fastest possible crossing, with some room: a reported crossing sooner than this is ignored. */
const MIN_CROSS = ((STRIP.h - 2 * CUR.crabRadius) / CUR.speed) * 0.8;

/**
 * @typedef {object} CurrentPlayer
 * @property {number} x
 * @property {number} y
 * @property {number} crossings
 * @property {number} lastCross Time of the last crossing.
 * @property {number | null} urchinAt Time of the last urchin touch (drawn).
 * @property {number | null} botNext Bots: when their current attempt ends.
 * @property {number} botFrom Bots: when their current attempt started.
 * @property {boolean} botFails Bots: the current attempt ends on an urchin.
 */

/** How far along its crossing a bot's failing attempt gets before the urchin. */
const BOT_FAIL_AT = 0.6;

/** The krill is at the top on even crossings, at the bottom on odd ones. @param {number} crossings */
export const goalAtTop = (crossings) => crossings % 2 === 0;

/** Where each crossing starts (the side away from the krill). @param {number} crossings */
export const startY = (crossings) => (goalAtTop(crossings) ? BOTTOM - CUR.crabRadius : TOP + CUR.crabRadius);

/** Where the krill of this crossing is. @param {number} crossings */
export const krillY = (crossings) => (goalAtTop(crossings) ? TOP + CUR.crabRadius : BOTTOM - CUR.crabRadius);

/**
 * Sideways push of the stream at height y and time t (units per second).
 * @param {number} y
 * @param {number} t
 */
export const streamAt = (y, t) => CUR.stream * Math.sin(Math.PI * 2 * CUR.streamHz * Math.max(0, t) - ((y - TOP) / STRIP.h) * Math.PI);

/**
 * The sea urchins of the n-th crossing.
 * @param {number} seed
 * @param {number} n
 */
export function urchins(seed, n) {
  const rng = createRng(mixSeed(seed, n));
  /** @type {{x: number, y: number}[]} */
  const list = [];
  for (let tries = 0; list.length < CUR.urchins && tries < 200; tries++) {
    const u = { x: rng.range(LEFT + CUR.urchinRadius, RIGHT - CUR.urchinRadius), y: rng.range(TOP + URCHIN_MARGIN, BOTTOM - URCHIN_MARGIN) };
    if (list.every((o) => Math.hypot(o.x - u.x, o.y - u.y) > CUR.urchinRadius * 2 + CUR.crabRadius * 2.5)) list.push(u);
  }
  return list;
}

/**
 * Move the local player's crab one step and report what happened.
 * @param {import('../trial.js').Trial} trial
 * @param {CurrentPlayer} s
 * @param {number} moveX
 * @param {number} moveY
 * @param {number} dt
 * @returns {'cross' | 'urchin' | null}
 */
export function moveCrab(trial, s, moveX, moveY, dt) {
  if (trial.time < 0) return null;
  const len = Math.hypot(moveX, moveY);
  const k = len > 1 ? 1 / len : 1;
  s.x = clamp(s.x + (moveX * k * CUR.speed + streamAt(s.y, trial.time)) * dt, LEFT + CUR.crabRadius, RIGHT - CUR.crabRadius);
  s.y = clamp(s.y + moveY * k * CUR.speed * dt, TOP + CUR.crabRadius, BOTTOM - CUR.crabRadius);
  if (urchins(trial.seed, s.crossings).some((u) => Math.hypot(u.x - s.x, u.y - s.y) < CUR.urchinRadius + CUR.crabRadius)) {
    s.x = STRIP.x;
    s.y = startY(s.crossings);
    return 'urchin';
  }
  const top = goalAtTop(s.crossings);
  return (top ? s.y <= krillY(s.crossings) : s.y >= krillY(s.crossings)) ? 'cross' : null;
}

/**
 * Where a bot is shown: along its crossing as its attempt goes by (a failing one stops short),
 * swaying with the stream.
 * @param {CurrentPlayer} s
 * @param {number} t
 */
export function botSpot(s, t) {
  const length = Math.max(1e-6, (s.botNext ?? t) - s.botFrom);
  const k = clamp((t - s.botFrom) / length, 0, 1) * (s.botFails ? BOT_FAIL_AT : 1);
  const y = startY(s.crossings) + (krillY(s.crossings) - startY(s.crossings)) * k;
  const sway = (streamAt(y, t) / CUR.stream) * STRIP.w * 0.25;
  return { x: STRIP.x + sway, y };
}

/** @type {import('../trial.js').TrialRules} */
export const currentRules = {
  goal: CUR.goal,
  predict: true,
  cursors: true,
  createPlayer: () => /** @type {CurrentPlayer} */ ({ x: STRIP.x, y: startY(0), crossings: 0, lastCross: 0, urchinAt: null, botNext: null, botFrom: 0, botFails: false }),
  control(trial, p, input) {
    const what = moveCrab(trial, p.state, input.moveX, input.moveY, input.dt);
    p.cursor = { x: p.state.x, y: p.state.y }; // the others see the crab here
    return what ? [{ t: trial.time, k: what }] : [];
  },
  act(trial, p, a) {
    /** @type {CurrentPlayer} */
    const s = p.state;
    if (a.k === 'urchin') {
      s.urchinAt = a.t;
      return 'miss';
    }
    if (a.k !== 'cross' || a.t - s.lastCross < MIN_CROSS) return null;
    s.crossings++;
    s.lastCross = a.t;
    return 'hit';
  },
  bot(trial, p, level, rng) {
    /** @type {CurrentPlayer} */
    const s = p.state;
    const t = trial.time;
    if (s.botNext === null) {
      s.botFrom = t;
      s.botNext = t + rng.range(CUR.botTimeMin, CUR.botTimeMax);
      s.botFails = rng.chance(CUR.botFail[level] ?? CUR.botFail.normal);
    }
    p.cursor = botSpot(s, t);
    if (t < s.botNext) return [];
    if (s.botFails) {
      // Back to the start: half a crossing lost; the next attempt may fail again.
      s.botFrom = t;
      s.botNext = t + rng.range(CUR.botTimeMin, CUR.botTimeMax) / 2;
      s.botFails = rng.chance(CUR.botFail[level] ?? CUR.botFail.normal);
      return [{ t, k: 'urchin' }];
    }
    s.botNext = null;
    return [{ t, k: 'cross' }];
  },
  clean: (raw) => (raw?.k === 'cross' || raw?.k === 'urchin' ? { k: raw.k } : null),
  score: (state) => state.crossings,
  peek: (trial, p) => ({ x: Math.round(p.state.x), y: Math.round(p.state.y), krillY: krillY(p.state.crossings) })
};
