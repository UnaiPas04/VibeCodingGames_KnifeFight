// Circular arena: keeps bodies inside, tells the water (fast ring) from the sand island, whose
// shore moves with the tide, and picks random points. Pure functions.

import { ARENA } from '../config.js';
import { curveMax } from '../core/curve.js';
import { TIDE, shoreShare } from './tide.js';

/**
 * Push a circle back inside the arena. The wall is slippery: a body moving into it turns along
 * it without losing speed (it keeps the larger of its speed and the speed its controls ask for).
 * It slides the way the controls push along the wall (the way plain friction would have dragged
 * it, only without slowing down), and stops where they push straight into the wall. With no
 * controls (wantVx/wantVy zero) it slides the way it was already going. It can always move away
 * from the wall at once.
 * @param {{x: number, y: number, r: number, vx?: number, vy?: number, wantVx?: number, wantVy?: number}} body
 * @param {number} [dt] Step length: the part of this step's move that went into the wall is
 *   turned along it too (without it, a crab pushing hard into the wall would barely move).
 */
export function keepInArena(body, dt = 0) {
  const dx = body.x - ARENA.x;
  const dy = body.y - ARENA.y;
  const d = Math.hypot(dx, dy) || 1;
  const max = ARENA.radius - body.r;
  if (d <= max) return;
  const nx = dx / d; // outwards
  const ny = dy / d;
  body.x = ARENA.x + nx * max;
  body.y = ARENA.y + ny * max;
  if (body.vx === undefined || body.vy === undefined) return;
  const out = body.vx * nx + body.vy * ny;
  if (out <= 0) return; // already moving away from the wall
  // Along the wall means along the tangent (-ny, nx): towards larger angles around the center.
  const along = -body.vx * ny + body.vy * nx;
  const wantX = body.wantVx ?? 0;
  const wantY = body.wantVy ?? 0;
  const want = Math.hypot(wantX, wantY);
  const way = Math.sign(want > 0 ? -wantX * ny + wantY * nx : along);
  const slide = way * Math.max(Math.hypot(along, out), want);
  body.vx = -ny * slide;
  body.vy = nx * slide;
  if (dt <= 0) return;
  // This step already moved the part along the wall: add the rest, turned along the wall.
  let px = body.x - ny * (slide - along) * dt - ARENA.x;
  let py = body.y + nx * (slide - along) * dt - ARENA.y;
  // Never slide past the point where the controls push straight into the wall: stop on it.
  const stop = Math.atan2(wantY, wantX);
  if (want > 0 && way !== 0 && Math.sign(Math.sin(stop - Math.atan2(py, px))) !== way) {
    px = Math.cos(stop);
    py = Math.sin(stop);
    body.vx = 0;
    body.vy = 0;
  }
  const s = Math.hypot(px, py) || 1;
  body.x = ARENA.x + (px / s) * max;
  body.y = ARENA.y + (py / s) * max;
}

/** The largest the island gets. */
export const widestShore = ARENA.radius * Math.min(curveMax(TIDE), ARENA.tide.max);

/**
 * Radius of the island at this world time: the tide moves the shore in and out.
 * @param {number} time World seconds (the same on every machine).
 * @param {import('./tide.js').Tide} [tide]
 */
export const shoreRadius = (time, tide = TIDE) => ARENA.radius * shoreShare(tide, time);

/**
 * Is the body's center in the water (the fast outer ring) at this world time?
 * @param {{x: number, y: number}} body
 * @param {number} time
 * @param {import('./tide.js').Tide} [tide]
 */
export function isInRing(body, time, tide = TIDE) {
  return Math.hypot(body.x - ARENA.x, body.y - ARENA.y) >= shoreRadius(time, tide);
}

/**
 * Uniform random point of the arena within a distance of its center.
 * @param {import('../core/rng.js').Rng} rng
 * @param {number} radius
 */
export function randomPointWithin(rng, radius) {
  const d = Math.sqrt(rng.range(0, radius * radius)); // sqrt keeps the density uniform over the area
  const a = rng.range(0, Math.PI * 2);
  return { x: ARENA.x + Math.cos(a) * d, y: ARENA.y + Math.sin(a) * d };
}

/**
 * Evenly spaced points on a circle around the center, facing it (spawn points).
 * @param {number} count
 * @param {number} radius
 */
export function spawnPoints(count, radius) {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + Math.PI / 2;
    return { x: ARENA.x + Math.cos(a) * radius, y: ARENA.y + Math.sin(a) * radius, aim: a + Math.PI };
  });
}
