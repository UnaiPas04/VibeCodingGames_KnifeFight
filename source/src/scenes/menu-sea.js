// The sea behind the menus: light coming down through dark blue water, krill, weeds and bubbles.
// It has its own canvas, under the menus and over the game's, because it fills the whole window
// (the game's keeps its 16:9 shape). A scene shows it with `sea: true` (core/scenes.js).
// Where everything is: sea-life.js. Look and numbers: MENU_SEA in config.js.

import { MENU_SEA } from '../config.js';
import { drawArt } from '../core/shape-art-draw.js';
import { PROP_ART } from './prop-art.js';
import { bubbleAt, createSeaLife, floorHeight, rayLight, shoalAt, weedLine } from './sea-life.js';

/** @typedef {CanvasRenderingContext2D} Ctx */

/** Picture of one ray of light: soft on its sides, fading as it goes down. Stretched to each ray's size. */
function rayPicture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = /** @type {Ctx} */ (canvas.getContext('2d'));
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
  return canvas;
}

/** @param {HTMLCanvasElement} canvas Fills its parent (style.css). */
export function createMenuSea(canvas) {
  const ctx = /** @type {Ctx} */ (canvas.getContext('2d', { alpha: false }));
  const life = createSeaLife();
  const ray = rayPicture();
  const { height } = MENU_SEA;
  let width = 0;
  /** @type {CanvasGradient} */ let water;

  function resize() {
    const cssW = window.innerWidth;
    const cssH = window.innerHeight;
    const scale = Math.min(window.devicePixelRatio || 1, MENU_SEA.maxPixels / Math.max(cssW, cssH));
    canvas.width = Math.max(1, Math.round(cssW * scale));
    canvas.height = Math.max(1, Math.round(cssH * scale));
    const unit = canvas.height / height;
    ctx.setTransform(unit, 0, 0, unit, 0, 0);
    width = canvas.width / unit;
    water = ctx.createLinearGradient(0, 0, 0, height);
    MENU_SEA.water.forEach((color, i, all) => water.addColorStop(i / (all.length - 1), color));
  }

  /** @param {number} time */
  function drawRays(time) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const alpha = MENU_SEA.rays.alpha * Math.min(1, width / MENU_SEA.rays.across); // closer together in a narrow window: dimmer
    for (const r of life.rays) {
      ctx.save();
      ctx.globalAlpha = alpha * rayLight(r, time);
      ctx.transform(1, 0, r.lean, 1, r.x * width, 0); // leaning: the further down, the more to the side
      ctx.drawImage(ray, -r.wide / 2, 0, r.wide, height);
      ctx.restore();
    }
    ctx.restore();
  }

  /** @param {number} time */
  function drawShoals(time) {
    for (const shoal of life.shoals) {
      for (const k of shoalAt(shoal, time, width)) {
        ctx.save();
        ctx.translate(k.x, k.y);
        ctx.scale(shoal.way * MENU_SEA.shoals.faces, 1);
        drawArt(ctx, PROP_ART.krill, { angle: k.nod, size: k.r, tint: MENU_SEA.shoals.color });
        ctx.restore();
      }
    }
  }

  /** A strip of sea floor and the weeds on it. @param {number} i @param {number} time */
  function drawFloor(i, time) {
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
      const line = weedLine(weed, time);
      // Up one side and down the other, thinner towards the tip.
      const side = (/** @type {number} */ s) => line.map((p, j) => ({ x: x + p.x + s * (weed.wide / 2) * (1 - (j / (line.length - 1)) ** 2), y: root + p.y }));
      smoothPath(ctx, [...side(-1), ...side(1).reverse()]);
      ctx.fill();
    }
  }

  /** @param {number} time */
  function drawBubbles(time) {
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

  window.addEventListener('resize', resize);
  resize();

  return {
    /** Draw it, or hide it. @param {boolean} shown @param {number} time Seconds. */
    render(shown, time) {
      if (canvas.hidden === shown) canvas.hidden = !shown;
      if (!shown) return;
      ctx.fillStyle = water;
      ctx.fillRect(0, 0, width, height);
      drawFloor(0, time);
      drawRays(time);
      drawShoals(time);
      for (let i = 1; i < life.floors.length; i++) drawFloor(i, time);
      drawBubbles(time);
    }
  };
}

/** A closed path through the points, rounded except at both ends. @param {Ctx} ctx @param {{x: number, y: number}[]} points */
function smoothPath(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i++) {
    const [p, q] = [points[i], points[i + 1]];
    ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
  }
  const end = points[points.length - 1];
  ctx.lineTo(end.x, end.y);
  ctx.closePath();
}
