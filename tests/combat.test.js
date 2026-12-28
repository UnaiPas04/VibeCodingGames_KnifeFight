// Tests for knife hits (contact rule, effects), body pushes, pickups, arena and the world step.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARENA, ATTACKS, CRAB, CRAB_COLORS, KNIFE, MATCH, PICKUPS } from '../source/src/config.js';
import { constantCurve } from '../source/src/core/curve.js';
import { createRng } from '../source/src/core/rng.js';
import { createCrab, idleIntent, updateCrab } from '../source/src/entities/crab.js';
import { keepInArena } from '../source/src/systems/arena.js';
import { botIntent, createBrain } from '../source/src/systems/bot.js';
import { pointSegmentDist2, resolveKnifeHits, separateBodies } from '../source/src/systems/combat.js';
import { applyPickup, createPickups, updatePickups } from '../source/src/systems/pickups.js';
import { createWorld, isOver, ranking, stepWorld } from '../source/src/systems/world.js';

/** A lineup of n bots (every crab driven by a brain in these tests). @param {number} n */
const bots = (n) => Array.from({ length: n }, (_, i) => ({ id: `b${i}`, name: `B${i}`, color: CRAB_COLORS[i], bot: true }));

const DT = 1 / 60;
/** Gap between centers where the idle knife tip just reaches into the victim. */
const TOUCH = CRAB.radius + KNIFE.gap + KNIFE.length + CRAB.radius - 2;

/** Attacker at the origin aiming right, victim at distance d on the right. */
function pair(d) {
  const a = createCrab({ id: 0, color: '#fff', x: 0, y: 0, aim: 0 });
  const v = createCrab({ id: 1, color: '#000', x: d, y: 0, aim: Math.PI });
  return [a, v];
}

test('pointSegmentDist2 measures to the closest point of the segment', () => {
  const s = { x1: 0, y1: 0, x2: 10, y2: 0 };
  assert.equal(pointSegmentDist2(5, 3, s), 9);
  assert.equal(pointSegmentDist2(-4, 0, s), 16);
});

test('an idle knife hurts once per contact, and again only after the contact ends', () => {
  const [a, v] = pair(TOUCH);
  v.aim = Math.PI / 2; // the victim's own knife points away
  const events = [];
  resolveKnifeHits([a, v], events);
  resolveKnifeHits([a, v], events);
  assert.equal(events.filter((e) => e.type === 'hit').length, 1);
  assert.equal(v.hp, CRAB.maxHp - KNIFE.restDamage);
  v.x = 100; // contact ends
  resolveKnifeHits([a, v], events);
  v.x = TOUCH; // and starts again
  resolveKnifeHits([a, v], events);
  assert.equal(events.filter((e) => e.type === 'hit').length, 2);
});

test('a stab hit stuns the victim; damage and lifesteal use the attacker stats', () => {
  const [a, v] = pair(TOUCH + KNIFE.length * ATTACKS.stab.extend * 0.8);
  v.aim = Math.PI / 2;
  a.stats.damageMul = 1.5;
  a.stats.lifesteal = 0.5;
  a.hp = 50;
  const events = [];
  updateCrab(a, { ...idleIntent(), stab: true }, DT, events);
  for (let i = 0; i < 8; i++) {
    updateCrab(a, idleIntent(), DT, events);
    resolveKnifeHits([a, v], events);
  }
  const hit = events.find((e) => e.type === 'hit');
  assert.equal(hit?.mode, 'stab');
  assert.equal(v.hp, CRAB.maxHp - ATTACKS.stab.damage * 1.5);
  assert.equal(a.hp, 50 + ATTACKS.stab.damage * 1.5 * 0.5);
  assert.ok(v.stun > 0);
});

test('a slash hit gives the attacker a speed bonus', () => {
  const [a, v] = pair(TOUCH);
  v.aim = Math.PI / 2;
  a.touching.add(v.id); // already touching: only the new attack counts
  const events = [];
  updateCrab(a, { ...idleIntent(), slash: true }, DT, events);
  for (let i = 0; i < 12; i++) {
    resolveKnifeHits([a, v], events);
    updateCrab(a, idleIntent(), DT, events);
  }
  assert.ok(events.some((e) => e.type === 'hit' && e.mode === 'slash'));
  assert.ok(a.slashBonus > 0);
  assert.ok(a.shield > 0, 'a slash hit also wraps the attacker in the bubble');
});

