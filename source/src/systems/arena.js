// Circular arena: keeps bodies inside and picks random points in its zones. Pure functions.

import { ARENA } from '../config.js';

/** @typedef {'center' | 'ring'} Zone */

/**
 * Push a circle back inside the arena.
 * @param {{x: number, y: number, r: number}} body
 */
export function keepInArena(body) {
  const dx = body.x - ARENA.x;
  const dy = body.y - ARENA.y;
  const d = Math.hypot(dx, dy);
  const max = ARENA.radius - body.r;
  if (d > max) {
    body.x = ARENA.x + (dx / d) * max;
    body.y = ARENA.y + (dy / d) * max;
  }
}

/** Is the body's center inside the outer (fast) ring? @param {{x: number, y: number}} body */
export function isInRing(body) {
  return Math.hypot(body.x - ARENA.x, body.y - ARENA.y) >= ARENA.radius * ARENA.ringInner;
}

/**
 * Inner and outer radius of a zone.
 * @param {Zone} zone
 * @param {number} margin Keeps the item fully inside the arena.
 */
export function zoneRadii(zone, margin = 0) {
  if (zone === 'center') return { inner: 0, outer: ARENA.radius * ARENA.centerZone };
  return { inner: ARENA.radius * ARENA.ringInner, outer: ARENA.radius - margin };
}

/**
 * Uniform random point inside a zone.
 * @param {import('../core/rng.js').Rng} rng
 * @param {Zone} zone
 * @param {number} margin
 */
export function randomPointInZone(rng, zone, margin = 0) {
  const { inner, outer } = zoneRadii(zone, margin);
  // sqrt keeps the density uniform over the area.
  const d = Math.sqrt(rng.range(inner * inner, outer * outer));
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
