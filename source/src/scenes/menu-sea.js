// The sea behind the menus: light coming down through dark blue water, krill, weeds and bubbles.
// It has its own canvas, under the menus and over the game's, because it fills the whole window
// (the game's keeps its 16:9 shape). A scene shows it with `sea: true` (core/scenes.js).
// Where everything is: sea-life.js. Look and numbers: MENU_SEA in config.js.

import { MENU_SEA } from '../config.js';
import { pixelDensity } from '../core/canvas.js';
import { createPicture, isLost, onRestored } from '../core/picture.js';
import { drawArt } from '../core/shape-art-draw.js';
import { PROP_ART } from './prop-art.js';
import { drawWeed } from './sea-weed.js';
import { bubbleAt, createSeaLife, floorHeight, rayLight, shoalAt } from './sea-life.js';

/** @typedef {CanvasRenderingContext2D} Ctx */

/** Picture of one ray of light: soft on its sides, fading as it goes down. Stretched to each ray's size. */
const rayPicture = () => createPicture(64, 128, (ctx) => {
  const { canvas } = ctx;
  const across = ctx.createLinearGradient(0, 0, canvas.width, 0);
  const down = ctx.createLinearGradient(0, 0, 0, canvas.height);
  for (let k = 0; k <= 1; k += 0.125) {
    across.addColorStop(k, `rgba(${MENU_SEA.rays.color},${Math.sin(k * Math.PI) ** 2})`);
    down.addColorStop(k, `rgba(0,0,0,${(1 - k) ** 1.5})`);
  }
  ctx.fillStyle = across;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = down;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
});

const life = createSeaLife();
const { height } = MENU_SEA;
/** Drawn the first time it is needed. @type {HTMLCanvasElement | undefined} */
let ray;

/** @param {Ctx} ctx @param {number} width @param {number} time */
function drawRays(ctx, width, time) {
  if (!ray || isLost(ray)) ray = rayPicture();
  const picture = ray;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const alpha = MENU_SEA.rays.alpha * Math.min(1, width / MENU_SEA.rays.across); // closer together in a narrow window: dimmer
  for (const r of life.rays) {
    ctx.save();
    ctx.globalAlpha = alpha * rayLight(r, time);
    ctx.transform(1, 0, r.lean, 1, r.x * width, 0); // leaning: the further down, the more to the side
    ctx.drawImage(picture, -r.wide / 2, 0, r.wide, height);
    ctx.restore();
  }
  ctx.restore();
}

/** @param {Ctx} ctx @param {number} width @param {number} time */
function drawShoals(ctx, width, time) {
  for (const shoal of life.shoals) {
    for (const k of shoalAt(shoal, time, width)) {
      ctx.save();
      ctx.translate(k.x, k.y);
      ctx.scale(shoal.way * MENU_SEA.shoals.faces, 1);
      drawArt(ctx, PROP_ART.krill, { angle: k.nod, size: k.r, tint: k.color });
      ctx.restore();
    }
  }
}

/** A strip of sea floor and the weeds on it. @param {Ctx} ctx @param {number} width @param {number} i @param {number} time */
function drawFloor(ctx, width, i, time) {
  const { phase, weeds } = life.floors[i];
  ctx.fillStyle = MENU_SEA.floors[i].color;
  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let x = 0; x <= width + 8; x += 8) ctx.lineTo(x, height - floorHeight(i, phase, x));
  ctx.lineTo(width + 8, height);
  ctx.fill();
  for (const weed of weeds) {
    const x = weed.x * width;
    const root = height - floorHeight(i, phase, x) + 2; // a bit into the floor
    drawWeed(ctx, weed, x, root, time);
  }
}

/** @param {Ctx} ctx @param {number} width @param {number} time */
function drawBubbles(ctx, width, time) {
  const { alpha, color } = MENU_SEA.bubbles;
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = 0.6;
  for (const b of life.bubbles) {
    const { x, y } = bubbleAt(b, time, width);
    ctx.globalAlpha = alpha * 0.25;
    ctx.beginPath();
    ctx.arc(x, y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.stroke();
    ctx.beginPath(); // the shine
    ctx.arc(x, y, b.r * 0.6, Math.PI * 1.05, Math.PI * 1.45);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Everything, or only what can stand still: no krill nor bubbles.
 * @param {Ctx} ctx In units, from the window's top left corner. @param {number} width @param {number} time Seconds. @param {boolean} alive
 */
function paint(ctx, width, time, alive) {
  const water = ctx.createLinearGradient(0, 0, 0, height);
  MENU_SEA.water.forEach((color, i, all) => water.addColorStop(i / (all.length - 1), color));
  ctx.fillStyle = water;
  ctx.fillRect(0, 0, width, height);
  drawFloor(ctx, width, 0, time);
  drawRays(ctx, width, time);
  if (alive) drawShoals(ctx, width, time);
  for (let i = 1; i < life.floors.length; i++) drawFloor(ctx, width, i, time);
  if (alive) drawBubbles(ctx, width, time);
}

/** The sea stopped, without krill or bubbles, filling a box. @param {Ctx} ctx @param {Readonly<import('./window-sea.js').Box>} box */
export function paintSea(ctx, { h, w, x, y }) {
  const unit = (h * 2) / height;
  ctx.save();
  ctx.translate(x - w, y - h);
  ctx.scale(unit, unit);
  paint(ctx, (w * 2) / unit, 0, false);
  ctx.restore();
}

/** @param {HTMLCanvasElement} canvas Fills its parent (style.css). */
export function createMenuSea(canvas) {
  const ctx = /** @type {Ctx} */ (canvas.getContext('2d', { alpha: false }));
  let width = 0;

  function resize() {
    const cssW = window.innerWidth;
    const cssH = window.innerHeight;
    const scale = pixelDensity(cssW, cssH, MENU_SEA.maxPixels);
    canvas.width = Math.max(1, Math.round(cssW * scale));
    canvas.height = Math.max(1, Math.round(cssH * scale));
    const unit = canvas.height / height;
    ctx.setTransform(unit, 0, 0, unit, 0, 0);
    width = canvas.width / unit;
  }

  window.addEventListener('resize', resize);
  onRestored(canvas, resize);
  resize();

  return {
    /** Draw it, or hide it. @param {boolean} shown @param {number} time Seconds. */
    render(shown, time) {
      if (canvas.hidden === shown) canvas.hidden = !shown;
      if (shown) paint(ctx, width, time, true);
    }
  };
}