test('a slash hit with the bubble card on gives the speed bonus but no second shield', () => {
  const [a, v] = pair(TOUCH);
  a.stats.bubble = true;
  v.aim = Math.PI / 2;
  a.touching.add(v.id);
  const events = [];
  updateCrab(a, { ...idleIntent(), slash: true }, DT, events);
  for (let i = 0; i < 12; i++) {
    resolveKnifeHits([a, v], events);
    updateCrab(a, idleIntent(), DT, events);
  }
  assert.ok(a.slashBonus > 0);
  assert.equal(a.shield, 0);
});

test('a fast spin hits a nearby crab about once per turn, not more', () => {
  const [a, v] = pair(TOUCH);
  v.aim = Math.PI / 2;
  a.ammo = 1000;
  const events = [];
  const turns = 5;
  for (let i = 0; i < Math.round((turns * ATTACKS.spin.turnTime) / DT); i++) {
    updateCrab(a, { ...idleIntent(), spin: true }, DT, events);
    a.x = 0; // keep still: the test is about the sweep
    resolveKnifeHits([a, v], events);
  }
  const hits = events.filter((e) => e.type === 'hit' && e.mode === 'spin').length;
  assert.ok(hits >= turns - 1 && hits <= turns + 1, `hits: ${hits}`);
});

test('the victim of a killing blow dies and a death event is sent', () => {
  const [a, v] = pair(TOUCH);
  v.hp = 0.5;
  const events = [];
  resolveKnifeHits([a, v], events);
  assert.equal(v.alive, false);
  assert.ok(events.some((e) => e.type === 'death' && e.crab === 1));
});

test('bodies are pushed apart and stay inside the arena', () => {
  const [a, v] = pair(4);
  separateBodies([a, v]);
  assert.ok(Math.hypot(v.x - a.x, v.y - a.y) >= a.r + v.r - 1e-9);
  const out = { x: ARENA.x + 1000, y: ARENA.y, r: 9 };
  keepInArena(out);
  assert.ok(Math.abs(out.x - (ARENA.x + ARENA.radius - 9)) < 1e-9);
});

test('the arena wall is slippery: pushing into it turns the whole speed along it', () => {
  const body = { x: ARENA.x + ARENA.radius + 3, y: ARENA.y, r: 9, vx: 30, vy: -40, wantVx: 30, wantVy: -40 };
  keepInArena(body);
  assert.ok(Math.abs(body.vx) < 1e-9, 'no speed left into the wall');
  assert.ok(Math.abs(body.vy + 50) < 1e-9, 'all 50 of speed now runs along the wall, the same way');
  const coasting = { x: ARENA.x + ARENA.radius, y: ARENA.y, r: 9, vx: 30, vy: 40 };
  keepInArena(coasting);
  assert.ok(Math.abs(coasting.vy - 50) < 1e-9, 'no controls: it slides the way it was going');
  const leaving = { x: ARENA.x + ARENA.radius, y: ARENA.y, r: 9, vx: -30, vy: 10 };
  keepInArena(leaving);
  assert.deepEqual([leaving.vx, leaving.vy], [-30, 10], 'moving away from the wall is untouched');
});

test('the wall slides the crab where its controls push along the wall', () => {
  // Still moving up, but the controls now push down and into the wall: it slides down, full speed.
  const body = { x: ARENA.x + ARENA.radius, y: ARENA.y, r: 9, vx: 30, vy: -40, wantVx: 40, wantVy: 30 };
  keepInArena(body);
  assert.ok(Math.abs(body.vx) < 1e-9 && Math.abs(body.vy - 50) < 1e-9);
});

test('pushing straight into the wall stops the crab', () => {
  const body = { x: ARENA.x + ARENA.radius, y: ARENA.y, r: 9, vx: 30, vy: 40, wantVx: 60, wantVy: 0 };
  keepInArena(body, DT);
  assert.ok(Math.hypot(body.vx, body.vy) < 1e-9);
});

