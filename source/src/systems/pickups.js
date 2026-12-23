// Pickups: heals and furies drop in the center of the arena. Pure logic.

import { PICKUPS } from '../config.js';
import { healCrab } from '../entities/crab.js';
import { randomPointInZone } from './arena.js';

/** @typedef {'heal' | 'fury'} PickupKind */
/** @typedef {{id: number, kind: PickupKind, x: number, y: number, r: number}} Pickup */

export function createPickups() {
  return {
    /** @type {Pickup[]} */
    items: [],
    centerTimer: PICKUPS.centerEvery,
    nextId: 1
  };
}

/** @typedef {ReturnType<typeof createPickups>} Pickups */

/**
 * Spawn new items when their timers run out, then let living crabs collect them.
 * @param {Pickups} state
 * @param {import('../entities/crab.js').Crab[]} crabs
 * @param {number} dt
 * @param {import('../core/rng.js').Rng} rng
 * @param {import('../entities/crab.js').GameEvent[]} events Output: 'pickup' events.
 */
export function updatePickups(state, crabs, dt, rng, events) {
  state.centerTimer -= dt;
  if (state.centerTimer <= 0) {
    state.centerTimer += PICKUPS.centerEvery;
    if (state.items.length < PICKUPS.centerMax) spawn(state, rng.chance(PICKUPS.furyChance) ? 'fury' : 'heal', rng);
  }

  for (const crab of crabs) {
    if (!crab.alive) continue;
    state.items = state.items.filter((p) => {
      const r = p.r + crab.r;
      if ((p.x - crab.x) ** 2 + (p.y - crab.y) ** 2 >= r * r) return true;
      applyPickup(crab, p.kind);
      events.push({ type: 'pickup', crab: crab.id, kind: p.kind, x: p.x, y: p.y });
      return false;
    });
  }
}

/**
 * @param {Pickups} state
 * @param {PickupKind} kind
 * @param {import('../core/rng.js').Rng} rng
 */
function spawn(state, kind, rng) {
  const at = randomPointInZone(rng, 'center', PICKUPS.radius);
  state.items.push({ id: state.nextId++, kind, x: at.x, y: at.y, r: PICKUPS.radius });
}

/**
 * @param {import('../entities/crab.js').Crab} crab
 * @param {PickupKind} kind
 */
export function applyPickup(crab, kind) {
  if (kind === 'heal') healCrab(crab, crab.maxHp * PICKUPS.heal.amount);
  else crab.fury = PICKUPS.fury.duration;
}
