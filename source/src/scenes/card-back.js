// The back of the cards, the same for all: dark, with scales, a frame, and a border and a "?" in one
// color. The prize cards' (the tutorial's too) is their group's, like their front; the pairs trial's
// is blue. Colors and sizes: CARDS.back.

import { CARDS } from '../config.js';
import { mixHex } from '../core/color.js';

/** @typedef {{x: number, y: number, w: number, h: number}} Rect */

/**
 * A card of the pairs trial, face down.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Rect} rect Border included.
 * @param {number} radius Of the corners.
 */
export const drawPairsBack = (ctx, rect, radius) => drawBack(ctx, rect, radius, CARDS.back.pairs);

/**
 * A prize card, face down: its colors tell its group.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Rect} rect Border included.
 * @param {number} radius Of the corners.
 * @param {import('../systems/cards.js').CardGroup} group
 */
export const drawPrizeBack = (ctx, rect, radius, group) => drawBack(ctx, rect, radius, CARDS.groups[group].border);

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
 * @param {Rect} rect Border included.
 * @param {number} radius Of the corners.
 * @param {string} color Of the border and the "?"; the rest has a share of it over the cards' dark face.
 */
function drawBack(ctx, rect, radius, color) {
  const { discRadius, font, frameInset, shares, width } = CARDS.back;
  const { border } = shares;
  const tint = (/** @type {number} */ share) => mixHex(CARDS.face, color, share);
  // The border goes inside the card's edge.
  const w = rect.w - border;
  const h = rect.h - border;
  // Drawn around (0, 0) at the design width, then scaled to the card's.
  const scale = w / width;
  const halfW = width / 2;
  const halfH = h / scale / 2;
  ctx.save();
  ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
  ctx.scale(scale, scale);

  const fill = ctx.createLinearGradient(0, -halfH, 0, halfH);
  fill.addColorStop(0, tint(shares.top));
  fill.addColorStop(1, tint(shares.bottom));
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(-halfW, -halfH, width, halfH * 2, (radius - border / 2) / scale);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = border / scale;
  ctx.stroke();
  ctx.lineWidth = 1;

  const framePath = () => {
    ctx.beginPath();
    ctx.roundRect(frameInset - halfW, frameInset - halfH, width - frameInset * 2, (halfH - frameInset) * 2, 3);
  };
  // The scales, only inside the frame.
  ctx.save();
  framePath();
  ctx.clip();
  ctx.strokeStyle = tint(shares.pattern);
  ctx.beginPath();
  scales(ctx, halfW, halfH);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = tint(shares.frame);
  framePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, discRadius, 0, Math.PI * 2);
  ctx.fillStyle = tint(shares.disc);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 1);
  ctx.restore();
}
