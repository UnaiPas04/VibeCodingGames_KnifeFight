// Card pictures (greybox shapes): the items a card shows (krill, knives, claws, chains, a bubble),
// one per item, in the card kind's color. Drawn into each card's small canvas by ui/card-picker.js.

import { CARDS } from '../config.js';
import { circle, drawKnife, drawKrill } from './trials/kit.js';

const HANDLE = '#7a5230';

/**
 * What a card kind looks like: its name says it (red-knife, golden-claw, rotten-krill...).
 * @param {import('../systems/cards.js').CardKind} kind
 */
const shapeOf = (kind) => (kind.endsWith('-knife') ? 'knife' : kind.endsWith('-krill') ? 'krill' : kind.endsWith('-claw') ? 'claw' : kind);

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../systems/cards.js').Card} card
 * @param {number} w
 * @param {number} h
 */
export function drawCardArt(ctx, card, w, h) {
  ctx.clearRect(0, 0, w, h);
  const color = CARDS.kinds[card.kind].color;
  const shape = shapeOf(card.kind);
  const n = card.count;
  const gap = Math.min(w / (n + 1), 22);
  for (let i = 0; i < n; i++) {
    const x = w / 2 + (i - (n - 1) / 2) * gap;
    const y = h / 2;
    if (shape === 'knife') drawKnife(ctx, x, y + 15, HANDLE, { length: 20, blade: color });
    else if (shape === 'krill') drawKrill(ctx, x, y, 8, true, color);
    else if (shape === 'claw') drawClaw(ctx, x, y, 9, color);
  }
  if (shape === 'chains') drawChains(ctx, w / 2, h / 2, color);
  if (shape === 'bubble') drawBubble(ctx, w / 2, h / 2, 16, color);
}

/** A crab claw: a round pincer open to the top. @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} r @param {string} color */
function drawClaw(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, r, -Math.PI / 2 + 0.45, Math.PI * 1.5 - 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** Three links of a chain. @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {string} color */
function drawChains(ctx, x, y, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.ellipse(x + i * 16, y, 11, i === 0 ? 4 : 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/** A see-through bubble with a shine. @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} r @param {string} color */
function drawBubble(ctx, x, y, r, color) {
  circle(ctx, x, y, r);
  ctx.fillStyle = 'rgba(80,220,255,0.25)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.65, Math.PI * 1.1, Math.PI * 1.45);
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.stroke();
}