test('sliding stops on the point where the controls push straight into the wall', () => {
  const max = ARENA.radius - 9;
  const at = (/** @type {number} */ deg) => ({ x: ARENA.x + max * Math.cos((deg * Math.PI) / 180), y: ARENA.y + max * Math.sin((deg * Math.PI) / 180) });
  // Pushing up (towards -90 degrees) from -87 degrees, with a long step that would pass -90.
  const body = { ...at(-87), r: 9, vx: 0, vy: -60, wantVx: 0, wantVy: -60 };
  keepInArena(body, 0.2);
  const angle = (Math.atan2(body.y - ARENA.y, body.x - ARENA.x) * 180) / Math.PI;
  assert.ok(Math.abs(angle + 90) < 1e-6, `stops on top (${angle.toFixed(2)})`);
  assert.deepEqual([Math.abs(body.vx), Math.abs(body.vy)], [0, 0]);
});

test('a crab holding one direction slides along the wall at full speed', () => {
  const c = createCrab({ id: 0, x: ARENA.x + ARENA.radius - CRAB.radius, y: ARENA.y, color: '#fff' });
  const up = { ...idleIntent(), moveX: 0.5, moveY: -1 }; // up and a bit into the right side
  const speeds = [];
  for (let i = 0; i < 40; i++) {
    updateCrab(c, up, DT, []);
    keepInArena(c, DT);
    speeds.push(Math.hypot(c.vx, c.vy));
  }
  const slowest = Math.min(...speeds.slice(10));
  const want = Math.hypot(c.wantVx, c.wantVy);
  assert.ok(slowest >= want - 1e-6, `no speed lost (slowest ${slowest.toFixed(1)}, controls ask ${want.toFixed(1)})`);
});

test('a crab pushing into the wall turns away from it at once', () => {
  const c = createCrab({ id: 0, x: ARENA.x + ARENA.radius - CRAB.radius, y: ARENA.y, color: '#fff' });
  const into = { ...idleIntent(), moveX: Math.SQRT1_2, moveY: Math.SQRT1_2 };
  for (let i = 0; i < 60; i++) {
    updateCrab(c, into, DT, []);
    keepInArena(c);
  }
  assert.ok(c.vy > CRAB.speed * 0.6, 'slides along the wall');
  updateCrab(c, { ...idleIntent(), moveX: -1 }, DT, []);
  keepInArena(c);
  assert.ok(c.vx < 0, 'already moving away from the wall on the first frame');
});

test('pickups are applied on contact', () => {
  const rng = createRng(3);
  const state = createPickups();
  const c = createCrab({ id: 0, color: '#fff', x: ARENA.x, y: ARENA.y });
  c.hp = 50;
  state.items.push({ id: 99, kind: 'heal', x: ARENA.x, y: ARENA.y, r: PICKUPS.radius });
  const events = [];
  updatePickups(state, [c], DT, rng, events, 0, constantCurve(0.9));
  assert.equal(c.hp, 50 + c.maxHp * PICKUPS.heal.amount);
  assert.equal(state.items.some((p) => p.id === 99), false);
  applyPickup(c, 'fury');
  assert.equal(c.fury, PICKUPS.fury.duration);
});

test('a heal stays on the sand under a crab with full health, until someone hurt touches it; furies are always taken', () => {
  const state = createPickups();
  const c = createCrab({ id: 0, color: '#fff', x: ARENA.x, y: ARENA.y });
  const at = { x: ARENA.x, y: ARENA.y, r: PICKUPS.radius };
  state.items.push({ id: 98, kind: 'heal', ...at }, { id: 99, kind: 'fury', ...at });
  /** @type {any[]} */
  const events = [];
  const step = () => updatePickups(state, [c], DT, createRng(3), events, 0, constantCurve(0.9));
  step();
  assert.deepEqual(state.items.map((p) => p.id), [98]);
  assert.deepEqual(events.map((e) => e.kind), ['fury'], 'no heal event: no sound, no effect');
  c.hp = c.maxHp - 1;
  step();
  assert.deepEqual(state.items, []);
  assert.equal(c.hp, c.maxHp);
});

