// Where the arena goes on the canvas in combat: a bit smaller than its real size and a bit lower, so the name of a
// crab against the top wall fits over it. Only what is seen changes: the rules always use the real
// positions. Pure functions; the values are ARENA.view in config.js.

import { ARENA } from '../config.js';

const { scale, y: middle } = ARENA.view;

/** A place of the arena, on the canvas. @param {{x: number, y: number}} place */
export const toCanvas = ({ x, y }) => ({ x: ARENA.x + (x - ARENA.x) * scale, y: middle + (y - ARENA.y) * scale });

/** The top edge of the canvas, as a height in the arena. */
export const CANVAS_TOP = ARENA.y - middle / scale;

/** Draw with places of the arena from now on (between save and restore). @param {CanvasRenderingContext2D} ctx */
export function applyArenaView(ctx) {
  ctx.translate(ARENA.x, middle);
  ctx.scale(scale, scale);
  ctx.translate(-ARENA.x, -ARENA.y);
}
