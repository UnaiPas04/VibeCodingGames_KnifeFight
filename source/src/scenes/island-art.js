// Draws the ground of the game: a basin of water in its wavy wall, and sand with foam where the
// waves wash on it. The arena in combat (play-render.js) and the trials (trials/scenery.js) share it, so the
// sand and the water look the same everywhere. Colors and waves: ARENA in config.js.

import { ARENA } from '../config.js';
import { createRng } from '../core/rng.js';
import { widestShore } from '../systems/arena.js';

/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {{x: number, y: number, w: number, h: number, square?: number}} Shape Its middle, half its width and height, and how square it is (2 or nothing: round). */

const TAU = Math.PI * 2;
/** Points around an edge: with corners it takes more. */
const STEPS = { round: 120, square: 240 };

/** Specks on the sand, around its middle: fixed positions, so they never flicker (all over the island at its largest; the water covers them). */
const GRAINS = (() => {
  const rng = createRng(ARENA.grains.seed);
  return Array.from({ length: ARENA.grains.count }, () => {
    const a = rng.range(0, TAU);
    const r = Math.sqrt(rng.next()) * widestShore;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r, size: rng.range(0.8, 1.8) };
  });
})();

/**
 * Path of the edge of a shape. With waves, they travel around it and wash in and out.
 * @param {Ctx} ctx @param {Shape} shape
 * @param {{time: number, phase: number, look?: {amp: number, count: number, speed: number}} | null} [waves] phase: shifts them (the outer foam line lags the shore); look: the shore's (ARENA.waves) unless it has its own. Null: a plain edge.
 */
export function edgePath(ctx, { h, square = 2, w, x, y }, waves = null) {
  const { look = ARENA.waves, phase, time } = waves ?? { phase: 0, time: 0 };
  const { amp, count, speed } = look;
  const wash = Math.sin(time * speed * 1.5 + phase) * amp * 0.5; // the whole line comes and goes
  const steps = square > 2 ? STEPS.square : STEPS.round;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * TAU;
    let d = 1 / (Math.abs(Math.cos(a) / w) ** square + Math.abs(Math.sin(a) / h) ** square) ** (1 / square);
    // Two sets of waves going opposite ways, so the shore never looks like a regular cog.
    if (waves) d += wash + (Math.sin(a * count + time * speed + phase) * 0.4 + Math.sin(a * (count * 2 + 3) - time * speed * 1.3 + phase * 2) * 0.3) * amp;
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** The same shape, larger (or smaller) on every side. @param {Shape} shape @param {number} by @returns {Shape} */
export const widened = (shape, by) => ({ ...shape, w: shape.w + by, h: shape.h + by });

/** Outline the path with the line of the shore and the wall. @param {Ctx} ctx */
function outline(ctx) {
  ctx.strokeStyle = ARENA.lineColor;
  ctx.lineWidth = ARENA.lineWidth;
  ctx.stroke();
}

/** Outline the path with the faint line of foam that goes next to the main one. @param {Ctx} ctx */
function faintFoam(ctx) {
  const alpha = 0.45;
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = ARENA.foam;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.globalAlpha /= alpha;
}

/** The specks of the sand, inside the current path. @param {Ctx} ctx @param {Shape} shape */
function grains(ctx, { x, y }) {
  ctx.save();
  ctx.clip();
  ctx.fillStyle = ARENA.grains.color;
  for (const g of GRAINS) ctx.fillRect(x + g.x, y + g.y, g.size, g.size);
  ctx.restore();
}

/** Path of the water inside the wall, up to its line (what comes out from behind it is cut there). @param {Ctx} ctx @param {Shape} shape @param {number} time */
export const insideWallPath = (ctx, shape, time) => edgePath(ctx, widened(shape, -ARENA.lineWidth / 2), { time, phase: 0, look: ARENA.edge.waves });

/** Water in its wall: a line with low waves, the color of the shore's, and a fainter one behind it. @param {Ctx} ctx @param {Shape} shape @param {number} time */
export function drawBasin(ctx, shape, time) {
  const { foamGap, waves: look } = ARENA.edge;
  edgePath(ctx, widened(shape, foamGap), { time, phase: 1.2, look });
  faintFoam(ctx);
  edgePath(ctx, shape, { time, phase: 0, look });
  ctx.fillStyle = ARENA.ringColor;
  ctx.fill();
  outline(ctx);
}

/** Sand with waves washing on it: an outer line of foam a bit behind them, then the sand with foam on its edge. @param {Ctx} ctx @param {Shape} shape @param {number} time */
export function drawIsland(ctx, shape, time) {
  edgePath(ctx, widened(shape, ARENA.waves.foamGap), { time, phase: 1.2 });
  faintFoam(ctx);
  edgePath(ctx, shape, { time, phase: 0 });
  ctx.fillStyle = ARENA.floor;
  ctx.fill();
  grains(ctx, shape);
  edgePath(ctx, shape, { time, phase: 0 });
  outline(ctx);
}

/** Water in the middle of the sand, its foam towards the inside. @param {Ctx} ctx @param {Shape} shape @param {number} time */
export function drawLagoon(ctx, shape, time) {
  edgePath(ctx, shape, { time, phase: 2.6 });
  ctx.fillStyle = ARENA.ringColor;
  ctx.fill();
  outline(ctx);
  edgePath(ctx, widened(shape, -ARENA.waves.foamGap), { time, phase: 3.8 });
  faintFoam(ctx);
}
