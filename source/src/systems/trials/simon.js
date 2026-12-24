// Simon trial (Phase B): a sequence of colored shells lights up; repeat it with clicks. A right
// sequence gives a golden krill and the next one is one shell longer; a wrong click shows the
// same sequence again. Sequences come from the trial seed: the same for everyone. Pure logic.

import { TRIALS } from '../../config.js';
import { createRng, mixSeed } from '../../core/rng.js';

const SIMON = TRIALS.simon;
/** Shells around the center: up, right, down, left. */
export const SHELLS = 4;

/**
 * @typedef {object} SimonPlayer
 * @property {number} level Sequences done (the score).
 * @property {number} showFrom The current sequence starts showing at this time.
 * @property {number} step Next shell to click in the sequence.
 * @property {{shell: number, t: number} | null} last The last click (drawn as a flash).
 * @property {number | null} botNext Bots: when they click next.
 */

/**
 * The sequence of a level: firstLength + level shells.
 * @param {number} seed
 * @param {number} level
 */
export function sequence(seed, level) {
  const rng = createRng(mixSeed(seed, level));
  return Array.from({ length: SIMON.firstLength + level }, () => rng.int(0, SHELLS - 1));
}

/** Seconds a sequence of n shells takes to show. @param {number} n */
export const showTime = (n) => n * (SIMON.lit + SIMON.gap);

/** Center of shell i. @param {number} i */
export function shellCenter(i) {
  const a = -Math.PI / 2 + (i * Math.PI) / 2;
  return { x: SIMON.shell.x + Math.cos(a) * SIMON.shell.spread, y: SIMON.shell.y + Math.sin(a) * SIMON.shell.spread };
}

/** The shell under a point (the nearest one, where two touch), or -1. @param {number} px @param {number} py */
export function shellAt(px, py) {
  let best = -1;
  let bestDistance = SIMON.shell.radius;
  for (let i = 0; i < SHELLS; i++) {
    const c = shellCenter(i);
    const d = Math.hypot(px - c.x, py - c.y);
    if (d <= bestDistance) {
      best = i;
      bestDistance = d;
    }
  }
  return best;
}

/**
 * The shell lit by the sequence at time t, or -1 (dark, or the sequence already shown).
 * @param {number} seed
 * @param {SimonPlayer} s
 * @param {number} t
 */
export function litShell(seed, s, t) {
  const since = t - s.showFrom;
  const seq = sequence(seed, s.level);
  if (since < 0 || since >= showTime(seq.length)) return -1;
  const n = Math.floor(since / (SIMON.lit + SIMON.gap));
  return since - n * (SIMON.lit + SIMON.gap) < SIMON.lit ? seq[n] : -1;
}

/** The player may click: the sequence was shown. @param {number} seed @param {SimonPlayer} s @param {number} t */
export const canRepeat = (seed, s, t) => t >= s.showFrom + showTime(sequence(seed, s.level).length);

/**
 * Click shell i at time t.
 * @param {import('../trial.js').Trial} trial
 * @param {import('../trial.js').TrialPlayer} p
 * @param {number} shell
 * @param {number} t
 * @returns {import('../trial.js').TrialResult}
 */
export function clickShell(trial, p, shell, t) {
  /** @type {SimonPlayer} */
  const s = p.state;
  if (!Number.isInteger(shell) || shell < 0 || shell >= SHELLS || !canRepeat(trial.seed, s, t)) return null;
  s.last = { shell, t };
  const seq = sequence(trial.seed, s.level);
  if (seq[s.step] !== shell) {
    s.step = 0;
    s.showFrom = t + SIMON.pause;
    return 'miss';
  }
  s.step++;
  if (s.step < seq.length) return 'good';
  s.level++;
  s.step = 0;
  s.showFrom = t + SIMON.pause;
  return 'hit';
}

/** @type {import('../trial.js').TrialRules} */
export const simonRules = {
  goal: SIMON.goal,
  predict: true,
  cursors: false,
  createPlayer: () => /** @type {SimonPlayer} */ ({ level: 0, showFrom: 0, step: 0, last: null, botNext: null }),
  control(trial, p, input) {
    const shell = input.pressed ? shellAt(input.x, input.y) : -1;
    return shell >= 0 ? [{ t: trial.time, shell }] : [];
  },
  act: (trial, p, a) => clickShell(trial, p, a.shell, a.t),
  bot(trial, p, level, rng) {
    /** @type {SimonPlayer} */
    const s = p.state;
    const t = trial.time;
    if (!canRepeat(trial.seed, s, t)) {
      s.botNext = null;
      return [];
    }
    s.botNext ??= t + rng.range(SIMON.botWaitMin, SIMON.botWaitMax);
    if (t < s.botNext) return [];
    s.botNext = t + rng.range(SIMON.botWaitMin, SIMON.botWaitMax);
    const right = sequence(trial.seed, s.level)[s.step];
    const shell = rng.chance(SIMON.botSlip[level] ?? SIMON.botSlip.normal) ? (right + rng.int(1, SHELLS - 1)) % SHELLS : right;
    return [{ t, shell }];
  },
  clean: (raw) => (Number.isInteger(raw?.shell) && raw.shell >= 0 && raw.shell < SHELLS ? { shell: raw.shell } : null),
  score: (state) => state.level,
  peek: (trial, p) => ({ ready: canRepeat(trial.seed, p.state, trial.time), next: sequence(trial.seed, p.state.level)[p.state.step] })
};
