// Draws shape art (see shape-art.js) on a canvas: each shape's fill, its texture clipped to the
// shape, then its outline. Used by the game and by the shape editor, so both look the same.

import { mixHex } from './color.js';
import { POINT_TYPES, extent, poseAtPhase, poseOf, tintShade } from './shape-art.js';
import { createStamps } from './stamps.js';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
/** Most texture marks along one side: tiny scales on big shapes would cost too much. */
const MAX_MARKS = 120;
/** Textures already drawn (hundreds of marks each), and whole designs that never change. */
const stamps = createStamps();

/**
 * @typedef {object} ArtPlace
 * @property {number} [x] Where the pivot goes.
 * @property {number} [y]
 * @property {number} [angle] Facing, in radians (0 = the way the art faces: +x).
 * @property {number} [size] The object's radius there (art.radius maps to it).
 * @property {{x: number, y: number}} [pivot] The art point placed at x, y (the center by default).
 * @property {string} [tint] The object's color ('#rrggbb') for tint fills, outlines and textures.
 * @property {string[]} [hide] Parts left out.
 * @property {string[]} [only] Draw only these parts.
 * @property {number} [frame] A key frame to show (0 = the base drawing).
 * @property {import('./shape-art.js').Phase} [phase] A moment between key frames (overrides frame).
 */

/**
 * Draw a whole design.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('./shape-art.js').Art} art
 * @param {ArtPlace} [place]
 */
export function drawArt(ctx, art, place = {}) {
  const { x = 0, y = 0, angle = 0, size = art.radius, pivot, tint = '#cccccc', hide = [], only = null, frame = 0, phase = null } = place;
  const k = size / art.radius;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(k, k);
  if (pivot) ctx.translate(-pivot.x, -pivot.y);
  for (const s of art.shapes) {
    if (hide.includes(s.part) || (only && !only.includes(s.part))) continue;
    drawShape(ctx, phase ? poseAtPhase(s, phase) : poseOf(s, frame), tint);
  }
  ctx.restore();
}

/**
 * A color value as drawn: tint values become the object's color, darker or lighter by their shade.
 * @param {string | null} value
 * @param {string} tint '#rrggbb'
 * @returns {string | null}
 */
export function resolveColor(value, tint) {
  const shade = tintShade(value);
  if (shade === null) return value;
  return shade === 0 ? tint : mixHex(tint, shade < 0 ? '#000000' : '#ffffff', Math.abs(shade));
}

/**
 * Move the canvas into the shape's own frame: its center (offset included), turned with it.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('./shape-art.js').Shape} s
 */
export function enterShape(ctx, s) {
  ctx.translate(s.x, s.y);
  ctx.rotate(s.rotation * DEG);
  if (s.offsetX || s.offsetY) ctx.translate(s.offsetX, s.offsetY);
}

/**
 * Draw one shape, in art units (the caller sets the transform).
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('./shape-art.js').Shape} s
 * @param {string} tint
 * @param {{changing?: boolean}} [how] Changing: its size is different every frame (the stretchy arm), so its texture is not worth keeping.
 */
