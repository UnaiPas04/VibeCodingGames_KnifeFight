// Sea urchins: they come out of the arena's wall, anywhere around it, and go for the nearest crab, faster in the
// water than on the sand. Nothing hurts them: a slash
// pushes them and a stab lifts them (systems/combat.js). Touching a crab, they sting it and die.
// The more cards the crabs have, the more often they come (URCHINS in config.js). Pure logic.

import { ARENA, CRAB, URCHINS } from '../config.js';
import { damageCrab, movePushed, stunCrab } from '../entities/crab.js';
import { isInRing, keepInArena } from './arena.js';
import { separateBodies } from './combat.js';

export function createUrchins() {
  return {
    /** @type {Urchin[]} */
    items: [],
    due: URCHINS.first, // urchins left to wait for: goes down at urchinRate; at 0 one comes (Infinity: none ever)
    nextId: 1
  };
}

/** @typedef {ReturnType<typeof createUrchins>} Urchins */

/** @param {number} id @param {number} x @param {number} y */
export const createUrchin = (id, x, y) => ({
  id,
  x,
  y,
  r: URCHINS.radius,
  alive: true,
  inside: false, // all of it is out of the wall: until then it only walks in, and nothing touches it
  stun: 0, // lifted off the ground while > 0, like a crab
  stunTotal: 0,
  /** @type {import('../entities/crab.js').Push | null} */
  push: null
});

/** @typedef {ReturnType<typeof createUrchin>} Urchin */

/**
 * Urchins per second: a base rate that grows in a straight line with the cards of all the living
 * crabs together (more players, more urchins).
 * @param {import('../entities/crab.js').Crab[]} crabs
 */
export function urchinRate(crabs) {
  const cards = crabs.reduce((sum, c) => sum + (c.alive ? c.cards : 0), 0);
  return (1 + URCHINS.perCard * cards) / URCHINS.every;
}

/**
 * @param {Urchins} state
 * @param {import('../entities/crab.js').Crab[]} crabs
 * @param {number} dt
 * @param {import('../core/rng.js').Rng} rng
 * @param {import('../entities/crab.js').GameEvent[]} events Output: 'urchin' (a sting) and 'death' events.
 * @param {number} time World seconds (where the shore is).
 * @param {import('./tide.js').Tide} [tide]
 */
export function updateUrchins(state, crabs, dt, rng, events, time, tide) {
  const living = crabs.filter((c) => c.alive);
  state.due -= urchinRate(crabs) * dt;
  if (state.due <= 0) {
    state.due += rng.range(1 - URCHINS.random, 1 + URCHINS.random); // 1 on average
    if (state.items.length < URCHINS.max) spawn(state, rng);
  }

  for (const u of state.items) {
    u.stun = Math.max(0, u.stun - dt);
    if (!u.inside) comeIn(u, dt);
    else if (!u.push && u.stun <= 0) crawl(u, living, (isInRing(u, time, tide) ? URCHINS.waterSpeed : URCHINS.speed) * dt);
    movePushed(u, dt);
  }
  separateBodies(state.items);
  for (const u of state.items) {
    if (!u.inside) continue;
    keepInArena(u);
    const crab = u.stun > 0 ? undefined : living.find((c) => c.alive && c.stun <= 0 && c.stingSafe <= 0 && Math.hypot(c.x - u.x, c.y - u.y) < c.r + u.r);
    if (crab) sting(u, crab, events);
  }
  state.items = state.items.filter((u) => u.alive);
}

/** Straight out of the wall, towards the center, until all of it is in the arena. @param {Urchin} u @param {number} dt */
function comeIn(u, dt) {
  const dx = ARENA.x - u.x;
  const dy = ARENA.y - u.y;
  const d = Math.hypot(dx, dy);
  const left = d - (ARENA.radius - u.r);
  const step = Math.min(URCHINS.waterSpeed * dt, Math.max(left, 0));
  if (d > 0) {
    u.x += (dx / d) * step;
    u.y += (dy / d) * step;
  }
  u.inside = left - step <= 0;
}

/** Towards the nearest crab. @param {Urchin} u @param {import('../entities/crab.js').Crab[]} living @param {number} distance */
function crawl(u, living, distance) {
  let best = Infinity;
  let dx = 0;
  let dy = 0;
  for (const c of living) {
    const d = Math.hypot(c.x - u.x, c.y - u.y);
    if (d >= best) continue;
    best = d;
    dx = c.x - u.x;
    dy = c.y - u.y;
  }
  if (!Number.isFinite(best) || best === 0) return;
  const step = Math.min(distance, best) / best;
  u.x += dx * step;
  u.y += dy * step;
}

/** @param {Urchin} u @param {import('../entities/crab.js').Crab} crab @param {import('../entities/crab.js').GameEvent[]} events */
function sting(u, crab, events) {
  u.alive = false;
  damageCrab(crab, CRAB.maxHp * URCHINS.damage);
  events.push({ type: 'urchin', crab: crab.id, x: u.x, y: u.y });
  if (!crab.alive) {
    events.push({ type: 'death', crab: crab.id, by: null });
    return;
  }
  stunCrab(crab, URCHINS.stun);
  crab.stingSafe = URCHINS.stun + URCHINS.safeTime;
}

/**
 * An urchin about to come out of the wall, still hidden behind it.
 * @param {number} id
 * @param {number} angle Where around the arena (radians).
 */
export function urchinAtWall(id, angle) {
  const d = ARENA.radius + URCHINS.radius;
  return createUrchin(id, ARENA.x + Math.cos(angle) * d, ARENA.y + Math.sin(angle) * d);
}

/** Anywhere around the wall, every point as likely. @param {Urchins} state @param {import('../core/rng.js').Rng} rng */
const spawn = (state, rng) => void state.items.push(urchinAtWall(state.nextId++, rng.range(0, Math.PI * 2)));
