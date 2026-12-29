// Pairs trial (Phase B): one board of 8 face-down cards, 4 krill colors twice each. Flip two: equal
// ones go away and give a golden krill, different ones flip back (after a moment, or at once on the
// next flip). Every player has their own board, dealt from the trial seed, so the host can replay a
// guest's flips. Pure logic.

import { TRIALS } from '../../config.js';
import { createRng, mixSeed } from '../../core/rng.js';

const PAIRS = TRIALS.pairs;
/** Cards on a board, and its columns. */
export const CARDS = 8;
const COLUMNS = 4;
if (PAIRS.colors.length * 2 !== CARDS) throw new Error(`TRIALS.pairs.colors: ${CARDS / 2} colors needed`);

/**
 * @typedef {object} PairsPlayer
 * @property {number[]} board Krill color of each card: index in TRIALS.pairs.colors.
 * @property {boolean[]} gone Cards already paired.
 * @property {number[]} open Face-up cards (0, 1 or 2).
 * @property {number} wrongUntil A wrong pair shows until this time.
 * @property {{cards: number[], until: number} | null} found The last pair found: already gone, but
 *   shown face up until this time, so the player sees the match before it goes.
 * @property {number | null} botNext Bots: when they play next.
 */

/**
 * The board of a player: every color twice, shuffled from the seed.
 * @param {number} seed
 * @param {number} id
 */
export function dealBoard(seed, id) {
  const rng = createRng(mixSeed(seed, id));
  return rng.shuffle(PAIRS.colors.flatMap((_, c) => [c, c]));
}

/**
 * Top-left corner of card i on the screen.
 * @param {number} i
 */
export function cardRect(i) {
  const { gap, h, w, x, y } = PAIRS.card;
  const col = i % COLUMNS;
  const row = Math.floor(i / COLUMNS);
  return { x: x - (COLUMNS * w + (COLUMNS - 1) * gap) / 2 + col * (w + gap), y: y - (2 * h + gap) / 2 + row * (h + gap), w, h };
}

/** The card under a point, or -1. @param {number} px @param {number} py */
export function cardAt(px, py) {
  for (let i = 0; i < CARDS; i++) {
    const r = cardRect(i);
    if (px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h) return i;
  }
  return -1;
}

/** Face up now: open and not a wrong pair whose time is over. @param {PairsPlayer} s @param {number} i @param {number} t */
export const isFaceUp = (s, i, t) => s.open.includes(i) && (s.open.length < 2 || t < s.wrongUntil);

/**
 * Flip card i at time t.
 * @param {import('../trial.js').Trial} trial
 * @param {import('../trial.js').TrialPlayer} p
 * @param {number} i
 * @param {number} t
 * @returns {import('../trial.js').TrialResult} hit: a pair; miss: a wrong pair; null: one card.
 */
export function flipCard(trial, p, i, t) {
  /** @type {PairsPlayer} */
  const s = p.state;
  if (t < 0 || !Number.isInteger(i) || i < 0 || i >= CARDS || s.gone[i]) return null;
  if (s.open.length === 2) s.open = []; // a wrong pair flips back at once (a card of it may be flipped again)
  if (s.open.includes(i)) return null;
  s.open.push(i);
  if (s.open.length < 2) return null;
  const [a, b] = s.open;
  if (s.board[a] !== s.board[b]) {
    s.wrongUntil = t + PAIRS.show;
    return 'miss';
  }
  s.gone[a] = s.gone[b] = true;
  s.open = [];
  s.found = { cards: [a, b], until: t + PAIRS.foundShow };
  return 'hit';
}

/** @type {import('../trial.js').TrialRules} */
export const pairsRules = {
  goal: PAIRS.goal,
  predict: true,
  cursors: false,
  createPlayer: (trial, id) => {
    const board = dealBoard(trial.seed, id);
    return /** @type {PairsPlayer} */ ({ board, gone: board.map(() => false), open: [], wrongUntil: 0, found: null, botNext: null });
  },
  control(trial, p, input) {
    const i = input.pressed ? cardAt(input.x, input.y) : -1;
    return i >= 0 ? [{ t: trial.time, i }] : [];
  },
  act: (trial, p, a) => flipCard(trial, p, a.i, a.t),
  bot(trial, p, level, rng) {
    /** @type {PairsPlayer} */
    const s = p.state;
    const t = trial.time;
    s.botNext ??= t + rng.range(PAIRS.botWaitMin, PAIRS.botWaitMax);
    if (t < s.botNext) return [];
    s.botNext = t + rng.range(PAIRS.botWaitMin, PAIRS.botWaitMax);
    const left = s.board.flatMap((color, i) => (s.gone[i] ? [] : [i]));
    const colors = [...new Set(left.map((i) => s.board[i]))];
    if (colors.length === 1 || rng.chance(PAIRS.botMatch[level] ?? PAIRS.botMatch.normal)) {
      const color = rng.pick(colors);
      return left.filter((i) => s.board[i] === color).map((i) => ({ t, i }));
    }
    const first = rng.pick(left);
    const second = rng.pick(left.filter((i) => s.board[i] !== s.board[first]));
    return [
      { t, i: first },
      { t, i: second }
    ];
  },
  clean: (raw) => (Number.isInteger(raw?.i) && raw.i >= 0 && raw.i < CARDS ? { i: raw.i } : null),
  score: (state) => state.gone.filter(Boolean).length / 2,
  peek: (trial, p) => ({ board: p.state.board, gone: p.state.gone, open: p.state.open })
};