export function drawShape(ctx, s, tint, { changing = false } = {}) {
  ctx.save();
  enterShape(ctx, s);
  const alpha = ctx.globalAlpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const fill = resolveColor(s.fill, tint);
  if (s.type !== 'line') {
    ctx.globalAlpha = alpha * s.fillOpacity;
    tracePath(ctx, s);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (s.texture.kind !== 'none') {
      const paint = (/** @type {CanvasRenderingContext2D} */ to) => {
        to.save();
        tracePath(to, s);
        to.clip();
        drawTexture(to, s, tint);
        to.restore();
      };
      if (changing) paint(ctx);
      else stamps.draw(ctx, textureKey(s, tint), extent(s), paint);
    }
  }
  const stroke = resolveColor(s.stroke, tint);
  if (stroke && s.lineWidth > 0) {
    ctx.globalAlpha = alpha * s.strokeOpacity;
    tracePath(ctx, s);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = s.lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

/** Everything a shape's texture looks like depends on. @param {import('./shape-art.js').Shape} s @param {string} tint */
const textureKey = (s, tint) => JSON.stringify([s.type, s.w, s.h, s.corner, s.smooth, POINT_TYPES.includes(s.type) ? s.points : 0, s.texture, resolveColor(s.texture.color, tint)]);

/**
 * Draw a whole design that never changes (no animation) from a picture of it: for the ones on
 * screen many times, and to make a design see-through as one piece.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('./shape-art.js').Art} art Its name tells it from the others.
 * @param {{x: number, y: number, angle: number, size: number, tint?: string}} place
 */
export function drawStillArt(ctx, art, { x, y, angle, size, tint }) {
  const k = size / art.radius;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(k, k);
  stamps.draw(ctx, `art ${art.name} ${tint ?? ''}`, artReach(art), (to) => drawArt(to, art, { tint }));
  ctx.restore();
}

/** How far a design goes from its center, outlines included. @param {import('./shape-art.js').Art} art */
const artReach = (art) => Math.max(...art.shapes.map((s) => Math.hypot(s.x, s.y) + Math.hypot(s.offsetX, s.offsetY) + extent(s) + s.lineWidth));

/**
 * Trace the shape's outline as the current path, in its own frame (centered, unrotated).
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('./shape-art.js').Shape} s
 */
export function tracePath(ctx, s) {
  ctx.beginPath();
  if (s.type === 'circle' || s.type === 'ellipse') {
    ctx.ellipse(0, 0, s.w / 2, s.h / 2, 0, 0, TAU);
    return;
  }
  if (s.type === 'rect') {
    const r = Math.min(s.corner, s.w / 2, s.h / 2);
    if (r > 0 && ctx.roundRect) ctx.roundRect(-s.w / 2, -s.h / 2, s.w, s.h, r);
    else ctx.rect(-s.w / 2, -s.h / 2, s.w, s.h);
    return;
  }
  const pts = s.points;
  const closed = s.type === 'polygon';
  if (!s.smooth || pts.length < 3) {
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  } else if (closed) {
    // A curve through the middle of every side, bent by each point.
    const mid = (/** @type {number} */ i) => {
      const [ax, ay] = pts[i % pts.length];
      const [bx, by] = pts[(i + 1) % pts.length];
      return [(ax + bx) / 2, (ay + by) / 2];
    };
    ctx.moveTo(...mid(pts.length - 1));
    for (let i = 0; i < pts.length; i++) ctx.quadraticCurveTo(pts[i][0], pts[i][1], ...mid(i));
  } else {
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  }
  if (closed) ctx.closePath();
}

/** A small seeded random generator, so speckles stay put from frame to frame. @param {number} seed */
function speckleRng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

/**
 * The texture over the shape's square around its center (the caller clips it to the shape).
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('./shape-art.js').Shape} s
 * @param {string} tint
 */
function drawTexture(ctx, s, tint) {
  const t = s.texture;
  const R = extent(s) + t.width;
  const step = Math.max(t.scale, (2 * R) / MAX_MARKS);
  // Marks that would fall outside the shape's box are skipped: most of them, on a long arm.
  const [halfW, halfH] = POINT_TYPES.includes(s.type) ? [R, R] : [s.w / 2, s.h / 2];
  const cos = Math.cos(t.angle * DEG);
  const sin = Math.sin(t.angle * DEG);
  const inBox = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r) => Math.abs(x * cos - y * sin) <= halfW + r && Math.abs(x * sin + y * cos) <= halfH + r;
  ctx.rotate(t.angle * DEG);
  ctx.globalAlpha *= t.opacity;
  ctx.strokeStyle = ctx.fillStyle = /** @type {string} */ (resolveColor(t.color, tint));
  ctx.lineWidth = t.width;
  ctx.beginPath();
  const lines = (/** @type {boolean} */ across) => {
    for (let v = -R; v <= R; v += step) {
      if (across) {
        ctx.moveTo(v, -R);
        ctx.lineTo(v, R);
      } else {
        ctx.moveTo(-R, v);
        ctx.lineTo(R, v);
      }
    }
  };
  switch (t.kind) {
    case 'stripes':
      lines(false);
      ctx.stroke();
      break;
    case 'hatch':
      lines(false);
      lines(true);
      ctx.stroke();
      break;
    case 'dots':
      for (let row = 0, y = -R; y <= R; y += step, row++) {
        for (let x = -R + (row % 2) * (step / 2); x <= R; x += step) {
          if (!inBox(x, y, t.width)) continue;
          ctx.moveTo(x + t.width, y);
          ctx.arc(x, y, t.width, 0, TAU);
        }
      }
      ctx.fill();
      break;
    case 'checker':
      for (let row = 0, y = -R; y <= R; y += step, row++) {
        for (let col = 0, x = -R; x <= R; x += step, col++) if ((row + col) % 2 === 0) ctx.rect(x, y, step, step);
      }
      ctx.fill();
      break;
    case 'speckle': {
      const rnd = speckleRng(Math.round(t.scale * 97 + t.width * 13));
      const count = Math.min(MAX_MARKS * 20, Math.round(((2 * R) / step) ** 2));
      for (let i = 0; i < count; i++) {
        const x = -R + rnd() * 2 * R;
        const y = -R + rnd() * 2 * R;
        const r = t.width * (0.5 + rnd() * 0.7);
        if (!inBox(x, y, r)) continue;
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, TAU);
      }
      ctx.fill();
      break;
    }
    case 'waves':
      for (let y = -R; y <= R; y += step) {
        for (let x = -R; x <= R; x += step / 4) {
          const wy = y + Math.sin((x / step) * Math.PI) * step * 0.3;
          if (x === -R) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
      }
      ctx.stroke();
      break;
    case 'scales':
      for (let row = 0, y = -R; y <= R; y += step * 0.6, row++) {
        for (let x = -R + (row % 2) * (step / 2); x <= R + step; x += step) {
          ctx.moveTo(x + step / 2, y);
          ctx.arc(x, y, step / 2, 0, Math.PI);
        }
      }
      ctx.stroke();
      break;
  }
}
