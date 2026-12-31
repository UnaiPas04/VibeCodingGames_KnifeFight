// What every crab and every kind of enemy did in a match, round by round: damage dealt, damage taken
// and kills. Kept by the machine that runs the match (systems/match.js); online guests get it with
// the results. Pure logic.
// Damage is what really came off the health: after the shields, and never more than was left.

import { ENEMY_KINDS } from './enemies.js';

/** What is counted, in the order it is shown. */
export const METRICS = /** @type {const} */ (['dealt', 'taken', 'kills']);

/** @typedef {import('./enemies.js').EnemyKind} EnemyKind */
/** @typedef {typeof METRICS[number]} Metric */
/** @typedef {Record<Metric, number>} Line  What one crab, or all the enemies of a kind, did (in a round, or in all of them). */
/**
 * @typedef {object} Stats
 * @property {Line[][]} rounds By combat round, then by crab id.
 * @property {Partial<Record<EnemyKind, Line[]>>} enemies By kind, only the ones that came, then by combat round.
 */

/** @returns {Line} */
const emptyLine = () => ({ dealt: 0, taken: 0, kills: 0 });

/** With its first round started. @param {number} crabs How many. @returns {Stats} */
export const createStats = (crabs) => ({ rounds: [Array.from({ length: crabs }, emptyLine)], enemies: {} });

/** What happens from now on counts for a new round. @param {Stats} stats */
export function startStatsRound(stats) {
  stats.rounds.push(stats.rounds[0].map(emptyLine));
  for (const lines of Object.values(stats.enemies)) lines.push(emptyLine());
}

/** The line of an enemy in the round under way; the first time, with its rounds so far. @param {Stats} stats @param {EnemyKind} kind */
function enemyLine(stats, kind) {
  const lines = (stats.enemies[kind] ??= stats.rounds.map(emptyLine));
  return lines[lines.length - 1];
}

/**
 * Count what happened in a combat step, in the round under way (the enemies' events: systems/enemies.js).
 * @param {Stats} stats
 * @param {import('../entities/crab.js').GameEvent[]} events
 */
export function recordStats(stats, events) {
  const round = stats.rounds[stats.rounds.length - 1];
  for (const e of events) {
    const enemy = e.enemy ? enemyLine(stats, e.enemy) : null;
    if (e.type === 'hit') {
      round[e.attacker].dealt += e.damage;
      round[e.victim].taken += e.damage;
    } else if (e.type === 'death') {
      const killer = enemy ?? round[e.by];
      if (killer) killer.kills++;
    } else if (enemy && e.type === 'enemy-hit') {
      round[e.attacker].dealt += e.damage;
      enemy.taken += e.damage;
    } else if (enemy && e.damage) {
      enemy.dealt += e.damage;
      round[e.crab].taken += e.damage;
    }
  }
}

/** @param {Line[]} lines */
function sumLines(lines) {
  const total = emptyLine();
  for (const line of lines) for (const metric of METRICS) total[metric] += line[metric];
  return total;
}

/**
 * The whole match: by crab id, and by kind of enemy.
 * @param {Stats} stats
 * @returns {{crabs: Line[], enemies: Partial<Record<EnemyKind, Line>>}}
 */
export const statsTotals = (stats) => ({
  crabs: stats.rounds[0].map((_, id) => sumLines(stats.rounds.map((round) => round[id]))),
  enemies: Object.fromEntries(Object.entries(stats.enemies).map(([kind, lines]) => [kind, sumLines(lines)]))
});

/** The highest value of one crab, or one kind of enemy, in one round: the top of the chart. @param {Stats} stats @param {Metric} metric */
export const statsPeak = (stats, metric) => Math.max(0, ...[...stats.rounds, ...Object.values(stats.enemies)].flat().map((line) => line[metric]));

/**
 * Stats from the network: null if there are none (a host with an older version of the game), and
 * zero for anything that is not a valid amount. Unknown enemies are left out.
 * @param {any} data
 * @param {number} crabs How many are in the match.
 * @returns {Stats | null}
 */
export function cleanStats(data, crabs) {
  if (!Array.isArray(data?.rounds) || !data.rounds.length) return null;
  const amount = (/** @type {unknown} */ v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  const line = (/** @type {any} */ raw) => ({ dealt: amount(raw?.dealt), taken: amount(raw?.taken), kills: amount(raw?.kills) });
  const came = ENEMY_KINDS.filter((kind) => Array.isArray(data.enemies?.[kind]));
  return {
    rounds: data.rounds.map((/** @type {any} */ round) => Array.from({ length: crabs }, (_, id) => line(round?.[id]))),
    enemies: Object.fromEntries(came.map((kind) => [kind, data.rounds.map((/** @type {any} */ _, /** @type {number} */ i) => line(data.enemies[kind][i]))]))
  };
}
