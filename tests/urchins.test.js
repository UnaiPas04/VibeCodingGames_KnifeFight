// Tests for the sea urchins of the combat: when they come, where they move, what moves them and their sting.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARENA, CRAB, CRAB_COLORS, ROUNDS, URCHINS } from '../source/src/config.js';
import { constantCurve } from '../source/src/core/curve.js';
import { createRng } from '../source/src/core/rng.js';
import { createCrab, idleIntent, updateCrab } from '../source/src/entities/crab.js';
import { applySnapshot, decodeSnapshot, encodeSnapshot } from '../source/src/net/snapshot.js';
import { botIntent, createBrain } from '../source/src/systems/bot.js';
import { applyCard } from '../source/src/systems/cards.js';
import { moveUrchins } from '../source/src/systems/combat.js';
import { createMatch, stepMatch } from '../source/src/systems/match.js';
import { cleanUrchinRound, cleanUrchinsOn, createUrchin, createUrchins, updateUrchins, urchinAtWall, urchinRate } from '../source/src/systems/urchins.js';
import { createWorld, stepWorld } from '../source/src/systems/world.js';

const DT = 1 / 60;
const SHORE = 0.6;
const crabAt = (/** @type {number} */ dx, id = 0) => createCrab({ id, color: '#fff', x: ARENA.x + dx, y: ARENA.y });

/** An urchin already in the arena. @param {number} id @param {number} x @param {number} y */
const placed = (id, x, y) => Object.assign(createUrchin(id, x, y), { inside: true });

/** One urchin, `dx` right of the center, and none to come. @param {number} dx */
function one(dx) {
  const state = createUrchins();
  state.due = Infinity;
  const u = placed(1, ARENA.x + dx, ARENA.y);
  state.items.push(u);
  return { state, u };
}

/** @param {ReturnType<typeof createUrchins>} state @param {import('../source/src/entities/crab.js').Crab[]} crabs @param {number} seconds @param {number} [shore] */
function run(state, crabs, seconds, shore = SHORE) {
  /** @type {any[]} */
  const events = [];
  const rng = createRng(1);
  for (let t = 0; t < seconds; t += DT) updateUrchins(state, crabs, DT, rng, events, 0, constantCurve(shore));
  return events;
}

test('urchins: the rate grows in a straight line with the cards of all the living crabs together', () => {
  const crabs = [crabAt(0), crabAt(20, 1), crabAt(40, 2)];
  const base = urchinRate(crabs);
  assert.equal(base, 1 / URCHINS.every);
  const rates = [1, 2, 3].map(() => {
    for (const c of crabs) applyCard(c, { kind: 'red-knife', count: 2 });
    return urchinRate(crabs);
  });
  rates.forEach((r, i) => assert.ok(Math.abs(r - base * (1 + URCHINS.perCard * crabs.length * (i + 1))) < 1e-9));
  crabs[2].alive = false; // 3 cards each: 6 left
  assert.equal(urchinRate(crabs), base * (1 + URCHINS.perCard * 6), 'the dead do not count');
});

test('urchins: the room admin can turn them off: then none ever comes', () => {
  const crab = crabAt(0);
  crab.cards = 100;
  for (const from of [0, Infinity]) {
    const state = createUrchins(from);
    run(state, [crab], 60, 0.9);
    assert.equal(state.items.length > 0, from === 0);
  }
  const lineup = [0, 1].map((i) => ({ id: `p${i}`, name: '', color: CRAB_COLORS[i], bot: false }));
  assert.equal(createMatch(lineup, [], undefined, undefined, false, 3).world.urchins.from, Infinity);
  assert.equal(createMatch(lineup).world.urchins.from, 0, 'on by default, from the first round');
  assert.deepEqual([true, false, undefined, null, 'x'].map(cleanUrchinsOn), [true, false, true, true, true]);
});

test('urchins: the room admin picks the combat round they start coming in, with trials or without', () => {
  const lineup = [0, 1].map((i) => ({ id: `p${i}`, name: '', color: CRAB_COLORS[i], bot: false }));
  const combatTime = ROUNDS.combatTimes[0];
  for (const kinds of [[], ['aim']]) {
    const match = createMatch(lineup, kinds, combatTime, 1, true, 5);
    const rng = createRng(5);
    for (const c of match.world.crabs) Object.assign(c, { cards: 100, stingSafe: Infinity }); // they would come at once
    let rounds = 1;
    while (match.world.time < 5 * combatTime - 1) {
      if (match.phase === 'trial') Object.assign(match, { phase: 'combat', clock: 0, trial: null }, void rounds++); // straight to the next round
      stepMatch(match, new Map(), DT, rng);
      if (match.world.time < 4 * combatTime) assert.equal(match.world.urchins.items.length, 0, `none at ${match.world.time} s`);
    }
    assert.equal(rounds, kinds.length ? 5 : 1);
    assert.ok(match.world.urchins.items.length > 0, 'they come in the fifth');
  }
  assert.deepEqual([5, '10', 7, 0, null].map(cleanUrchinRound), [5, 10, 1, 1, 1]);
});

