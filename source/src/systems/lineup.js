// Match lineup: the people and bots that will fight, with unique colors and the lobby limit.
// People pick their palette color (no two alike); bots are all grey and named "Bot N".
// Pure functions over plain data, shared by the room lobby (online) and the local shortcut.

import { CRAB, CRAB_COLORS, MATCH } from '../config.js';
import { BOT_LEVEL_NAMES } from './bot.js';

/** @typedef {import('./bot.js').BotLevel} BotLevel */
/** @typedef {{id: string, name: string, color: string}} Human  A person in the room. */
/** @typedef {{id: string, name: string, level: BotLevel}} Bot  A bot added by the host (grey, fixed name). */
/** @typedef {{id: string, name: string, color: string, bot: boolean, level?: BotLevel}} Entry  One crab of the match. */

/**
 * First palette color nobody uses, or the first color if all are taken.
 * @param {Iterable<string>} used
 */
export function firstFreeColor(used) {
  const taken = new Set(used);
  return CRAB_COLORS.find((c) => !taken.has(c)) ?? CRAB_COLORS[0];
}

/**
 * The color a person should switch to, or null if theirs is fine. People keep their color in
 * room order: a later person with a repeated (or unknown) color moves to a free one.
 * @param {Human[]} humans In room order.
 * @param {string} id The person to check.
 */
export function humanColorFix(humans, id) {
  const index = humans.findIndex((h) => h.id === id);
  if (index < 0) return null;
  const me = humans[index];
  const earlier = humans.slice(0, index).map((h) => h.color);
  if (CRAB_COLORS.includes(me.color) && !earlier.includes(me.color)) return null;
  return firstFreeColor(humans.filter((h) => h.id !== id).map((h) => h.color));
}

/**
 * A name nobody in `taken` has: the name itself, or the name with the first free number
 * ("Player" -> "Player 2", "Player 2" -> "Player 3"), cut to the name limit.
 * @param {string} name
 * @param {string[]} taken
 */
export function freeName(name, taken) {
  if (!taken.includes(name)) return name;
  const base = name.replace(/ \d+$/, '');
  for (let n = 2; ; n++) {
    const suffix = ` ${n}`;
    const candidate = base.slice(0, MATCH.nameLength - suffix.length) + suffix;
    if (!taken.includes(candidate)) return candidate;
  }
}

/**
 * The name a person should switch to, or null if theirs is fine. Like colors, people keep their
 * name in room order: a later person with a repeated name gets the next free number.
 * @param {Human[]} humans
 * @param {string} id
 * @returns {string | null}
 */
export function humanNameFix(humans, id) {
  const index = humans.findIndex((h) => h.id === id);
  if (index < 0) return null;
  const me = humans[index];
  if (!humans.slice(0, index).some((h) => h.name === me.name)) return null;
  return freeName(me.name, humans.filter((h) => h.id !== id).map((h) => h.name));
}

/**
 * Colors other people already took: the palette shows them crossed out for this person.
 * @param {Human[]} humans
 * @param {string} id
 */
export const takenColors = (humans, id) => humans.filter((h) => h.id !== id).map((h) => h.color);

/**
 * Can this person switch to that color? Only palette colors nobody else has.
 * @param {Human[]} humans
 * @param {string} id
 * @param {string} color
 */
export const canPickColor = (humans, id, color) => CRAB_COLORS.includes(color) && !takenColors(humans, id).includes(color);

/**
 * Bots that fit the lobby limit (people come first: extra bots are dropped).
 * @param {Human[]} humans
 * @param {Bot[]} bots
 * @returns {Bot[]}
 */
export function fixBots(humans, bots) {
  return bots.slice(0, Math.max(0, MATCH.maxCrabs - humans.length));
}

/**
 * Add a bot if there is room. Its id is unique among the bots.
 * @param {Human[]} humans
 * @param {Bot[]} bots
 * @param {(n: number) => string} nameFor Default name for the n-th bot (translated by the caller).
 * @param {BotLevel} [level]
 * @returns {Bot[]}
 */
export function addBot(humans, bots, nameFor, level = /** @type {BotLevel} */ (MATCH.botLevel)) {
  if (humans.length + bots.length >= MATCH.maxCrabs) return bots;
  let n = 1;
  while (bots.some((b) => b.id === `bot-${n}`)) n++;
  return [...bots, { id: `bot-${n}`, name: nameFor(n), level }];
}

/**
 * Change one bot's difficulty (the only thing a bot lets you change). Unknown levels are ignored.
 * @param {Bot[]} bots
 * @param {string} id
 * @param {BotLevel} level
 * @returns {Bot[]}
 */
export function setBotLevel(bots, id, level) {
  return BOT_LEVEL_NAMES.includes(level) ? bots.map((b) => (b.id === id ? { ...b, level } : b)) : bots;
}

/**
 * Same level for every bot.
 * @param {Bot[]} bots
 * @param {BotLevel} level
 */
export function setAllBotLevels(bots, level) {
  return BOT_LEVEL_NAMES.includes(level) ? bots.map((b) => ({ ...b, level })) : bots;
}

/** @param {Bot[]} bots @param {string} id */
export const removeBot = (bots, id) => bots.filter((b) => b.id !== id);

/**
 * Why the host cannot start the match yet, or null when it can: alone in the room (no other
 * person and no bot), or guests that are not ready (named, in room order).
 * @param {{id: string, name: string, ready?: boolean}[]} people Everyone in the room, host included.
 * @param {string} hostId
 * @param {number} botCount
 * @returns {{code: 'alone'} | {code: 'not-ready', names: string[]} | null}
 */
export function startProblem(people, hostId, botCount) {
  if (people.length + botCount < 2) return { code: 'alone' };
  const names = people.filter((p) => p.id !== hostId && !p.ready).map((p) => p.name);
  return names.length ? { code: 'not-ready', names } : null;
}

/**
 * Clean a person's or a bot's name: trimmed, at most MATCH.nameLength characters.
 * @param {unknown} name
 * @param {string} fallback
 */
export function cleanName(name, fallback) {
  const text = typeof name === 'string' ? name.trim().slice(0, MATCH.nameLength) : '';
  return text || fallback;
}

/**
 * The crabs of a match, people first (room order), then bots.
 * @param {Human[]} humans
 * @param {Bot[]} bots
 * @returns {Entry[]}
 */
export function buildLineup(humans, bots) {
  return [
    ...humans.map((h) => ({ id: h.id, name: h.name, color: h.color, bot: false })),
    ...fixBots(humans, bots).map((b) => ({ id: b.id, name: b.name, color: CRAB.botColor, bot: true, level: b.level }))
  ];
}

/**
 * Lineup for a local practice match: the player plus `count` bots of one level.
 * @param {string} playerName
 * @param {number} count
 * @param {BotLevel} level
 * @param {(n: number) => string} nameFor
 */
export function practiceLineup(playerName, count, level, nameFor) {
  const humans = [{ id: 'you', name: playerName, color: CRAB_COLORS[0] }];
  /** @type {Bot[]} */ let bots = [];
  for (let i = 0; i < count; i++) bots = addBot(humans, bots, nameFor, level);
  return buildLineup(humans, bots);
}
