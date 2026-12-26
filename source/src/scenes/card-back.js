// The back of the cards: the pairs trial's (sea blue, diamonds) and the prize cards' (the tutorial's
// too: dark, scales and a border in the color of the card's group, like their front). Both have a
// frame and a "?" in the middle. Colors and sizes: CARDS.back.

import { CARDS } from '../config.js';
import { mixHex } from '../core/color.js';

/** @typedef {{x: number, y: number, w: number, h: number}} Rect */
/** @typedef {{top: string, bottom: string, edge: string, frame: string, disc: string, mark: string, pattern: string}} BackColors */

/**
 * A card of the pairs trial, face down.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Rect} rect
 * @param {number} radius Of the corners.
 */
export const drawPairsBack = (ctx, rect, radius) => drawBack(ctx, rect, radius, CARDS.back.pairs, 1, diamonds);

/**
 * A prize card, face down: its colors tell its group.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Rect} rect Border included.
 * @param {number} radius Of the corners.
 * @param {import('../systems/cards.js').CardGroup} group
 */
export function drawPrizeBack(ctx, rect, radius, group) {
  const { bottom, border, disc, frame, pattern, top } = CARDS.back.prize;
  const color = CARDS.groups[group].border;
  const tint = (/** @type {number} */ share) => mixHex(CARDS.face, color, share);
  const colors = { bottom: tint(bottom), disc: tint(disc), edge: color, frame: tint(frame), mark: color, pattern: tint(pattern), top: tint(top) };
  // The border goes inside the card's edge.
  const inner = { x: rect.x + border / 2, y: rect.y + border / 2, w: rect.w - border, h: rect.h - border };
  drawBack(ctx, inner, radius - border / 2, colors, (border * CARDS.back.width) / inner.w, scales);
}

/** Lines both ways, mirrored around the middle of the card. @param {CanvasRenderingContext2D} ctx @param {number} halfW @param {number} halfH */
function diamonds(ctx, halfW, halfH) {
  const step = CARDS.back.patternStep;
  const lines = Math.ceil((halfW + halfH) / step);
  for (let k = -lines; k <= lines; k++) {
    const mx = k * step;
    ctx.moveTo(mx - halfH, -halfH);
    ctx.lineTo(mx + halfH, halfH);
    ctx.moveTo(mx + halfH, -halfH);
    ctx.lineTo(mx - halfH, halfH);
  }
}

/** Fish scales: rows of half circles (round side up), every other row moved half a scale. @param {CanvasRenderingContext2D} ctx @param {number} halfW @param {number} halfH */
function scales(ctx, halfW, halfH) {
  const r = CARDS.back.patternStep / 2;
  const columns = Math.ceil(halfW / (r * 2)) + 1;
  const rows = Math.ceil(halfH / r) + 1;
  for (let row = -rows; row <= rows; row++) {
    for (let col = -columns; col <= columns; col++) {
      const cx = col * r * 2 + (row % 2 ? r : 0);
      ctx.moveTo(cx - r, row * r);
      ctx.arc(cx, row * r, r, Math.PI, Math.PI * 2);
    }
  }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Rect} rect
 * @param {number} radius
 * @param {BackColors} colors
 * @param {number} edgeWidth Of the border line, at the design width (CARDS.back.width).
 * @param {(ctx: CanvasRenderingContext2D, halfW: number, halfH: number) => void} addPattern Adds the pattern's lines to the path.
 */
function drawBack(ctx, { x, y, w, h }, radius, { bottom, disc, edge, frame, mark, pattern, top }, edgeWidth, addPattern) {
  const { discRadius, font, frameInset, width } = CARDS.back;
  // Drawn around (0, 0) at the design width, then scaled to the card's.
  const scale = w / width;
  const halfW = width / 2;
  const halfH = h / scale / 2;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(scale, scale);

  const fill = ctx.createLinearGradient(0, -halfH, 0, halfH);
  fill.addColorStop(0, top);
  fill.addColorStop(1, bottom);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(-halfW, -halfH, width, halfH * 2, radius / scale);
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = edgeWidth;
  ctx.stroke();
  ctx.lineWidth = 1;

  const framePath = () => {
    ctx.beginPath();
    ctx.roundRect(frameInset - halfW, frameInset - halfH, width - frameInset * 2, (halfH - frameInset) * 2, 3);
  };
  // The pattern, only inside the frame.
  ctx.save();
  framePath();
  ctx.clip();
  ctx.strokeStyle = pattern;
  ctx.beginPath();
  addPattern(ctx, halfW, halfH);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = frame;
  framePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, discRadius, 0, Math.PI * 2);
  ctx.fillStyle = disc;
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = mark;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 1);
  ctx.restore();
}
