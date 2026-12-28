// What the piles of cards have: there is one per group, with some copies of each card (a kind with a
// number of items), and a chance for each pile of giving the next card. Made with the card preview
// (npm run cards) and saved in assets/data/cards.json. How they are dealt: systems/cards.js. Pure functions.

import pilesData from '../../assets/data/cards.json' with { type: 'json' };
import { CARDS } from '../config.js';
import { TENTHS } from '../core/percentages.js';

/**
 * groups: chance of each group's pile, percentages with one decimal that add up to 100.
 * copies: how many cards of each kind there are in its pile, by number of items ({2: 1, 3: 4}).
 * @typedef {{groups: Record<string, number>, copies: Record<string, Record<string, number>>}} PileSetup
 */

/** Every number of items a card can have. @param {string} kind @returns {number[]} */
export function countsOf(kind) {
  const { max, min } = CARDS.kinds[/** @type {keyof typeof CARDS.kinds} */ (kind)];
  return Array.from({ length: max - min + 1 }, (_, i) => min + i);
}

/** The keys must be exactly these. @param {any} value @param {string[]} keys @param {string} where */
function checkKeys(value, keys, where) {
  if (!value || typeof value !== 'object') throw new Error(`card piles: "${where}" is missing`);
  const wrong = keys.find((k) => !Object.hasOwn(value, k)) ?? Object.keys(value).find((k) => !keys.includes(k));
  if (wrong) throw new Error(`card piles: "${wrong}" is ${keys.includes(wrong) ? 'missing from' : 'unknown in'} ${where}`);
}

/** Every card of a group's pile, copies included, in order. @param {PileSetup} setup @param {string} group @returns {{kind: string, count: number}[]} */
export const fullPile = (setup, group) =>
  Object.entries(CARDS.kinds)
    .filter(([, k]) => k.group === group)
    .flatMap(([kind]) => countsOf(kind).flatMap((count) => Array.from({ length: setup.copies[kind][count] }, () => ({ kind, count }))));

/** Check piles from a file or the editor; throws a clear message if they are not valid. @param {any} data @returns {PileSetup} */
export function normalizePiles(data) {
  const groups = Object.keys(CARDS.groups);
  const kinds = Object.keys(CARDS.kinds);
  checkKeys(data?.groups, groups, 'groups');
  checkKeys(data?.copies, kinds, 'copies');
  /** @type {PileSetup} */
  const setup = { groups: {}, copies: {} };
  for (const group of groups) {
    const chance = data.groups[group];
    if (typeof chance !== 'number' || !(chance >= 0 && chance <= 100)) throw new Error(`card piles: ${group} needs a percentage from 0 to 100`);
    setup.groups[group] = Math.round(chance * TENTHS) / TENTHS;
  }
  const total = Object.values(setup.groups).reduce((sum, v) => sum + Math.round(v * TENTHS), 0) / TENTHS;
  if (total !== 100) throw new Error(`card piles: the groups add up to ${total}%, not 100%`);
  for (const kind of kinds) {
    checkKeys(data.copies[kind], countsOf(kind).map(String), kind);
    for (const [count, copies] of Object.entries(data.copies[kind])) {
      if (!Number.isInteger(copies) || copies < 0 || copies > CARDS.maxCopies) throw new Error(`card piles: the copies of ${kind} with ${count} must be a whole number from 0 to ${CARDS.maxCopies}`);
    }
    setup.copies[kind] = { ...data.copies[kind] };
  }
  const empty = groups.find((g) => setup.groups[g] > 0 && !fullPile(setup, g).length);
  if (empty) throw new Error(`card piles: the ${empty} pile has no cards, but a ${setup.groups[empty]}% chance`);
  return setup;
}

/** The text of the file: one card per line. @param {PileSetup} setup */
export function formatPiles({ groups, copies }) {
  const list = (/** @type {Record<string, number>} */ o) => `{ ${Object.entries(o).map(([k, v]) => `"${k}": ${v}`).join(', ')} }`;
  const lines = Object.entries(copies).map(([kind, byCount]) => `    "${kind}": ${list(byCount)}`);
  return `{\n  "groups": ${list(groups)},\n  "copies": {\n${lines.join(',\n')}\n  }\n}\n`;
}

/** The piles of every match (checked at load: a broken file fails right away, clearly). */
export const CARD_PILES = normalizePiles(pilesData);
