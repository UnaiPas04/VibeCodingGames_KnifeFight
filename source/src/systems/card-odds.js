// How likely each card is: chances of the groups, of each card inside its group, and how many times
// a card may come in one deal. Made with the card preview (npm run cards) and saved in
// assets/data/cards.json. Pure functions.

import oddsData from '../../assets/data/cards.json' with { type: 'json' };
import { CARDS } from '../config.js';
import { TENTHS } from '../core/percentages.js';

/**
 * Percentages with one decimal: the groups add up to 100, and so do the cards of each group.
 * max: most times the card comes in one deal, whatever its number of items; null: no limit.
 * maxByCount: most times it comes with each number of items ({3: 1}: once at most with 3); the
 * numbers that are not there have no limit of their own.
 * @typedef {{chance: number, max: number | null, maxByCount: Record<string, number>}} CardOdd
 * @typedef {{groups: Record<string, number>, cards: Record<string, CardOdd>}} CardOdds
 */

/** @param {any} value @param {string} where @returns {number} */
function percent(value, where) {
  if (typeof value !== 'number' || !(value >= 0 && value <= 100)) throw new Error(`card odds: ${where} needs a percentage from 0 to 100`);
  return Math.round(value * TENTHS) / TENTHS;
}

/** @param {number[]} values @param {string} where */
function checkTotal(values, where) {
  const total = values.reduce((sum, v) => sum + Math.round(v * TENTHS), 0) / TENTHS;
  if (total !== 100) throw new Error(`card odds: ${where} add up to ${total}%, not 100%`);
}

/** The keys must be exactly these. @param {any} value @param {string[]} keys @param {string} where */
function checkKeys(value, keys, where) {
  if (!value || typeof value !== 'object') throw new Error(`card odds: "${where}" is missing`);
  const wrong = keys.find((k) => !Object.hasOwn(value, k)) ?? Object.keys(value).find((k) => !keys.includes(k));
  if (wrong) throw new Error(`card odds: "${wrong}" is ${keys.includes(wrong) ? 'missing from' : 'unknown in'} ${where}`);
}

const isMax = (/** @type {unknown} */ v) => Number.isInteger(v) && Number(v) >= 1;

/** Every number of items a card can have. @param {string} kind @returns {number[]} */
export function countsOf(kind) {
  const { max, min } = CARDS.kinds[/** @type {keyof typeof CARDS.kinds} */ (kind)];
  return Array.from({ length: max - min + 1 }, (_, i) => min + i);
}

/** Most cards of a kind in one deal, with both maximums counted (Infinity: no limit). @param {CardOdds} odds @param {string} kind */
export function mostOf(odds, kind) {
  const { max, maxByCount } = odds.cards[kind];
  return Math.min(max ?? Infinity, countsOf(kind).reduce((sum, n) => sum + (maxByCount[n] ?? Infinity), 0));
}

/** Check odds from a file or the editor; throws a clear message if they are not valid. @param {any} data @returns {CardOdds} */
export function normalizeCardOdds(data) {
  const kinds = Object.entries(CARDS.kinds);
  const groups = Object.keys(CARDS.groups);
  checkKeys(data?.groups, groups, 'groups');
  checkKeys(data?.cards, Object.keys(CARDS.kinds), 'cards');
  /** @type {CardOdds} */
  const odds = { groups: {}, cards: {} };
  for (const group of groups) odds.groups[group] = percent(data.groups[group], group);
  for (const [kind] of kinds) {
    const { max, maxByCount = {} } = data.cards[kind] ?? {};
    if (max !== null && !isMax(max)) throw new Error(`card odds: the max of ${kind} must be a whole number from 1, or null for no limit`);
    for (const [count, most] of Object.entries(maxByCount)) {
      if (!countsOf(kind).includes(Number(count))) throw new Error(`card odds: ${kind} never has ${count} items`);
      if (!isMax(most)) throw new Error(`card odds: the max of ${kind} with ${count} items must be a whole number from 1`);
    }
    odds.cards[kind] = { chance: percent(data.cards[kind].chance, kind), max, maxByCount: { ...maxByCount } };
  }
  checkTotal(Object.values(odds.groups), 'the groups');
  for (const group of groups) checkTotal(kinds.filter(([, k]) => k.group === group).map(([kind]) => odds.cards[kind].chance), `the ${group} cards`);
  return odds;
}

/** The text of the file: one card per line. @param {CardOdds} odds */
export function formatCardOdds({ groups, cards }) {
  const list = (/** @type {Record<string, number>} */ o) => (Object.keys(o).length ? `{ ${Object.entries(o).map(([k, v]) => `"${k}": ${v}`).join(', ')} }` : '{}');
  const lines = Object.entries(cards).map(([kind, { chance, max, maxByCount }]) => `    "${kind}": { "chance": ${chance}, "max": ${max}, "maxByCount": ${list(maxByCount)} }`);
  return `{\n  "groups": ${list(groups)},\n  "cards": {\n${lines.join(',\n')}\n  }\n}\n`;
}

/** The odds of every match (checked at load: a broken file fails right away, clearly). */
export const CARD_ODDS = normalizeCardOdds(oddsData);
