// Pairs trial drawing: the local player's board of cards (krill colors when face up). A found
// golden pair leaves its two krill blinking on the table; when the board is cleared they fly to the
// krill row (pairsPrizeFrom says from where).

import { TRIALS } from '../../config.js';
import { CARDS, GOLD_PAIR, cardRect, isFaceUp } from '../../systems/trials/pairs.js';
import { drawKrill } from './kit.js';

const PAIRS = TRIALS.pairs;
/** Krill drawn on a face-up card, and left on the table by the golden pair. */
const KRILL_SIZE = 11;
/** A face-up card. */
const CARD_FACE = '#f1ecdc';

/**
 * Per trial: the boards the local player had cleared when last drawn, and where the golden pair of
 * the board before the last deal was (the krill that fly when a board is cleared).
 * @type {WeakMap<import('../../systems/trial.js').Trial, {boards: number, gold: {x: number, y: number}[], cleared: {x: number, y: number}[]}>}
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
 */
export function drawPairs(ctx, trial, me) {
  /** @type {import('../../systems/trials/pairs.js').PairsPlayer | null} */
  const s = me?.state ?? null;
  if (s) remember(trial, s);
  const wrong = s && s.open.length === 2 && trial.time < s.wrongUntil;
  for (let i = 0; i < CARDS; i++) {
    const r = cardRect(i);
    const { x: cx, y: cy } = cardCenter(i);
    if (s?.found && s.found.cards.includes(i) && trial.time < s.found.until) {
      // A pair just found shows face up a moment (green border) before it goes.
      ctx.fillStyle = CARD_FACE;
      roundRect(ctx, r.x, r.y, r.w, r.h);
      ctx.fill();
      ctx.strokeStyle = PAIRS.foundColor;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      drawKrill(ctx, cx, cy, KRILL_SIZE, true, krillColor(s.board[i]));
      continue;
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
      continue;
    }
    const up = s && isFaceUp(s, i, trial.time);
    ctx.fillStyle = up ? CARD_FACE : '#3a4a6b';
    roundRect(ctx, r.x, r.y, r.w, r.h);
    ctx.fill();
    ctx.strokeStyle = wrong && up ? '#ff5d73' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = wrong && up ? 2.5 : 1;
    ctx.stroke();
    if (up && s) drawKrill(ctx, cx, cy, KRILL_SIZE, true, krillColor(s.board[i]));
    else {
      // Card back: a small shell pattern.
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy + 6, 10, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
  }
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
  if (!m) return void memory.set(trial, { boards: s.boards, gold, cleared: gold });
  if (s.boards !== m.boards) {
    m.cleared = m.gold;
    m.boards = s.boards;
  }
  m.gold = gold;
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
  ctx.roundRect(x, y, w, h, 5);
}