test('urchins: never more than URCHINS.max at once; when one dies another can come', () => {
  const crab = crabAt(0);
  crab.cards = 100;
  crab.stingSafe = Infinity; // it never kills them
  const state = createUrchins();
  run(state, [crab], 60, 0.9);
  assert.equal(state.items.length, URCHINS.max);
  state.items.pop();
  run(state, [crab], 5, 0.9);
  assert.equal(state.items.length, URCHINS.max);
});

test('urchins: they come at random times around the rate, all around the edge alike', () => {
  const crab = crabAt(ARENA.radius - 20);
  crab.cards = 5;
  const rng = createRng(3);
  const state = createUrchins();
  const waits = [];
  const sides = [0, 0, 0, 0];
  let came = 0;
  let wait = 0;
  while (came < 2000) {
    wait += DT;
    updateUrchins(state, [crab], DT, rng, [], 0, constantCurve(SHORE));
    if (state.nextId - 1 === came) continue;
    came++;
    waits.push(wait);
    wait = 0;
    const u = state.items[0];
    assert.ok(Math.hypot(u.x - ARENA.x, u.y - ARENA.y) > ARENA.radius + URCHINS.radius - 3);
    sides[Math.floor((Math.atan2(u.y - ARENA.y, u.x - ARENA.x) / (Math.PI * 2) + 1) * 4) % 4]++;
    state.items = [];
  }
  waits.shift(); // the first one comes sooner
  const mean = waits.reduce((a, b) => a + b) / waits.length;
  const expected = 1 / urchinRate([crab]);
  assert.ok(Math.abs(mean / expected - 1) < 0.05, `${mean} vs ${expected}`);
  assert.ok(Math.max(...waits) > expected * 1.4 && Math.min(...waits) < expected * 0.6, 'random');
  for (const n of sides) assert.ok(Math.abs(n / came - 0.25) < 0.04, `sides: ${sides}`);
});

test('urchins: in the water they go for the nearest crab, at 75% of a base crab speed plus the same water bonus as a crab', () => {
  assert.equal(ARENA.ringSpeedBonus, 0.7);
  const { state, u } = one(150);
  run(state, [crabAt(0), crabAt(-160, 1)], 0.5, 0.1);
  assert.ok(Math.abs(u.x - (ARENA.x + 150 - CRAB.speed * 0.75 * 1.7 * 0.5)) < 2.1, `${u.x}`);
});

test('urchins: on the sand they crawl to the center at 5% of their base speed, away from the crabs too; back in the water they chase', () => {
  const crab = crabAt(140);
  const { state, u } = one(90);
  run(state, [crab], 2, 0.9);
  assert.ok(Math.abs(u.x - (ARENA.x + 90 - CRAB.speed * 0.75 * 0.05 * 2)) < 0.1, `${u.x}`);
  const x = u.x;
  run(state, [crab], 0.3, 0.1);
  assert.ok(u.x > x + 15);
});

test('urchins: at the center they stop without piling up', () => {
  const { state } = one(4);
  state.items.push(placed(2, ARENA.x - 4, ARENA.y), placed(3, ARENA.x, ARENA.y + 4));
  run(state, [], 5, 0.9);
  const [a, b, c] = state.items;
  for (const [p, q] of [[a, b], [b, c], [a, c]]) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > URCHINS.radius * 1.8);
  for (const u of state.items) assert.ok(Math.hypot(u.x - ARENA.x, u.y - ARENA.y) < URCHINS.radius * 2);
});

test('urchins: they come out of the wall, hidden behind it at first; nothing touches them until they are in', () => {
  const crab = crabAt(ARENA.radius - CRAB.radius);
  const state = createUrchins();
  state.due = Infinity;
  const u = urchinAtWall(1, 0);
  state.items.push(u);
  assert.ok(u.x - u.r >= ARENA.x + ARENA.radius - 1e-9, 'behind the wall');
  crab.attack = { kind: 'slash', t: 0.09, extend: 1.4, arc: 2, charge: 0, x: crab.x, y: crab.y };
  let steps = 0;
  while (!u.inside && steps++ < 60) {
    moveUrchins([crab], state.items);
    assert.equal(u.push, null);
    assert.equal(crab.hp, crab.maxHp);
    run(state, [crab], DT / 2);
  }
  assert.ok(steps * DT < 0.2, `in after ${steps} steps`);
  assert.ok(crab.hp < crab.maxHp);
});

