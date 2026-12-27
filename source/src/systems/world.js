// Phase A combat world: crabs, pickups, sea urchins and the order of one simulation step. Pure logic.
// The play scene gives it intents (input or bots) and turns its events into sounds and effects.

import { ARENA, BOT_LEVELS, MATCH } from '../config.js';
import { createCrab, idleIntent, updateCrab } from '../entities/crab.js';
import { isInRing, keepInArena, spawnPoints } from './arena.js';
import { TIDE } from './tide.js';
import { moveUrchins, resolveKnifeHits, separateBodies } from './combat.js';
import { createPickups, updatePickups } from './pickups.js';
import { createUrchins, updateUrchins } from './urchins.js';

/**
 * Build a match from its lineup (systems/lineup.js). Crab ids are the lineup indexes, the same
 * on every machine of an online match.
 * @param {import('./lineup.js').Entry[]} lineup
 * @param {number} [urchinsFrom] World seconds the sea urchins start coming at (Infinity: never).
 */
export function createWorld(lineup, urchinsFrom = 0) {
  if (lineup.length < 1 || lineup.length > MATCH.maxCrabs) throw new Error(`createWorld: 1-${MATCH.maxCrabs} crabs, got ${lineup.length}`);
  const crabs = spawnPoints(lineup.length, ARENA.radius * MATCH.spawnRadius).map((p, i) =>
    createCrab({ id: i, name: lineup[i].name, color: lineup[i].color, x: p.x, y: p.y, aim: p.aim, bot: lineup[i].bot, armed: isArmed(lineup[i]) })
  );
  return {
    crabs,
    pickups: createPickups(),
    urchins: createUrchins(urchinsFrom),
    time: 0,
    tide: TIDE, // the tutorial's videos use their own
    /** @type {number[]} Crab ids in the order they died. */
    deaths: []
  };
}

/** @typedef {ReturnType<typeof createWorld>} World */

/** People always carry a knife; bots unless their level is a knifeless practice one. @param {import('./lineup.js').Entry} entry */
const isArmed = (entry) => !entry.bot || !entry.level || BOT_LEVELS[entry.level].armed;

/**
 * Advance the world by one fixed step.
 * @param {World} world
 * @param {Map<number, import('../entities/crab.js').Intent>} intents By crab id; crabs without one stay idle.
 * @param {number} dt
 * @param {import('../core/rng.js').Rng} rng
 * @returns {import('../entities/crab.js').GameEvent[]}
 */
export function stepWorld(world, intents, dt, rng) {
  /** @type {import('../entities/crab.js').GameEvent[]} */
  const events = [];
  for (const crab of world.crabs) {
    crab.inRing = isInRing(crab, world.time, world.tide);
    updateCrab(crab, intents.get(crab.id) ?? { ...idleIntent(), aim: crab.aim }, dt, events);
  }
  separateBodies(world.crabs);
  for (const crab of world.crabs) keepInArena(crab, dt);
  resolveKnifeHits(world.crabs, events);
  moveUrchins(world.crabs, world.urchins.items);
  updateUrchins(world.urchins, world.crabs, dt, rng, events, world.time, world.tide);
  for (const e of events) if (e.type === 'death') world.deaths.push(e.crab);
  updatePickups(world.pickups, world.crabs, dt, rng, events, world.time, world.tide);
  world.time += dt;
  return events;
}

/**
 * Final placing: living crabs first, then the dead from the last to die to the first.
 * @param {World} world
 * @returns {{id: number, name: string, color: string, alive: boolean}[]}
 */
export function ranking(world) {
  const order = [...aliveCrabs(world).map((c) => c.id), ...[...world.deaths].reverse()];
  return order.map((id) => {
    const c = world.crabs[id];
    return { id, name: c.name, color: c.color, alive: c.alive };
  });
}


/** Living crabs. @param {World} world */
export const aliveCrabs = (world) => world.crabs.filter((c) => c.alive);

/** The match is over when at most one crab is alive. @param {World} world */
export const isOver = (world) => aliveCrabs(world).length <= 1;