test('pickups drop inside 80% of the island at that moment, over all of it, and the water takes them', () => {
  const far = (/** @type {{x: number, y: number}} */ p) => Math.hypot(p.x - ARENA.x, p.y - ARENA.y);
  assert.equal(PICKUPS.dropZone, 0.8);
  for (const share of [0.9, 0.4]) {
    const rng = createRng(5);
    let farthest = 0;
    for (let n = 0; n < 300; n++) {
      const state = createPickups();
      updatePickups(state, [], PICKUPS.every, rng, [], 0, constantCurve(share));
      assert.equal(state.items.length, 1);
      farthest = Math.max(farthest, far(state.items[0]));
    }
    const zone = ARENA.radius * share * PICKUPS.dropZone;
    assert.ok(farthest <= zone && farthest > zone * 0.95, `${farthest} of ${zone}`);
  }
  // The shore moves in past one of them.
  const state = createPickups();
  state.items.push({ id: 1, kind: 'heal', x: ARENA.x + ARENA.radius * 0.6, y: ARENA.y, r: PICKUPS.radius }, { id: 2, kind: 'heal', x: ARENA.x, y: ARENA.y, r: PICKUPS.radius });
  updatePickups(state, [], DT, createRng(1), [], 0, constantCurve(0.7));
  assert.deepEqual(state.items.map((p) => p.id), [1, 2], 'both dry');
  updatePickups(state, [], DT, createRng(1), [], 0, constantCurve(0.5));
  assert.deepEqual(state.items.map((p) => p.id), [2], 'the wet one is gone');
});

test('pickups stop spawning at their cap', () => {
  const state = createPickups();
  const rng = createRng(1);
  for (let i = 0; i < 6000; i++) updatePickups(state, [], DT, rng, [], 0, constantCurve(0.9));
  assert.equal(state.items.length, PICKUPS.max);
});

test('a bots-only match is deterministic and eventually ends', () => {
  const play = () => {
    const rng = createRng(7);
    const world = createWorld(bots(MATCH.bots + 1));
    const brains = new Map(world.crabs.map((c) => [c.id, createBrain('normal')]));
    const intents = new Map();
    let steps = 0;
    while (!isOver(world) && steps < 60 * 600) {
      intents.clear();
      for (const c of world.crabs) if (c.alive) intents.set(c.id, botIntent(/** @type {any} */ (brains.get(c.id)), c, world.crabs, world.pickups.items, DT, rng));
      stepWorld(world, intents, DT, rng);
      steps++;
    }
    return { steps, hp: world.crabs.map((c) => c.hp) };
  };
  const first = play();
  assert.deepEqual(play(), first);
  assert.ok(first.steps < 60 * 600, 'match should end within 10 minutes');
  assert.ok(first.steps > 60 * 10, 'kills should not be instant');
});

test('createWorld rejects an empty lineup or more crabs than the lobby limit', () => {
  assert.throws(() => createWorld([]));
  assert.throws(() => createWorld(bots(MATCH.maxCrabs + 1)));
});

test('ranking: survivor first, then the dead from last to first', () => {
  const world = createWorld(bots(3));
  world.crabs[0].hp = 0.1;
  world.crabs[2].hp = 0.1;
  // Crab 1 kills crab 0, then crab 2.
  for (const victim of [0, 2]) {
    world.crabs[victim].alive = false;
    world.deaths.push(victim);
  }
  assert.deepEqual(ranking(world).map((r) => r.id), [1, 2, 0]);
  assert.equal(ranking(world)[0].name, 'B1');
});

test('an unknown bot difficulty is an error', () => {
  assert.throws(() => createBrain(/** @type {any} */ ('impossible')));
});

test('harder bots win more fights than easier ones', () => {
  let hardWins = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const rng = createRng(seed);
    const world = createWorld(bots(2));
    const brains = [createBrain('easy'), createBrain('hard')];
    const intents = new Map();
    for (let steps = 0; !isOver(world) && steps < 60 * 600; steps++) {
      intents.clear();
      for (const c of world.crabs) if (c.alive) intents.set(c.id, botIntent(brains[c.id], c, world.crabs, world.pickups.items, DT, rng));
      stepWorld(world, intents, DT, rng);
    }
    if (world.crabs[1].hp > world.crabs[0].hp) hardWins++;
  }
  assert.ok(hardWins >= 5, `hard won ${hardWins} of 6`);
});

test('damage per ammo: stab 0.5, slash and spin 0.35', () => {
  const near = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs(a - b) < 1e-9;
  assert.ok(near(ATTACKS.stab.damage / ATTACKS.stab.cost, 0.5));
  assert.ok(near(ATTACKS.slash.damage / ATTACKS.slash.cost, 0.35));
  assert.ok(near(ATTACKS.spin.damage / ATTACKS.spin.costPerTurn, 0.35));
});

