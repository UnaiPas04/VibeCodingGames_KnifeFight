// The back of every card: the prize cards of the pick (ui/card-view.js), the tutorial's and the pairs
// trial's. The same for all of them: diamonds inside a frame and a "?" in the middle (CARDS.back).

import { CARDS } from '../config.js';

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x: number, y: number, w: number, h: number}} rect
 * @param {number} radius Of the corners.
 */
export function drawCardBack(ctx, { x, y, w, h }, radius) {
  const { bottom, disc, discRadius, font, frame, frameInset, mark, pattern, patternStep, top, width } = CARDS.back;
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
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const framePath = () => {
    ctx.beginPath();
    ctx.roundRect(frameInset - halfW, frameInset - halfH, width - frameInset * 2, (halfH - frameInset) * 2, 3);
  };
  // Diamonds, only inside the frame: lines both ways, mirrored around the middle of the card.
  ctx.save();
  framePath();
  ctx.clip();
  ctx.strokeStyle = pattern;
  ctx.beginPath();
  const lines = Math.ceil((halfW + halfH) / patternStep);
  for (let k = -lines; k <= lines; k++) {
    const mx = k * patternStep;
    ctx.moveTo(mx - halfH, -halfH);
    ctx.lineTo(mx + halfH, halfH);
    ctx.moveTo(mx + halfH, -halfH);
    ctx.lineTo(mx - halfH, halfH);
  }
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
