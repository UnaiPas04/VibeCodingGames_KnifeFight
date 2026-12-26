// Pairs trial drawing: the local player's board of cards (krill colors when face up). A found
// golden pair leaves its two krill blinking on the table; when the board is cleared they fly to the
// krill row (pairsPrizeFrom says from where).

import { CARDS as PRIZE_CARDS, TRIALS } from '../../config.js';
import { CARDS, GOLD_PAIR, cardAt, cardRect, isFaceUp } from '../../systems/trials/pairs.js';
import { drawPairsBack } from '../card-back.js';
import { drawKrill } from './kit.js';

const PAIRS = TRIALS.pairs;
/** Krill drawn on a face-up card, and left on the table by the golden pair. */
const KRILL_SIZE = 11;
/** Corner radius of a card. */
const RADIUS = 5;

/**
 * Per trial: the boards the local player had cleared when last drawn, and where the golden pair of
 * the board before the last deal was (the krill that fly when a board is cleared); how much each card
 * has grown under the pointer (0 to 1), and the trial time of that.
 * @type {WeakMap<import('../../systems/trial.js').Trial, {boards: number, gold: {x: number, y: number}[], cleared: {x: number, y: number}[], grown: number[], time: number}>}
 */
const memory = new WeakMap();

/** Center of card i. @param {number} i */
function cardCenter(i) {
  const r = cardRect(i);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

/** Krill color of a card. @param {number} color */
const krillColor = (color) => (color === GOLD_PAIR ? TRIALS.gold : PAIRS.colors[color]);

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
  if (s) remember(trial, s);
  const over = pointer && me?.doneAt === null ? cardAt(pointer.x, pointer.y) : -1;
  const grown = grow(trial, s?.gone[over] ? -1 : over); // an empty place does not grow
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
    // A found pair leaves an empty outline; the golden one, its krill blinking.
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    roundRect(ctx, r.x, r.y, r.w, r.h);
    ctx.stroke();
    if (s.board[i] === GOLD_PAIR) {
      ctx.save();
      ctx.globalAlpha *= 0.55 + 0.45 * Math.cos(trial.time * PAIRS.goldBlink * Math.PI * 2);
      drawKrill(ctx, cx, cy, KRILL_SIZE, true);
      ctx.restore();
    }
    return;
  }
  if (s && isFaceUp(s, i, trial.time)) drawFace(ctx, i, krillColor(s.board[i]), wrong ? PAIRS.wrongColor : null);
  else drawPairsBack(ctx, r, RADIUS);
}

/**
 * A face-up card, like the prize cards: dark, with a frame in its krill's color. A ring around it
 * tells a pair just found from a wrong one (outside the frame: krill are red and green too).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} i
 * @param {string} color Its krill's.
 * @param {string | null} ring
 */
function drawFace(ctx, i, color, ring) {
  const r = cardRect(i);
  const { x: cx, y: cy } = cardCenter(i);
  ctx.fillStyle = PRIZE_CARDS.face;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, RADIUS - 1); // the frame stays inside the card
  ctx.fill();
  ctx.stroke();
  drawKrill(ctx, cx, cy, KRILL_SIZE, true, color);
  if (!ring) return;
  ctx.strokeStyle = ring;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(r.x - 2.5, r.y - 2.5, r.w + 5, r.h + 5, RADIUS + 2.5);
  ctx.stroke();
}

/**
 * Keep where the golden pair is; when a new board was dealt, keep the old one's spots as the
 * cleared board's (its two krill fly from there).
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trials/pairs.js').PairsPlayer} s
 */
function remember(trial, s) {
  const gold = s.board.flatMap((c, i) => (c === GOLD_PAIR ? [cardCenter(i)] : []));
  const m = memory.get(trial);
  if (!m) return void memory.set(trial, { boards: s.boards, gold, cleared: gold, grown: Array(CARDS).fill(0), time: trial.time });
  if (s.boards !== m.boards) {
    m.cleared = m.gold;
    m.boards = s.boards;
  }
  m.gold = gold;
}

/**
 * The card under the pointer grows and the others go back, over CARDS.hover.time seconds.
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {number} over Card under the pointer, -1 for none.
 * @returns {number[]} How much each card has grown, 0 to 1.
 */
function grow(trial, over) {
  const m = memory.get(trial);
  if (!m) return Array(CARDS).fill(0);
  const step = Math.max(0, trial.time - m.time) / PRIZE_CARDS.hover.time;
  m.time = trial.time;
  m.grown = m.grown.map((g, i) => (i === over ? Math.min(1, g + step) : Math.max(0, g - step)));
  return m.grown;
}

/**
 * Where the krill of a cleared board fly from: the spots of its golden pair.
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer} me
 */
export function pairsPrizeFrom(trial, me) {
  const m = memory.get(trial);
  if (m) return m.cleared;
  return me.state.board.flatMap((/** @type {number} */ c, /** @type {number} */ i) => (c === GOLD_PAIR ? [cardCenter(i)] : []));
}

/** @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} w @param {number} h */
function roundRect(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, RADIUS);
}