test('static and unarmed bots have no knife; people and fighting bots do', () => {
  const lineup = [
    { id: 'p', name: 'P', color: CRAB_COLORS[0], bot: false },
    { id: 'a', name: 'A', color: '#888', bot: true, level: /** @type {const} */ ('normal') },
    { id: 's', name: 'S', color: '#888', bot: true, level: /** @type {const} */ ('static') },
    { id: 'u', name: 'U', color: '#888', bot: true, level: /** @type {const} */ ('unarmed') }
  ];
  assert.deepEqual(createWorld(lineup).crabs.map((c) => c.armed), [true, true, false, false]);
});

test('a crab without a knife never hurts, attacks nor spins', () => {
  const [a, v] = pair(TOUCH);
  a.armed = false;
  /** @type {import('../source/src/entities/crab.js').GameEvent[]} */
  const events = [];
  resolveKnifeHits([a, v], events);
  assert.equal(v.hp, v.maxHp);
  updateCrab(a, { ...idleIntent(), stab: true }, DT, events);
  assert.equal(a.attack, null);
  updateCrab(a, { ...idleIntent(), spin: true }, DT, events);
  assert.equal(a.spinning, false);
});

test('a static bot stays put; an unarmed bot walks around but never attacks', () => {
  const lineup = ['static', 'unarmed', 'normal'].map((level, i) => ({ id: `b${i}`, name: `B${i}`, color: '#888', bot: true, level: /** @type {any} */ (level) }));
  const world = createWorld(lineup);
  const rng = createRng(2);
  const brains = world.crabs.map((c) => createBrain(lineup[c.id].level));
  const walked = [0, 0, 0];
  const attacks = new Set();
  for (let i = 0; i < 60 * 10; i++) {
    const intents = new Map(world.crabs.map((c) => [c.id, botIntent(brains[c.id], c, world.crabs, world.pickups.items, DT, rng)]));
    const before = world.crabs.map((c) => ({ x: c.x, y: c.y }));
    for (const e of stepWorld(world, intents, DT, rng)) if (e.type === 'attack') attacks.add(e.crab);
    world.crabs.forEach((c, id) => (walked[id] += Math.hypot(c.x - before[id].x, c.y - before[id].y)));
  }
  const [still, walker] = world.crabs;
  assert.ok(walked[0] < 5, `the static bot only gets pushed a little (${walked[0]})`);
  assert.ok(walked[1] > 100, `the unarmed bot walks (${walked[1]})`);
  assert.ok(!attacks.has(still.id) && !attacks.has(walker.id), 'neither attacks');
  assert.ok(attacks.has(2), 'the normal bot does attack');
});

test('a charged slash hit makes the speed bonus and shield last longer', () => {
  /** Longest shield seen after a slash aimed this many seconds. @param {number} aimed */
  const shieldAfter = (aimed) => {
    const [a, v] = pair(TOUCH);
    v.aim = Math.PI / 2;
    for (let i = 0; i < Math.round(aimed / DT); i++) updateCrab(a, { ...idleIntent(), preview: 'slash' }, DT, []);
    a.touching.add(v.id); // already touching: only the new attack counts
    const events = [];
    updateCrab(a, { ...idleIntent(), slash: true }, DT, events);
    let longest = 0;
    for (let i = 0; i < 12; i++) {
      resolveKnifeHits([a, v], events);
      longest = Math.max(longest, a.shield, a.slashBonus);
      updateCrab(a, idleIntent(), DT, events);
    }
    assert.ok(events.some((e) => e.type === 'hit' && e.mode === 'slash'));
    return longest;
  };
  const base = ATTACKS.slash.bonusTime;
  assert.ok(Math.abs(shieldAfter(0) - base) < 1e-9, 'a quick slash: the base time');
  assert.ok(Math.abs(shieldAfter(ATTACKS.slash.chargeTime) - base * (1 + ATTACKS.slash.chargeBonusTime)) < 1e-9, 'fully charged: longer');
});

test('a fully charged slash still hits a crab right next to the attacker', () => {
  const [a, v] = pair(CRAB.radius * 2 + 1); // bodies almost touching
  v.aim = Math.PI / 2;
  for (let i = 0; i < Math.round(ATTACKS.slash.chargeTime / DT); i++) updateCrab(a, { ...idleIntent(), preview: 'slash' }, DT, []);
  a.touching.add(v.id);
  const events = [];
  updateCrab(a, { ...idleIntent(), slash: true }, DT, events);
  for (let i = 0; i < 12; i++) {
    resolveKnifeHits([a, v], events);
    updateCrab(a, idleIntent(), DT, events);
  }
  assert.ok(events.some((e) => e.type === 'hit' && e.mode === 'slash'));
});

