// Drawing pieces shared by the looks: pictures kept of what does not move, and shapes.

import { createRng } from '../../core/rng.js';
import { createStamps } from '../../core/stamps.js';

export const TAU = Math.PI * 2;

/** From this reach on, a picture is scenery: large, so only a few are kept (one or two show at once). */
const LARGE = 90;
const scenery = createStamps({ max: 8, maxSide: 4096 });
const pieces = createStamps({ max: 64, maxSide: 2048 });

/**
 * Something that never changes, painted once around (0, 0) and copied to (x, y) every frame.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} key The same key is always the same drawing.
 * @param {number} x
 * @param {number} y
 * @param {number} reach How far it goes from its center.
 * @param {(ctx: CanvasRenderingContext2D) => void} paint
 */
export function still(ctx, key, x, y, reach, paint) {
  ctx.save();
  ctx.translate(x, y);
  (reach >= LARGE ? scenery : pieces).draw(ctx, key, reach, paint);
  ctx.restore();
}

/** @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} r @param {string | CanvasGradient} [fill] */
export function disc(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, TAU);
  if (!fill) return;
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Outline the current path. @param {CanvasRenderingContext2D} ctx @param {string | CanvasGradient} color @param {number} width */
export function line(ctx, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** A radial gradient around a point: colors evenly spread from the middle out. @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} r @param {string[]} colors */
export function radial(ctx, x, y, r, colors) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
  return g;
}

/** A gradient from top to bottom. @param {CanvasRenderingContext2D} ctx @param {number} top @param {number} bottom @param {string[]} colors */
export function vertical(ctx, top, bottom, colors) {
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
  return g;
}

/** Call fn n times with its own random numbers, always the same for a seed. @param {number} seed @param {number} n @param {(rng: import('../../core/rng.js').Rng, i: number) => void} fn */
export function scatter(seed, n, fn) {
  const rng = createRng(seed);
  for (let i = 0; i < n; i++) fn(rng, i);
}

/** Rectangle of the given size grown on every side. @param {{x: number, y: number, w: number, h: number}} r @param {number} by */
export const grown = (r, by) => ({ x: r.x - by, y: r.y - by, w: r.w + by * 2, h: r.h + by * 2 });

/** Path of a rounded rectangle. @param {CanvasRenderingContext2D} ctx @param {{x: number, y: number, w: number, h: number}} r @param {number} radius */
export function box(ctx, r, radius) {
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, radius);
}

/** Goes fast to 1 and settles, for things that snap open: k from 0 to 1. @param {number} k */
export const snapOpen = (k) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
