// Player entity: a circle. Plain data + pure functions (no canvas, no DOM) so it can be unit tested.

import { approach, clamp } from '../core/math.js';

/** @typedef {{x: number, y: number, r: number, vx: number, vy: number}} Player  x, y is the center. */

/**
 * @param {number} x Center x.
 * @param {number} y Center y.
 * @param {number} r Radius.
 * @returns {Player}
 */
export function createPlayer(x, y, r) {
  return { x, y, r, vx: 0, vy: 0 };
}

/**
 * Move towards the input direction with acceleration, keeping the whole circle inside the bounds.
 * @param {Player} p
 * @param {{x: number, y: number}} dir Input direction, each axis in [-1, 1].
 * @param {{speed: number, accel: number}} tuning
 * @param {{w: number, h: number}} bounds
 * @param {number} dt
 */
export function updatePlayer(p, dir, tuning, bounds, dt) {
  const len = Math.hypot(dir.x, dir.y);
  const nx = len > 1 ? dir.x / len : dir.x; // diagonals are not faster
  const ny = len > 1 ? dir.y / len : dir.y;
  p.vx = approach(p.vx, nx * tuning.speed, tuning.accel * dt);
  p.vy = approach(p.vy, ny * tuning.speed, tuning.accel * dt);
  p.x = clamp(p.x + p.vx * dt, p.r, bounds.w - p.r);
  p.y = clamp(p.y + p.vy * dt, p.r, bounds.h - p.r);
}

/**
 * Bounding box of the player (debug hitbox).
 * @param {Player} p
 */
export function playerBox(p) {
  return { x: p.x - p.r, y: p.y - p.r, w: p.r * 2, h: p.r * 2 };
}
