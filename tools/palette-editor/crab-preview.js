// The crabs of the palette editor: one per color, drawn by the game itself (scenes/play-render.js),
// with any of the things a crab can have on in combat, to judge the colors under them.
// The one-round cards come from CARDS: a new one shows up here by itself.

import { ARENA, ATTACKS, CARDS } from '../../source/src/config.js';
import { phaseAt } from '../../source/src/core/shape-art.js';
import { createCrab } from '../../source/src/entities/crab.js';
import { CRAB_SHAPES } from '../../source/src/scenes/crab-art.js';
import { drawBars, drawCrab } from '../../source/src/scenes/play-render.js';
import { CARD_KINDS, applyCard } from '../../source/src/systems/cards.js';

/** Sizes in game units: the crab, its bars, its name and its knife fit in a cell. */
const CELL = { below: 21, h: 58, minWidth: 54, scale: 2.4 };
/** Seconds between two jumps of the stunned crabs. */
const JUMP_EVERY = 1.2;

/** Cards that stay on a crab for a round. */
export const ROUND_CARDS = CARD_KINDS.filter((kind) => CARDS.kinds[kind].lasts === 'round');

/** The rest a crab may have on or be doing: what each one is called here, and how it is set. @type {Record<string, {label: string, set: (c: import('../../source/src/entities/crab.js').Crab, time: number) => void}>} */
export const STATES = {
  fury: { label: 'Fury', set: (c) => void (c.fury = 1) },
  spin: {
    label: 'Spinning',
    set: (c, time) => {
      c.spinning = true;
      c.spinAngle = ((time / ATTACKS.spin.turnTime) % 1) * Math.PI * 2;
    }
  },
  stun: {
    label: 'Stunned',
    set: (c, time) => {
      c.stunTotal = ATTACKS.stab.stun;
      c.stun = Math.max(0, c.stunTotal - (time % JUMP_EVERY));
    }
  }
};

/** Things only the drawing knows about. */
export const LOOKS = { own: 'Your ring', walk: 'Walking' };

/**
 * A crab of some color with everything asked for on.
 * @param {number} i Its place in the palette, from 0 (its name is the number of its row).
 * @param {string} color
 * @param {Set<string>} on Card kinds and keys of STATES; others are ignored.
 * @param {number} time Seconds.
 */
export function previewCrab(i, color, on, time) {
  const c = createCrab({ id: i, name: String(i + 1), color, x: 0, y: 0 });
  for (const kind of ROUND_CARDS) if (on.has(kind)) applyCard(c, { kind, count: CARDS.kinds[kind].max });
  for (const [key, { set }] of Object.entries(STATES)) if (on.has(key)) set(c, time);
  return c;
}

/**
 * Columns and rows for n crabs in a space this wide (in game units).
 * @param {number} n
 * @param {number} width
 */
export function previewGrid(n, width) {
  const cols = Math.max(1, Math.min(n, Math.floor(width / CELL.minWidth)));
  // As even as they can be: 14 crabs with room for 8 go 7 and 7.
  const rows = Math.ceil(n / cols);
  return { cols: Math.ceil(n / rows) || 1, rows };
}

/**
 * Draw every color's crab on the canvas, as wide as its box on the page and as tall as it needs.
 * @param {HTMLCanvasElement} canvas
 * @param {string[]} colors
 * @param {Set<string>} on Card kinds, keys of STATES and of LOOKS.
 * @param {'sand' | 'water'} floor
 * @param {number} time Seconds.
 */
export function drawPreview(canvas, colors, on, floor, time) {
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  const width = canvas.clientWidth;
  const { cols, rows } = previewGrid(colors.length, width / CELL.scale);
  const height = Math.round(rows * CELL.h * CELL.scale);
  const density = window.devicePixelRatio || 1;
  const [w, h] = [Math.round(width * density), Math.round(height * density)];
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    canvas.style.height = `${height}px`;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = floor === 'water' ? ARENA.ringColor : ARENA.floor;
  ctx.fillRect(0, 0, w, h);
  const scale = CELL.scale * density;
  const phase = phaseAt(CRAB_SHAPES, on.has('walk') ? time : 0);
  colors.forEach((color, i) => {
    const c = previewCrab(i, color, on, time);
    ctx.setTransform(scale, 0, 0, scale, ((i % cols) + 0.5) * (w / cols), (Math.floor(i / cols) + 1) * CELL.h * scale - CELL.below * scale);
    drawCrab(ctx, c, on.has('own'), phase, time);
    drawBars(ctx, c, time);
  });
}

/**
 * Which color is at a point of the canvas (page pixels from its corner), or null.
 * @param {HTMLCanvasElement} canvas
 * @param {number} n Colors.
 * @param {number} x
 * @param {number} y
 */
export function colorAt(canvas, n, x, y) {
  const { cols, rows } = previewGrid(n, canvas.clientWidth / CELL.scale);
  const i = Math.floor((y / canvas.clientHeight) * rows) * cols + Math.floor((x / canvas.clientWidth) * cols);
  return i >= 0 && i < n ? i : null;
}
