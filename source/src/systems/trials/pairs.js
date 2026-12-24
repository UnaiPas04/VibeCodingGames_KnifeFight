// Pairs trial (Phase B): a board of 8 face-down cards, 4 krill colors twice each (one of them the
// golden pair). Flip two: equal ones go away, different ones flip back (after a moment, or at once on the next flip). Clearing
// a board gives golden krill and deals a new one. Every player has their own boards, dealt from
// the trial seed, so the host can replay a guest's flips. Pure logic.

import { TRIALS } from '../../config.js';
import { createRng, mixSeed } from '../../core/rng.js';

const PAIRS = TRIALS.pairs;
/** Cards on a board, and its columns. */
export const CARDS = 8;
const COLUMNS = 4;
/** Krill color of the golden pair (the others are TRIALS.pairs.colors). */
export const GOLD_PAIR = PAIRS.colors.length;

/**
 * @typedef {object} PairsPlayer
 * @property {number[]} board Krill color of each card (0-3; GOLD_PAIR is the golden one).
 * @property {boolean[]} gone Cards already paired.
 * @property {number[]} open Face-up cards (0, 1 or 2).
 * @property {number} wrongUntil A wrong pair shows until this time.
 * @property {{cards: number[], until: number} | null} found The last pair found: already gone, but
 *   shown face up until this time, so the player sees the match before it goes.
 * @property {number | null} dealAt A cleared board's next one is dealt at this time (after its last
 *   pair has shown); no flips until then.
 * @property {number} boards Boards cleared.
 * @property {number | null} botNext Bots: when they play next.
 */

/**
 * The n-th board of a player: 4 colors (the last one golden), twice each, shuffled from the seed.
 * @param {number} seed
 * @param {number} id
 * @param {number} n
 */
export function dealBoard(seed, id, n) {
  const rng = createRng(mixSeed(seed, id, n));
  const cards = [0, 1, 2, GOLD_PAIR].flatMap((c) => [c, c]);
  for (let i = cards.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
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
 * @returns {import('../trial.js').TrialResult} hit: board cleared; good: a pair; miss: a wrong pair; null: one card.
 */
export function flipCard(trial, p, i, t) {
  /** @type {PairsPlayer} */
  const s = p.state;
  dealDue(trial, p, t);
  if (t < 0 || s.dealAt !== null || !Number.isInteger(i) || i < 0 || i >= CARDS || s.gone[i]) return null;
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
  if (!s.gone.every(Boolean)) return 'good';
  s.boards++;
  s.dealAt = s.found.until; // the last pair shows first, then the next board comes
  return 'hit';
}

/**
 * Deal a cleared board's next one once its time came (from flips and every step, on every machine).
 * @param {import('../trial.js').Trial} trial
 * @param {import('../trial.js').TrialPlayer} p
 * @param {number} t
 */
function dealDue(trial, p, t) {
  /** @type {PairsPlayer} */
  const s = p.state;
  if (s.dealAt === null || t < s.dealAt) return;
  s.board = dealBoard(trial.seed, p.id, s.boards);
  s.gone = s.board.map(() => false);
  s.dealAt = null;
  s.found = null;
}

/** @type {import('../trial.js').TrialRules} */
export const pairsRules = {
  goal: PAIRS.goal,
  predict: true,
  cursors: false,
  createPlayer: (trial, id) => {
    const board = dealBoard(trial.seed, id, 0);
    return /** @type {PairsPlayer} */ ({ board, gone: board.map(() => false), open: [], wrongUntil: 0, found: null, dealAt: null, boards: 0, botNext: null });
  },
  update(trial) {
    for (const p of trial.players) dealDue(trial, p, trial.time);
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
    if (s.dealAt !== null) return []; // the cleared board's last pair is showing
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
  score: (state) => state.boards * PAIRS.boardPrize,
  peek: (trial, p) => ({ board: p.state.board, gone: p.state.gone, open: p.state.open })
};
