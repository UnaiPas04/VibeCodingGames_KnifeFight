// Tests for the match lineup: unique people colors, grey bots, the lobby limit.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CRAB, CRAB_COLORS, MATCH } from '../source/src/config.js';
import {
  addBot,
  buildLineup,
  canPickColor,
  cleanName,
  fixBots,
  freeName,
  humanColorFix,
  humanNameFix,
  practiceLineup,
  removeBot,
  setAllBotLevels,
  setBotLevel,
  startProblem,
  takenColors
} from '../source/src/systems/lineup.js';

const name = (/** @type {number} */ n) => `Bot ${n}`;
const [A, B] = CRAB_COLORS;

test('a person who joins with a taken color moves to a free one; the earlier one keeps it', () => {
  const humans = [
    { id: 'host', name: 'Ana', color: A },
    { id: 'guest', name: 'Bo', color: A }
  ];
  assert.equal(humanColorFix(humans, 'host'), null);
  assert.equal(humanColorFix(humans, 'guest'), B);
  assert.equal(humanColorFix([{ id: 'x', name: 'X', color: '#123456' }], 'x'), A, 'unknown colors are replaced');
});

test("nobody can pick another person's color; their own and free ones are fine", () => {
  const humans = [
    { id: 'a', name: 'Ana', color: A },
    { id: 'b', name: 'Bo', color: B }
  ];
  assert.deepEqual(takenColors(humans, 'a'), [B]);
  assert.equal(canPickColor(humans, 'a', B), false);
  assert.equal(canPickColor(humans, 'a', A), true);
  assert.equal(canPickColor(humans, 'a', CRAB_COLORS[2]), true);
  assert.equal(canPickColor(humans, 'a', '#000001'), false, 'only palette colors');
});

test('bots are grey with a fixed name, and never exceed the lobby limit', () => {
  const humans = [{ id: 'h', name: 'Ana', color: A }];
  let bots = addBot(humans, [], name);
  bots = addBot(humans, bots, name);
  assert.deepEqual(bots.map((b) => b.name), ['Bot 1', 'Bot 2']);
  const lineup = buildLineup(humans, bots);
  assert.deepEqual(lineup.slice(1).map((e) => e.color), [CRAB.botColor, CRAB.botColor]);
  for (let i = 0; i < 20; i++) bots = addBot(humans, bots, name);
  assert.equal(humans.length + bots.length, MATCH.maxCrabs);
  // Another person joins a full room: the last bot makes room.
  assert.equal(fixBots([...humans, { id: 'g', name: 'Bo', color: B }], bots).length, MATCH.maxCrabs - 2);
});

test('bot ids stay unique after removing one', () => {
  let bots = addBot([], [], name);
  bots = addBot([], bots, name);
  bots = removeBot(bots, 'bot-1');
  bots = addBot([], bots, name);
  assert.deepEqual(bots.map((b) => b.id).sort(), ['bot-1', 'bot-2']);
});

test('set one bot level or every bot level; unknown levels are ignored', () => {
  let bots = addBot([], addBot([], [], name), name);
  bots = setBotLevel(bots, 'bot-1', 'hard');
  assert.deepEqual(bots.map((b) => b.level), ['hard', 'normal']);
  bots = setBotLevel(bots, 'bot-2', /** @type {any} */ ('godlike'));
  assert.equal(bots[1].level, 'normal');
  bots = setAllBotLevels(bots, 'easy');
  assert.deepEqual(bots.map((b) => b.level), ['easy', 'easy']);
});

test('names are trimmed and cut to the limit, with a fallback', () => {
  assert.equal(cleanName('  x'.padEnd(40, 'y'), 'P').length, MATCH.nameLength);
  assert.equal(cleanName('   ', 'Player'), 'Player');
  assert.equal(cleanName(42, 'Player'), 'Player');
});

test('the lineup puts people first, then bots', () => {
  const humans = [{ id: 'h', name: 'Ana', color: B }];
  const lineup = buildLineup(humans, addBot(humans, [], name, 'hard'));
  assert.deepEqual(lineup.map((e) => [e.bot, e.level]), [[false, undefined], [true, 'hard']]);
  assert.equal(practiceLineup('Me', 3, 'easy', name).length, 4);
});

test('repeated names get the next free number; the earlier person keeps theirs', () => {
  assert.equal(freeName('Player', []), 'Player');
  assert.equal(freeName('Player', ['Player']), 'Player 2');
  assert.equal(freeName('Player', ['Player', 'Player 2']), 'Player 3');
  assert.equal(freeName('Player 2', ['Player', 'Player 2']), 'Player 3');
  assert.equal(freeName('x'.repeat(MATCH.nameLength), ['x'.repeat(MATCH.nameLength)]).length, MATCH.nameLength);
  const humans = [
    { id: 'a', name: 'Player', color: A },
    { id: 'b', name: 'Player', color: B },
    { id: 'c', name: 'Player', color: CRAB_COLORS[2] }
  ];
  assert.equal(humanNameFix(humans, 'a'), null);
  assert.equal(humanNameFix(humans, 'b'), 'Player 2');
  humans[1].name = 'Player 2';
  assert.equal(humanNameFix(humans, 'c'), 'Player 3');
  assert.equal(humanNameFix([{ id: 'a', name: 'Ana', color: A }], 'a'), null);
});

test('startProblem: alone, guests not ready (named), or ready to start', () => {
  const host = { id: 'h', name: 'Ana' };
  assert.deepEqual(startProblem([host], 'h', 0), { code: 'alone' });
  assert.equal(startProblem([host], 'h', 1), null, 'one bot is enough company');
  const guests = [
    { id: 'a', name: 'Leo', ready: false },
    { id: 'b', name: 'Mar', ready: true },
    { id: 'c', name: 'Sol' }
  ];
  assert.deepEqual(startProblem([host, ...guests], 'h', 0), { code: 'not-ready', names: ['Leo', 'Sol'] });
  assert.equal(startProblem([host, ...guests.map((g) => ({ ...g, ready: true }))], 'h', 2), null);
  assert.equal(startProblem([{ ...host, ready: false }, { id: 'a', name: 'Leo', ready: true }], 'h', 0), null, 'the host needs no ready');
});
