// Tests for the match stats: damage dealt and taken and kills, by round and in total.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ARENA, CRAB, CRAB_COLORS, MATCH, URCHINS } from '../source/src/config.js';
import { createRng } from '../source/src/core/rng.js';
import { botIntent, createBrain } from '../source/src/systems/bot.js';
import { ENEMY_KINDS } from '../source/src/systems/enemies.js';
import { createMatch, resumeCombat, stepMatch } from '../source/src/systems/match.js';
import { cleanStats, createStats, recordStats, startStatsRound, statsPeak, statsTotals } from '../source/src/systems/stats.js';
import { createUrchin } from '../source/src/systems/urchins.js';
import { isOver } from '../source/src/systems/world.js';
import { ENEMY_LOOKS } from '../source/src/ui/portraits.js';

const DT = 1 / 60;
const lineup = (/** @type {number} */ n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, color: CRAB_COLORS[i], bot: false }));
const hit = (/** @type {number} */ attacker, /** @type {number} */ victim, /** @type {number} */ damage) => ({ type: 'hit', attacker, victim, damage });
const near = (/** @type {number} */ a, /** @type {number} */ b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ~ ${b}`);

test('stats: hits, stings and kills count in the round under way, and the totals add them up', () => {
  const stats = createStats(3);
  recordStats(stats, [hit(0, 1, 10), hit(0, 2, 5), { type: 'pickup', crab: 0 }]);
  startStatsRound(stats);
  recordStats(stats, [hit(1, 0, 7), { type: 'urchin', enemy: 'urchin', crab: 0, damage: 40 }, { type: 'death', crab: 0, by: 1 }, { type: 'death', crab: 2, by: null, enemy: 'urchin' }]);
  assert.deepEqual(stats.rounds[0].map((l) => l.dealt), [15, 0, 0]);
  assert.deepEqual(stats.rounds[1].map((l) => l.taken), [47, 0, 0]);
  assert.deepEqual(statsTotals(stats).crabs, [
    { dealt: 15, taken: 47, kills: 0 },
    { dealt: 7, taken: 10, kills: 1 }, // the urchin's victim is nobody's kill
    { dealt: 0, taken: 5, kills: 0 }
  ]);
  assert.deepEqual(statsTotals(stats).enemies, { urchin: { dealt: 40, taken: 0, kills: 1 } });
  assert.deepEqual(stats.enemies.urchin?.map((l) => l.dealt), [0, 40], 'it came in the second round: nothing in the first');
  assert.equal(statsPeak(stats, 'dealt'), 40, 'the enemies are on the same scale');
  assert.equal(statsPeak(stats, 'taken'), 47);
  assert.equal(statsPeak(createStats(2), 'kills'), 0);
});

test('stats: a match to the end: all the damage dealt was taken, and every death has its kill', () => {
  const match = createMatch(lineup(4), [], 10, 1);
  const rng = createRng(3);
  const { crabs, pickups, urchins } = match.world;
  const brains = crabs.map(() => createBrain('hard'));
  for (let t = 0; t < 900 && !isOver(match.world); t += DT) {
    stepMatch(match, new Map(crabs.filter((c) => c.alive).map((c) => [c.id, botIntent(brains[c.id], c, crabs, pickups.items, DT, rng, urchins.items)])), DT, rng);
  }
  assert.ok(isOver(match.world));
  const { crabs: everyone, enemies } = statsTotals(match.stats);
  assert.ok(enemies.urchin, 'the urchins came');
  const totals = [...everyone, enemies.urchin];
  assert.equal(match.stats.enemies.urchin?.length, match.stats.rounds.length);
  const sum = (/** @type {'dealt' | 'taken' | 'kills'} */ metric) => totals.reduce((all, line) => all + line[metric], 0);
  near(sum('dealt'), sum('taken'));
  assert.ok(sum('dealt') >= CRAB.maxHp * 3);
  assert.equal(sum('kills'), 3);
  assert.equal(match.stats.rounds.length, Math.ceil(match.clock / 10 - 1e-6), 'without trials, a round each combat time');
});

test('stats: a sting counts what it took, and each combat after the cards is a new round', () => {
  const match = createMatch(lineup(2), ['aim'], 10, 1, false);
  const crab = match.world.crabs[1];
  Object.assign(crab, { x: ARENA.x, y: ARENA.y });
  match.world.urchins.items.push(Object.assign(createUrchin(1, crab.x, crab.y), { inside: true }));
  stepMatch(match, new Map(), DT, createRng(1));
  near(match.stats.rounds[0][1].taken, CRAB.maxHp * URCHINS.damage);
  near(match.stats.enemies.urchin?.[0].dealt ?? 0, CRAB.maxHp * URCHINS.damage);
  assert.equal(match.stats.rounds.length, 1);
  resumeCombat(match);
  assert.equal(match.stats.rounds.length, 2);
});

test('stats: an enemy that crabs can hurt', () => {
  const stats = createStats(2);
  recordStats(stats, [{ type: 'enemy-hit', enemy: 'urchin', attacker: 1, damage: 12 }]);
  assert.equal(stats.rounds[0][1].dealt, 12);
  assert.deepEqual(stats.enemies.urchin, [{ dealt: 0, taken: 12, kills: 0 }]);
});

test('every kind of enemy has a look and a name', () => {
  assert.deepEqual(Object.keys(ENEMY_LOOKS).sort(), [...ENEMY_KINDS].sort());
  const names = JSON.parse(readFileSync(new URL('../source/src/i18n/locales/en.json', import.meta.url), 'utf8'));
  for (const kind of ENEMY_KINDS) assert.ok(names[`enemy.${kind}`], kind);
});

test('stats from the network: missing ones are null, wrong values are zero', () => {
  assert.equal(cleanStats(undefined, 2), null);
  assert.equal(cleanStats({ rounds: [] }, 2), null);
  assert.deepEqual(cleanStats({ rounds: [[{ dealt: 4, taken: 'x', kills: -1 }], null] }, 2), {
    rounds: [
      [{ dealt: 4, taken: 0, kills: 0 }, { dealt: 0, taken: 0, kills: 0 }],
      [{ dealt: 0, taken: 0, kills: 0 }, { dealt: 0, taken: 0, kills: 0 }]
    ],
    enemies: {}
  });
  const enemies = { urchin: [{ dealt: 9, taken: 0, kills: 'x' }], nobody: [] };
  assert.deepEqual(cleanStats({ rounds: [[], []], enemies }, 0)?.enemies, { urchin: [{ dealt: 9, taken: 0, kills: 0 }, { dealt: 0, taken: 0, kills: 0 }] }, 'one line per round, and only known enemies');
  const sent = createStats(MATCH.maxCrabs);
  recordStats(sent, [hit(0, 1, 3.25), { type: 'enemy-spawn', enemy: 'urchin' }]);
  assert.deepEqual(cleanStats(JSON.parse(JSON.stringify(sent)), MATCH.maxCrabs), sent);
});
