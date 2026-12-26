// Pickups: heals and furies drop on the island, away from the shore, and are lost when the tide
// reaches them. Pure logic.

import { PICKUPS } from '../config.js';
import { healCrab } from '../entities/crab.js';
import { isInRing, randomPointWithin, shoreRadius } from './arena.js';

/** @typedef {'heal' | 'fury'} PickupKind */
/** @typedef {{id: number, kind: PickupKind, x: number, y: number, r: number}} Pickup */

export function createPickups() {
  return {
    /** @type {Pickup[]} */
    items: [],
    timer: PICKUPS.every,
    nextId: 1
  };
}

/** @typedef {ReturnType<typeof createPickups>} Pickups */

/**
 * Drop a new item when the timer runs out, take away the ones the water reached, then let living
 * crabs collect the rest (heals only if they are hurt).
 * @param {Pickups} state
 * @param {import('../entities/crab.js').Crab[]} crabs
 * @param {number} dt
 * @param {import('../core/rng.js').Rng} rng
 * @param {import('../entities/crab.js').GameEvent[]} events Output: 'pickup' events.
 * @param {number} time World seconds (where the shore is).
 * @param {import('./tide.js').Tide} [tide]
 */
export function updatePickups(state, crabs, dt, rng, events, time, tide) {
  state.items = state.items.filter((p) => !isInRing(p, time, tide));
  state.timer -= dt;
  if (state.timer <= 0) {
    state.timer += PICKUPS.every;
    if (state.items.length < PICKUPS.max) spawn(state, rng.chance(PICKUPS.furyChance) ? 'fury' : 'heal', rng, shoreRadius(time, tide) * PICKUPS.dropZone);
  }

  for (const crab of crabs) {
    if (!crab.alive) continue;
    state.items = state.items.filter((p) => {
      const r = p.r + crab.r;
      if ((p.x - crab.x) ** 2 + (p.y - crab.y) ** 2 >= r * r || !canUse(crab, p.kind)) return true;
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
 * @param {number} radius How far from the center it may drop.
 */
function spawn(state, kind, rng, radius) {
  const at = randomPointWithin(rng, radius);
  state.items.push({ id: state.nextId++, kind, x: at.x, y: at.y, r: PICKUPS.radius });
}

/** A crab with full health leaves the heals on the sand. @param {import('../entities/crab.js').Crab} crab @param {PickupKind} kind */
const canUse = (crab, kind) => kind !== 'heal' || crab.hp < crab.maxHp;

/**
 * @param {import('../entities/crab.js').Crab} crab
 * @param {PickupKind} kind
 */
export function applyPickup(crab, kind) {
  if (kind === 'heal') healCrab(crab, crab.maxHp * PICKUPS.heal.amount);
  else crab.fury = PICKUPS.fury.duration;
}
