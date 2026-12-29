// Deep water with weeds, a simpler version of the sea behind the menus: behind the trials, and around
// the arena in the card pick. It fills the window: what does not fit in the game's 16:9 canvas is
// drawn around it by scenes/surround.js, from what this module says was shown (takeOpenSea).

import { SCENERY, VIEW } from '../config.js';
import { mixHex } from '../core/color.js';
import { createRng } from '../core/rng.js';
import { drawWeed } from './sea-weed.js';
import { TAU, disc, vertical } from './trials/shapes.js';

const { deep, waterDeep } = SCENERY.colors;
/** Colors: the two strips of floor, back to front, the light, and the water from top to bottom. */
const SEA = { floors: [mixHex(waterDeep, deep, 0.45), mixHex(deep, '#000000', 0.35)], light: '110,205,214', water: [mixHex(waterDeep, deep, 0.25), mixHex(waterDeep, deep, 0.7), deep] };
/** The weeds of each strip of floor: one every so many pixels, their height (share of the box) and width, and the height of the floor. */
const FLOORS = [
  { every: 13, tall: 0.62, up: 0.13, wide: 6 },
  { every: 15, tall: 0.5, up: 0.06, wide: 8 }
];
/** Sizes whose weeds are kept: a window being resized goes through many. */
const MAX_PLANTED = 6;
const BUBBLES = 9;

/** @typedef {{x: number, y: number, w: number, h: number}} Box Its middle, and half its width and height. */

/** The weeds of each scene, planted once. @type {Map<string, (import('./sea-life.js').Weed)[][]>} */
const planted = new Map();

/** Taller towards the sides: the middle is for what is played. @param {Box} box @returns {(import('./sea-life.js').Weed)[][]} */
function weedsOf({ h, w }) {
  const key = `${w}x${h}`;
  let floors = planted.get(key);
  if (!floors) {
    const rng = createRng(w * 7 + h);
    floors = FLOORS.map(({ every, tall, wide }) => {
      const n = Math.ceil((w * 2) / every);
      return Array.from({ length: n }, (_, i) => {
        const x = ((i + rng.next()) / n) * 2 - 1;
        return { x, tall: h * 2 * tall * (0.22 + 0.78 * Math.abs(x) ** 1.4) * rng.range(0.65, 1.1), wide: wide * rng.range(0.6, 1.2), phase: rng.range(0, TAU) };
      });
    });
    if (planted.size >= MAX_PLANTED) planted.clear();
    planted.set(key, floors);
  }
  return floors;
}

/** Fill a box with deep water. @param {CanvasRenderingContext2D} ctx @param {Box} box @param {number} t Seconds. */
function deepSea(ctx, box, t) {
  const { h, w, x, y } = box;
  const [left, top, bottom] = [x - w, y - h, y + h];
  ctx.fillStyle = vertical(ctx, top, bottom, SEA.water);
  ctx.fillRect(left, top, w * 2, h * 2);
  // Light from the surface: three soft wedges.
  for (const [at, wide] of [[-0.55, 0.16], [0.05, 0.24], [0.6, 0.14]]) {
    ctx.fillStyle = `rgba(${SEA.light},${0.07 + 0.025 * Math.sin(t * 0.7 + at * 9)})`;
    ctx.beginPath();
    ctx.moveTo(x + (at - wide * 0.5) * w, top);
    ctx.lineTo(x + (at + wide * 0.5) * w, top);
    ctx.lineTo(x + (at + wide * 1.3 + 0.15) * w, bottom);
    ctx.lineTo(x + (at - wide * 1.3 + 0.15) * w, bottom);
    ctx.fill();
  }
  weedsOf(box).forEach((weeds, i) => {
    const { up } = FLOORS[i];
    const floor = (/** @type {number} */ px) => bottom - h * up * (1.4 + 0.5 * Math.sin(px / 31 + i * 2) + 0.2 * Math.sin(px / 13));
    ctx.fillStyle = SEA.floors[i];
    ctx.beginPath();
    ctx.moveTo(left, bottom);
    for (let px = left; px < x + w + 6; px += 6) ctx.lineTo(px, floor(px));
    ctx.lineTo(x + w + 6, bottom);
    ctx.fill();
    for (const weed of weeds) drawWeed(ctx, weed, x + weed.x * w, floor(x + weed.x * w) + 2, t);
  });
  for (let i = 0; i < BUBBLES; i++) {
    const up = (((t + 9) / (7 + (i % 4)) + i * 0.37) % 1 + 1) % 1;
    disc(ctx, x + Math.sin(i * 2.4) * w * 0.9 + Math.sin(t + i) * 2, bottom - up * h * 2, 1.2 + (i % 3) * 0.7);
    ctx.strokeStyle = 'rgba(190,240,240,0.35)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
}

/** The window, in the game's units around the middle of its view: at least the view itself. */
let extent = { h: VIEW.height / 2, w: VIEW.width / 2 };
/** When the sea drawn since the last takeOpenSea was at. @type {number | null} */
let shown = null;

/** How much of the sea the window shows. @param {number} width @param {number} height In the game's units. */
export function setSeaExtent(width, height) {
  extent = { h: Math.max(VIEW.height, Math.round(height)) / 2, w: Math.max(VIEW.width, Math.round(width)) / 2 };
}

/** The sea of the whole window; a canvas of the view's size shows its middle. @param {CanvasRenderingContext2D} ctx @param {number} t Seconds. */
export function openSea(ctx, t) {
  deepSea(ctx, { x: VIEW.width / 2, y: VIEW.height / 2, ...extent }, t);
  shown = t;
}

/** The sea of a picture of its own with the size of the view, like the tutorial's video. @param {CanvasRenderingContext2D} ctx @param {number} t Seconds. */
export const smallSea = (ctx, t) => deepSea(ctx, { x: VIEW.width / 2, y: VIEW.height / 2, w: VIEW.width / 2, h: VIEW.height / 2 }, t);

/** The seconds of the sea that openSea drew since this was last asked, or null. */
export function takeOpenSea() {
  const last = shown;
  shown = null;
  return last;
}
