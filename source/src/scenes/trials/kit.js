// Drawing pieces shared by the trials: knives and krill (their shape art, scenes/prop-art.js),
// circles, numbers.

import { SCENERY, TRIALS } from '../../config.js';
import { drawKnifeArt, drawKrillArt } from '../prop-art.js';

const TAU = Math.PI * 2;

/** @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} r */
export function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

/**
 * A knife pointing down, its tip at (x, tipY): the knife design (assets/art/knife.json), its tint
 * shapes (the handle) in `color`.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} tipY
 * @param {string} color The player's color (a missed knife: the miss color).
 * @param {{length?: number, glow?: boolean}} [look] Blade length; glow: golden (a catch).
 */
export function drawKnife(ctx, x, tipY, color, { length = 30, glow = false } = {}) {
  drawKnifeArt(ctx, { x, y: tipY - length }, { x, y: tipY }, color, { glow: glow ? TRIALS.gold : undefined });
}

/**
 * A krill (assets/art/krill.json): golden by default; dim when `won` is false (a prize still to win).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} r
 * @param {boolean} won
 * @param {string} [color]
 */
export const drawKrill = (ctx, x, y, r, won, color) => drawKrillArt(ctx, x, y, r, won, color);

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
  ctx.font = font.replace('system-ui', SCENERY.font);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.fillStyle = color;
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
}
