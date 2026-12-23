// Drawing pieces shared by the trials (greybox shapes): knives, krill, circles, numbers.

import { KNIFE, TRIALS } from '../../config.js';

const TAU = Math.PI * 2;

/** @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} r */
export function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

/**
 * A knife pointing down, its tip at (x, tipY), with a handle in the player's color.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} tipY
 * @param {string} color Handle.
 * @param {{length?: number, blade?: string, glow?: boolean}} [look] Blade length and color; glow: golden (a catch).
 */
export function drawKnife(ctx, x, tipY, color, { length = 30, blade = KNIFE.color, glow = false } = {}) {
  const k = length / 30; // the handle and guard scale with the blade
  const top = tipY - length;
  ctx.save();
  if (glow) {
    ctx.shadowColor = TRIALS.gold;
    ctx.shadowBlur = 12;
  }
  ctx.fillStyle = blade;
  ctx.beginPath();
  ctx.moveTo(x - 3 * k, top);
  ctx.lineTo(x + 3 * k, top);
  ctx.lineTo(x + 3 * k, tipY - 7 * k);
  ctx.lineTo(x, tipY);
  ctx.lineTo(x - 3 * k, tipY - 7 * k);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#555a66'; // guard
  ctx.fillRect(x - 6 * k, top - 2 * k, 12 * k, 3 * k);
  ctx.fillStyle = color; // handle
  ctx.fillRect(x - 3 * k, top - 13 * k, 6 * k, 11 * k);
  ctx.strokeRect(x - 3 * k, top - 13 * k, 6 * k, 11 * k);
}

/**
 * A krill (a curved body): golden by default; a dark outline when `won` is false.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} r
 * @param {boolean} won
 * @param {string} [color]
 */
export function drawKrill(ctx, x, y, r, won, color = TRIALS.gold) {
  ctx.save();
  if (won) {
    ctx.shadowColor = color;
    ctx.shadowBlur = r;
  }
  ctx.strokeStyle = won ? color : 'rgba(255,255,255,0.2)';
  ctx.lineWidth = Math.max(2, r * 0.45);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y + r * 0.25, r, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
  ctx.restore();
}

/**
 * A big outlined number or short word (countdown, reaction time, "Click!").
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text Digits, or a text already translated (game.t): never a literal word.
 * @param {number} x
 * @param {number} y
 * @param {string} [font]
 * @param {string} [color]
 */
export function drawNumber(ctx, text, x, y, font = TRIALS.countFont, color = TRIALS.gold) {
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.fillStyle = color;
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
}
