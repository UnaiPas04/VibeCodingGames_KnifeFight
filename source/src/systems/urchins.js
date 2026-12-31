// Sea urchins: they come out of the arena's wall, anywhere around it, and swim after the
// nearest crab; on the sand they only crawl to the center, very slowly. Nothing hurts them: a slash pushes them and a stab lifts them (systems/combat.js). Touching a crab, they sting it and die.
// The more cards the crabs have, the more often they come (URCHINS in config.js). Pure logic.

import { ARENA, CRAB, URCHINS } from '../config.js';
import { damageCrab, movePushed, stunCrab } from '../entities/crab.js';
import { isInRing, keepInArena } from './arena.js';
import { separateBodies } from './combat.js';

/** Whether urchins come, from the network or storage: yes unless it says no. @param {unknown} value */
export const cleanUrchinsOn = (value) => value !== false;

/** A combat round from the network or storage: one of URCHINS.fromRounds, else the default. @param {unknown} value */
export const cleanUrchinRound = (value) => (URCHINS.fromRounds.includes(Number(value)) ? Number(value) : URCHINS.fromRound);

/** @param {number} [from] World seconds they start coming at (Infinity: never). */
export function createUrchins(from = 0) {
  return {
    /** @type {Urchin[]} */
    items: [],
    from,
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

/** Units per second: the water speeds them up by the same share as a crab; on the sand they barely move. @param {boolean} inWater */
export const urchinSpeed = (inWater) => URCHINS.speed * (inWater ? 1 + ARENA.ringSpeedBonus : URCHINS.sandSpeed);

/**
 * @param {Urchins} state
 * @param {import('../entities/crab.js').Crab[]} crabs
 * @param {number} dt
 * @param {import('../core/rng.js').Rng} rng
 * @param {import('../entities/crab.js').GameEvent[]} events Output: 'urchin' (a sting), 'death' and 'enemy-spawn' events.
 * @param {number} time World seconds (where the shore is).
 * @param {import('./tide.js').Tide} [tide]
 */
export function updateUrchins(state, crabs, dt, rng, events, time, tide) {
  const living = crabs.filter((c) => c.alive);
  if (time >= state.from) state.due -= urchinRate(crabs) * dt;
  if (state.due <= 0) {
    state.due += rng.range(1 - URCHINS.random, 1 + URCHINS.random); // 1 on average
    if (state.items.length < URCHINS.max) {
      spawn(state, rng);
      events.push({ type: 'enemy-spawn', enemy: 'urchin' });
    }
  }

  followUrchins(state.items, living, dt, time, tide);
  for (const u of state.items) {
    if (!u.inside) continue;
    const crab = u.stun > 0 ? undefined : living.find((c) => c.alive && c.stun <= 0 && c.stingSafe <= 0 && Math.hypot(c.x - u.x, c.y - u.y) < c.r + u.r);
    if (crab) sting(u, crab, events);
  }
  state.items = state.items.filter((u) => u.alive);
}

/**
 * Move the urchins one step, by rules without any chance: online guests run it too, so the host
 * only sends them now and then.
 * @param {Urchin[]} urchins
 * @param {import('../entities/crab.js').Crab[]} living
 * @param {number} dt
 * @param {number} time World seconds (where the shore is).
 * @param {import('./tide.js').Tide} [tide]
 */
export function followUrchins(urchins, living, dt, time, tide) {
  for (const u of urchins) {
    u.stun = Math.max(0, u.stun - dt);
    if (!u.inside) comeIn(u, dt);
    else if (!u.push && u.stun <= 0) walk(u, living, isInRing(u, time, tide), dt);
    movePushed(u, dt);
  }
  separateBodies(urchins);
  for (const u of urchins) if (u.inside) keepInArena(u);
}

/** Straight out of the wall, towards the center, until all of it is in the arena. @param {Urchin} u @param {number} dt */
function comeIn(u, dt) {
  const dx = ARENA.x - u.x;
  const dy = ARENA.y - u.y;
  const d = Math.hypot(dx, dy);
  const left = d - (ARENA.radius - u.r);
  const step = Math.min(urchinSpeed(true) * dt, Math.max(left, 0));
  if (d > 0) {
    u.x += (dx / d) * step;
    u.y += (dy / d) * step;
  }
  u.inside = left - step <= 0;
}

/**
 * In the water, after the nearest crab; on the sand, to the center of the arena.
 * @param {Urchin} u
 * @param {import('../entities/crab.js').Crab[]} living
 * @param {boolean} inWater
 * @param {number} dt
 */
function walk(u, living, inWater, dt) {
  const distance = (/** @type {{x: number, y: number}} */ p) => Math.hypot(p.x - u.x, p.y - u.y);
  /** @type {{x: number, y: number} | null} */
  let to = inWater ? null : ARENA;
  if (inWater) for (const c of living) if (!to || distance(c) < distance(to)) to = c;
  if (!to) return;
  const d = distance(to);
  if (d === 0) return;
  const step = Math.min(urchinSpeed(inWater) * dt, d) / d;
  u.x += (to.x - u.x) * step;
  u.y += (to.y - u.y) * step;
}

/** @param {Urchin} u @param {import('../entities/crab.js').Crab} crab @param {import('../entities/crab.js').GameEvent[]} events */
function sting(u, crab, events) {
  u.alive = false;
  const damage = damageCrab(crab, CRAB.maxHp * URCHINS.damage);
  events.push({ type: 'urchin', enemy: 'urchin', crab: crab.id, damage, x: u.x, y: u.y });
  if (!crab.alive) {
    events.push({ type: 'death', crab: crab.id, by: null, enemy: 'urchin' });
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
