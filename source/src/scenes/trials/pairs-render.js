// Pairs trial drawing: the local player's board of cards (krill colors when face up).

import { TRIALS } from '../../config.js';
import { CARDS, cardRect, isFaceUp } from '../../systems/trials/pairs.js';
import { drawKrill } from './kit.js';

const PAIRS = TRIALS.pairs;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer | null} me
 */
export function drawPairs(ctx, trial, me) {
  /** @type {import('../../systems/trials/pairs.js').PairsPlayer | null} */
  const s = me?.state ?? null;
  const wrong = s && s.open.length === 2 && trial.time < s.wrongUntil;
  for (let i = 0; i < CARDS; i++) {
    const r = cardRect(i);
    if (s?.gone[i]) {
      // A found pair leaves an empty outline.
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      roundRect(ctx, r.x, r.y, r.w, r.h);
      ctx.stroke();
      continue;
    }
    const up = s && isFaceUp(s, i, trial.time);
    ctx.fillStyle = up ? '#f1ecdc' : '#3a4a6b';
    roundRect(ctx, r.x, r.y, r.w, r.h);
    ctx.fill();
    ctx.strokeStyle = wrong && up ? '#ff5d73' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = wrong && up ? 2.5 : 1;
    ctx.stroke();
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    if (up && s) drawKrill(ctx, cx, cy, 11, true, PAIRS.colors[s.board[i]]);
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

/** @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} w @param {number} h */
function roundRect(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 5);
}