/**
 * A slash aimed this many seconds hits a crab at (d, 0); the attacker walks up meanwhile.
 * @param {number} aimed
 * @param {Partial<import('../source/src/entities/crab.js').Intent>} [victimIntent]
 */
function slashPush(aimed, victimIntent = {}) {
  const [a, v] = pair(TOUCH);
  v.aim = Math.PI / 2;
  for (let i = 0; i < Math.round(aimed / DT); i++) updateCrab(a, { ...idleIntent(), preview: 'slash' }, DT, []);
  /** @type {import('../source/src/entities/crab.js').GameEvent[]} */
  const events = [];
  updateCrab(a, { ...idleIntent(), slash: true }, DT, events);
  let pushedSteps = 0;
  for (let i = 0; i < 40; i++) {
    resolveKnifeHits([a, v], events);
    if (v.push) pushedSteps++;
    else if (pushedSteps) break;
    updateCrab(a, { ...idleIntent(), moveY: -1 }, DT, events);
    updateCrab(v, { ...idleIntent(), aim: Math.PI / 2, ...(v.push ? victimIntent : {}) }, DT, events);
  }
  return { a, v, events, pushedSteps };
}

test('a slash hit pushes the victim away from where the slash started, further when charged', () => {
  const quick = slashPush(0);
  assert.ok(Math.abs(quick.v.x - TOUCH - ATTACKS.slash.push) < 1e-6, `pushed ${quick.v.x - TOUCH}`);
  assert.ok(quick.a.y < 0 && Math.abs(quick.v.y) < 1e-6, 'the attacker moved; the push still goes from where it was');
  assert.equal(quick.v.stun, 0, 'not lifted off the ground');
  assert.ok(Math.abs(quick.pushedSteps * DT - ATTACKS.slash.pushTime) <= DT + 1e-9);
  const full = slashPush(ATTACKS.slash.chargeTime);
  assert.ok(Math.abs(full.v.x - TOUCH - ATTACKS.slash.push * (1 + ATTACKS.slash.chargePush)) < 1e-6);
  for (const { events } of [quick, full]) assert.equal(events.filter((e) => e.type === 'hit' && e.mode === 'slash' && e.victim === 1).length, 1, 'one hit per slash');
});

test('a pushed crab cannot walk, but it aims and attacks', () => {
  const still = slashPush(0);
  const { v, events } = slashPush(0, { moveX: -1, moveY: 1, aim: 1, slash: true });
  assert.deepEqual([v.x, v.y], [still.v.x, still.v.y], 'its controls do not move it');
  assert.ok(events.some((e) => e.type === 'attack' && e.crab === 1), 'it attacked');
  assert.equal(v.aim, 1);
  updateCrab(v, { ...idleIntent(), moveY: 1 }, DT, []);
  assert.ok(v.y > still.v.y, 'it walks again when the push ends');
});

test('a push stops at the arena wall; the dead are not pushed', () => {
  const world = createWorld(bots(2));
  const [a, v] = world.crabs;
  Object.assign(v, { x: ARENA.x + ARENA.radius - v.r - 2, y: ARENA.y, aim: 0 });
  Object.assign(a, { x: v.x - TOUCH, y: ARENA.y, aim: 0 });
  const rng = createRng(1);
  stepWorld(world, new Map([[0, { ...idleIntent(), slash: true }]]), DT, rng);
  for (let i = 0; i < 30; i++) {
    stepWorld(world, new Map(), DT, rng);
    assert.ok(Math.hypot(v.x - ARENA.x, v.y - ARENA.y) <= ARENA.radius - v.r + 1e-6);
  }
  const [b, w] = pair(TOUCH);
  w.hp = 0.1;
  b.attack = { kind: 'slash', t: ATTACKS.slash.duration / 2, extend: ATTACKS.slash.extend, arc: ATTACKS.slash.arc };
  resolveKnifeHits([b, w], []);
  assert.equal(w.alive, false);
  assert.equal(w.push, null);
});
