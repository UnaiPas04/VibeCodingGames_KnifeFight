// Pairs trial drawing: the local player's board of cards (krill colors when face up). A pair
// found shows a moment and goes; its krill flies to the krill row (pairsPrizeFrom says from where).

import { CARDS as PRIZE_CARDS, TRIALS } from '../../config.js';
import { CARDS, cardAt, cardRect, isFaceUp } from '../../systems/trials/pairs.js';
import { drawCardBack, drawCardFace, drawCardGone, drawCardRing, drawTable } from './scenery.js';
import { drawKrill } from './kit.js';

const PAIRS = TRIALS.pairs;
/** Krill drawn on a face-up card. */
const KRILL_SIZE = 11;

/**
 * Per trial: how much each card has grown under the pointer (0 to 1), and the trial time of that.
 * @type {WeakMap<import('../../systems/trial.js').Trial, {grown: number[], time: number}>}
 */
const memory = new WeakMap();

/** Center of card i. @param {number} i */
function cardCenter(i) {
  const r = cardRect(i);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

/** Krill color of a card. @param {number} color */
const krillColor = (color) => PAIRS.colors[color];

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer | null} me
 * @param {((id: number) => string) | null} [_colorOf] Not used: the board is only the player's.
 * @param {((key: string) => string) | null} [_t] Not used.
 * @param {{x: number, y: number} | null} [pointer] The card under it grows.
 */
export function drawPairs(ctx, trial, me, _colorOf = null, _t = null, pointer = null) {
  /** @type {import('../../systems/trials/pairs.js').PairsPlayer | null} */
  const s = me?.state ?? null;
  const over = pointer && me?.doneAt === null ? cardAt(pointer.x, pointer.y) : -1;
  const grown = grow(trial, s?.gone[over] ? -1 : over); // an empty place does not grow
  drawTable(ctx, trial.time);
  for (let i = 0; i < CARDS; i++) {
    const { x: cx, y: cy } = cardCenter(i);
    ctx.save();
    const size = 1 + (PRIZE_CARDS.hover.scale - 1) * grown[i];
    ctx.translate(cx, cy);
    ctx.scale(size, size);
    ctx.translate(-cx, -cy);
    drawCard(ctx, trial, s, i);
    ctx.restore();
  }
}

/**
 * One card of the board: just found, gone, face up or face down.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trials/pairs.js').PairsPlayer | null} s
 * @param {number} i
 */
function drawCard(ctx, trial, s, i) {
  const r = cardRect(i);
  const { x: cx, y: cy } = cardCenter(i);
  const wrong = s && s.open.length === 2 && trial.time < s.wrongUntil;
  if (s?.found && s.found.cards.includes(i) && trial.time < s.found.until) {
    drawFace(ctx, i, krillColor(s.board[i]), PAIRS.foundColor); // a pair just found shows a moment before it goes
    return;
  }
  if (s?.gone[i]) {
    drawCardGone(ctx, r);
    return;
  }
  if (s && isFaceUp(s, i, trial.time)) drawFace(ctx, i, krillColor(s.board[i]), wrong ? PAIRS.wrongColor : null);
  else drawCardBack(ctx, r);
}

/**
 * A face-up card, in its krill's color. A ring around it
 * tells a pair just found from a wrong one (outside the frame: krill are red and green too).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} i
 * @param {string} color Its krill's.
 * @param {string | null} ring
 */
function drawFace(ctx, i, color, ring) {
  const r = cardRect(i);
  const { x: cx, y: cy } = cardCenter(i);
  drawCardFace(ctx, r, color);
  drawKrill(ctx, cx, cy, KRILL_SIZE, true, color);
  if (ring) drawCardRing(ctx, r, ring);
}

/**
 * The card under the pointer grows and the others go back, over CARDS.hover.time seconds.
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {number} over Card under the pointer, -1 for none.
 * @returns {number[]} How much each card has grown, 0 to 1.
 */
function grow(trial, over) {
  let m = memory.get(trial);
  if (!m) memory.set(trial, (m = { grown: Array(CARDS).fill(0), time: trial.time }));
  const step = Math.max(0, trial.time - m.time) / PRIZE_CARDS.hover.time;
  m.time = trial.time;
  m.grown = m.grown.map((g, i) => (i === over ? Math.min(1, g + step) : Math.max(0, g - step)));
  return m.grown;
}

/**
 * Where a krill won in this trial flies from to the krill row: between the two cards of the pair just found.
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer} me
 * @returns {{x: number, y: number}[]}
 */
export function pairsPrizeFrom(trial, me) {
  const [a, b] = (me.state.found?.cards ?? [0, CARDS - 1]).map(cardCenter); // not known: the middle of the board
  return [{ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }];
}