test('urchins: a slash pushes them, a stab lifts them, once per attack, and nothing hurts them', () => {
  const crab = crabAt(0);
  const { state, u } = one(crab.r + 12);
  crab.attack = { kind: 'slash', t: 0.09, extend: 1.4, arc: 2, charge: 0, x: crab.x, y: crab.y };
  moveUrchins([crab], state.items);
  assert.ok(u.push && u.push.dx > 0);
  assert.deepEqual([crab.slashBonus, crab.shield], [0, 0], 'no speed bonus nor bubble: those are for hitting crabs');
  run(state, [], 0.3);
  assert.equal(u.push, null);
  const x = u.x;
  assert.ok(x > ARENA.x + crab.r + 12 + 5, 'pushed away');
  moveUrchins([crab], state.items);
  assert.equal(u.push, null, 'the same slash does not push twice');
  crab.attack = null;
  moveUrchins([crab], state.items);
  crab.attack = { kind: 'stab', t: 0.04, extend: 3.37, arc: 0 };
  moveUrchins([crab], state.items);
  assert.ok(u.stun > 0);
  assert.ok(u.alive);
});

test('urchins: the sting takes 20% of the base health, lifts the crab and kills the urchin; a group cannot keep a crab in the air', () => {
  const crab = crabAt(0);
  crab.maxHp = CRAB.maxHp * 2;
  crab.hp = crab.maxHp;
  const { state } = one(5);
  state.items.push(placed(2, ARENA.x - 5, ARENA.y), placed(3, ARENA.x, ARENA.y + 5));
  const events = run(state, [crab], DT);
  assert.equal(crab.hp, crab.maxHp - CRAB.maxHp * 0.2);
  assert.ok(crab.stun > 0);
  assert.equal(state.items.length, 2);
  assert.deepEqual(events.map((e) => e.type), ['urchin']);
  for (let t = 0; t < URCHINS.stun + URCHINS.safeTime - 0.1; t += DT) {
    updateCrab(crab, idleIntent(), DT, []);
    run(state, [crab], DT / 2);
  }
  assert.equal(state.items.length, 2, 'safe for a while');
  crab.stingSafe = 0;
  crab.hp = 1;
  assert.deepEqual(run(state, [crab], DT).map((e) => e.type), ['urchin', 'death']);
  assert.equal(crab.alive, false);
});

test('urchins: one in the air stings nobody', () => {
  const crab = crabAt(0);
  const { state, u } = one(5);
  u.stun = u.stunTotal = 0.3;
  run(state, [crab], 0.1);
  assert.equal(crab.hp, crab.maxHp);
  assert.ok(u.alive);
});

test('world: a crab killed by an urchin is in the ranking of deaths', () => {
  const world = createWorld([0, 1].map((i) => ({ id: `p${i}`, name: '', color: CRAB_COLORS[i], bot: false })));
  const c = world.crabs[1];
  c.hp = 1;
  world.urchins.items.push(placed(1, c.x, c.y));
  stepWorld(world, new Map(), DT, createRng(1));
  assert.deepEqual(world.deaths, [1]);
});

test('bots steer away from a close urchin', () => {
  const self = crabAt(0);
  const other = crabAt(100, 1);
  const go = (/** @type {any[]} */ urchins) => botIntent(createBrain('normal'), self, [self, other], [], DT, createRng(1), urchins).moveX;
  assert.ok(go([placed(1, self.x + 25, self.y)]) < go([]) - 0.2);
});

test('net: snapshots carry the urchins; guests keep drawing a known one where it was', () => {
  const make = () => createWorld([{ id: 'p', name: '', color: CRAB_COLORS[0], bot: false }]);
  const host = make();
  const guest = make();
  const u = placed(7, 200, 100);
  u.stun = u.stunTotal = 0.5;
  u.push = { dx: 5, dy: 0, time: 0.1 };
  host.urchins.items.push(u);
  applySnapshot(guest, decodeSnapshot(encodeSnapshot(host)));
  const drawn = guest.urchins.items[0];
  assert.deepEqual([drawn.id, drawn.x, drawn.y], [7, 200, 100]);
  assert.ok(Math.abs(drawn.stun - 0.5) < 0.005);
  assert.deepEqual([drawn.push?.dx, drawn.push?.dy], [5, 0], 'guests carry on with the push by themselves');
  u.push = null;
  u.x = 210;
  const snap = decodeSnapshot(encodeSnapshot(host));
  applySnapshot(guest, snap);
  assert.equal(guest.urchins.items[0], drawn);
  assert.equal(drawn.push, null);
  assert.equal(drawn.x, 200);
  assert.equal(snap.urchins?.[0].x, 210, 'where it has to go');
  host.urchins.items = [];
  applySnapshot(guest, decodeSnapshot(encodeSnapshot(host)));
  assert.equal(guest.urchins.items.length, 0);
});
