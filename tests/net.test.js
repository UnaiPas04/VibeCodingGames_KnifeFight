// Tests for the optional online module (delete together with source/src/net/).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARENA, CRAB, CRAB_COLORS } from '../source/src/config.js';
import { createRng } from '../source/src/core/rng.js';
import { attackCooldown, chargedAttack, idleIntent, pushCrab, stunCrab } from '../source/src/entities/crab.js';
import { sameBytes } from '../source/src/net/bytes.js';
import { createChanges } from '../source/src/net/changes.js';
import { encodeInput, readGuestIntent } from '../source/src/net/input-message.js';
import { applyPhaseMessage, phaseMessage } from '../source/src/net/match-sync.js';
import { normalizeCode, randomCode } from '../source/src/net/room.js';
import { NET } from '../source/src/net/session.js';
import { applySnapshot, createSnapshotWriter, decodeSnapshot, encodeSnapshot, extrapolate } from '../source/src/net/snapshot.js';
import { practiceLineup } from '../source/src/systems/lineup.js';
import { createMatch, endTrial, startTrial } from '../source/src/systems/match.js';
import { createUrchin, followUrchins } from '../source/src/systems/urchins.js';
import { createWorld, stepWorld } from '../source/src/systems/world.js';

const lineup = (/** @type {number} */ n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, color: CRAB_COLORS[i], bot: false }));

test('room codes are 5 capital letters and typed codes keep only letters', () => {
  for (let i = 0; i < 50; i++) assert.match(randomCode(), /^[A-Z]{5}$/);
  assert.equal(normalizeCode(' kf-m T q '), 'KFMTQ');
  assert.equal(normalizeCode('K1F2M'), 'KFM', 'no digits');
  assert.equal(normalizeCode('KFMTQXY'), 'KFMTQ');
});

test('snapshots round-trip every crab and pickup field', () => {
  const host = createWorld(lineup(3));
  const rng = createRng(4);
  for (let i = 0; i < 400; i++) stepWorld(host, new Map(), 1 / 60, rng); // let pickups spawn
  const c = host.crabs[1];
  c.hp = 77.5;
  c.ammo = 12;
  c.spinning = true;
  c.spinWanted = true;
  c.spinDir = -1;
  c.aim = 1.25;
  c.stats.knifeScale = 1.5; // guests know it from the cards
  c.attack = { ...chargedAttack(c, 'slash', 0.6), t: 0.05 };
  stunCrab(host.crabs[2], 0.3);
  host.crabs[0].alive = false;
  const bytes = encodeSnapshot(host);
  // A received chunk may not start at offset 0 of its buffer.
  const shifted = new Uint8Array(bytes.length + 3);
  shifted.set(bytes, 3);
  const snap = decodeSnapshot(shifted.subarray(3));
  assert.ok(Math.abs(snap.time - host.time) < 1e-3);

  const guest = createWorld(lineup(3));
  guest.crabs[1].stats.knifeScale = 1.5;
  const targets = applySnapshot(guest, snap).crabs;
  const g = guest.crabs[1];
  assert.deepEqual([g.hp, g.spinning, g.spinWanted, g.spinDir, g.attack?.kind], [77.5, true, true, -1, 'slash']);
  const near = (/** @type {number | undefined} */ a, /** @type {number | undefined} */ b, /** @type {number} */ by) => assert.ok(Math.abs(Number(a) - Number(b)) < by, `${a} ~ ${b}`);
  near(g.ammo, 12, 0.25);
  near(g.aim, 1.25, 1e-3);
  near(guest.crabs[2].stun, 0.3, 0.005);
  near(guest.crabs[2].stunTotal, 0.3, 0.005);
  // Worked out by the guest: the spin starts at the aim, the charge gives the attack's shape and cooldown.
  near(g.spinAngle, 1.25, 1e-3);
  near(g.attack?.t, 0.05, 0.001);
  near(g.attack?.extend, c.attack.extend, 0.01);
  near(g.attack?.arc, c.attack.arc, 0.01);
  near(g.cooldown, attackCooldown(0.05), 0.001);
  assert.equal(guest.crabs[0].alive, false);
  assert.ok(Math.abs(Number(targets[1]?.x) - c.x) < 0.02, 'positions come back as targets');
  assert.equal(guest.pickups.items.length, host.pickups.items.length);
  assert.ok(host.pickups.items.length > 0);
});

test('guests extrapolate the spin and timers between snapshots', () => {
  const world = createWorld(lineup(1));
  const c = world.crabs[0];
  c.spinning = true;
  c.spinDir = -1;
  c.spinAngle = 0;
  c.stun = 0.2;
  extrapolate(world, 0.05);
  assert.ok(c.spinAngle < 0);
  assert.ok(Math.abs(c.stun - 0.15) < 1e-9);
});

test('the host cleans guest input and keeps attacks until they are used', () => {
  const intent = readGuestIntent(encodeInput({ ...idleIntent(), moveX: 5, moveY: -9, aim: 8, spinDir: -1, stab: true }), idleIntent());
  assert.deepEqual([intent.moveX, intent.moveY, intent.spin, intent.spinDir, intent.stab], [1, -1, false, -1, true]);
  assert.ok(Math.abs(intent.aim - (8 - Math.PI * 2)) < 1e-3, 'the same direction');
  readGuestIntent(encodeInput({ ...idleIntent(), aim: 1 }), intent); // a later message without the attack
  assert.equal(intent.stab, true, 'still waiting for the host step');
  assert.equal(intent.moveX, 0, 'keys not pressed are exactly 0');
  const before = { ...intent };
  for (const junk of [new Uint8Array(0), new Uint8Array(3).fill(255), new Uint8Array(40)]) assert.deepEqual(readGuestIntent(junk, intent), before, 'messages of another size are ignored');
});

test('the host keeps a guest\'s emote until it is used', () => {
  const intent = readGuestIntent(encodeInput({ ...idleIntent(), emote: true }), idleIntent());
  readGuestIntent(encodeInput(idleIntent()), intent);
  assert.equal(intent.emote, true);
});

test('the host reads the aimed attack from guest input, so it can time the stab charge', () => {
  const intent = idleIntent();
  readGuestIntent(encodeInput({ ...idleIntent(), preview: 'stab' }), intent);
  assert.equal(intent.preview, 'stab');
  readGuestIntent(encodeInput(idleIntent()), intent);
  assert.equal(intent.preview, null);
});

test('snapshots tell guests when a crab has the slash bubble on', () => {
  const world = createWorld(practiceLineup('Me', 1, 'normal', (n) => `Bot ${n}`));
  world.crabs[1].shield = 0.2;
  const snap = decodeSnapshot(encodeSnapshot(world));
  assert.deepEqual(snap.crabs.map((c) => c.shield), [0, 1]);
});

test('phase messages: guests follow the host into a trial, its ranking and back to combat', () => {
  const host = createMatch(lineup(3));
  const guest = createMatch(lineup(3));
  host.world.crabs[2].alive = false;
  startTrial(host, 'pairs', 1234);
  assert.equal(applyPhaseMessage(guest, JSON.parse(JSON.stringify(phaseMessage(host)))), true);
  assert.equal(guest.phase, 'trial');
  assert.deepEqual(guest.trial?.players.map((p) => p.id), [0, 1]);
  assert.equal(guest.trial?.kind, 'pairs');
  assert.deepEqual(guest.trial?.players.map((p) => p.state.board), host.trial?.players.map((p) => p.state.board), 'the same boards: same seed');

  endTrial(host, [1, 0]);
  applyPhaseMessage(guest, phaseMessage(host));
  assert.equal(guest.phase, 'ranking');
  assert.deepEqual(guest.ranking, [1, 0]);
  applyPhaseMessage(guest, { phase: 'combat' });
  assert.equal(guest.phase, 'combat');
  assert.equal(guest.trial, null);

  // Junk is ignored.
  for (const junk of [null, { phase: 'trial', kind: 'nope', players: [{ id: 0 }] }, { phase: 'trial', kind: 'aim', seed: 1, players: [{ id: 99 }] }, { phase: 'trial', kind: 'aim', players: [{ id: 0 }] }, { phase: 'party' }]) {
    assert.equal(applyPhaseMessage(guest, junk), false);
  }
  assert.equal(guest.phase, 'combat');
  applyPhaseMessage(guest, { phase: 'ranking', ranking: [0, 'x', 42, 1] });
  assert.deepEqual(guest.ranking, [0, 1]);
});

test('input messages: 5 bytes, equal while nothing changes', () => {
  const intent = { ...idleIntent(), moveX: 1, aim: 0.5, slash: true };
  const a = encodeInput(intent);
  assert.equal(a.length, 5);
  assert.ok(sameBytes(a, encodeInput({ ...intent })));
  assert.ok(!sameBytes(a, encodeInput({ ...intent, aim: 0.6 })));
  assert.ok(!sameBytes(a, null));
});

test('snapshots carry the events with what guests need; a hit happens where its victim is', () => {
  const world = createWorld(lineup(3));
  const events = [
    { type: 'attack', crab: 1, kind: 'slash' },
    { type: 'hit', attacker: 1, victim: 2, mode: 'spin', damage: 3, x: 0, y: 0 },
    { type: 'pickup', crab: 0, kind: 'fury', x: 100, y: 50 },
    { type: 'urchin', crab: 2, x: 30, y: 20.5 },
    { type: 'death', crab: 2, by: 1 },
    { type: 'emote', crab: 1 }
  ];
  const writer = createSnapshotWriter();
  writer.add([...events, { type: 'phase' }]);
  const out = decodeSnapshot(writer.write(world)).events;
  assert.deepEqual(out.map((e) => e.type), ['attack', 'hit', 'pickup', 'urchin', 'death', 'emote']);
  assert.equal(out[5].crab, 1);
  assert.equal(out[0].kind, 'slash');
  assert.deepEqual([out[1].victim, out[1].mode], [2, 'spin']);
  assert.ok(Math.hypot(out[1].x - world.crabs[2].x, out[1].y - world.crabs[2].y) < 0.05);
  assert.deepEqual([out[2].kind, out[2].x, out[2].y], ['fury', 100, 50]);
  assert.deepEqual([out[3].crab, out[3].x, out[3].y], [2, 30, 20.5]);
  assert.equal(decodeSnapshot(writer.write(world)).events.length, 0, 'sent once');
});

test('snapshots leave out what guests already have, and bring changes at once', () => {
  const world = createWorld(lineup(2));
  const writer = createSnapshotWriter();
  const urchin = createUrchin(1, ARENA.x, ARENA.y);
  world.pickups.items.push({ id: 1, kind: 'heal', x: 300, y: 180, r: 5 });
  world.urchins.items.push(urchin);
  const next = () => {
    world.time += 1 / NET.sendHz;
    const { pickups, urchins } = decodeSnapshot(writer.write(world));
    return [pickups?.length ?? null, urchins?.length ?? null];
  };
  assert.deepEqual(next(), [1, 1]);
  assert.deepEqual(next(), [null, null], 'nothing new');
  pushCrab(urchin, { x: 0, y: 0 }, 12, 0);
  assert.deepEqual(next(), [null, 1], 'pushed');
  if (urchin.push) urchin.push.time -= 0.05;
  assert.deepEqual(next(), [null, null], 'the push goes on: guests follow it');
  world.pickups.items = [];
  assert.deepEqual(next(), [0, null], 'taken');
  world.urchins.items = [];
  assert.deepEqual(next(), [null, 0], 'gone');
  world.pickups.items.push({ id: 2, kind: 'fury', x: 300, y: 180, r: 5 });
  next();
  const later = Array.from({ length: NET.sendHz + 1 }, next);
  assert.ok(later.some(([p]) => p === 1), 'corrected now and then');
  assert.equal(later.filter(([p]) => p === 1).length, NET.pickupHz);
});

test('a dead crab only takes its flags once it faded out, and stays where it fell', () => {
  const world = createWorld(lineup(2));
  const full = encodeSnapshot(world).length;
  world.crabs[1].alive = false;
  assert.equal(encodeSnapshot(world).length, full, 'still fading');
  world.crabs[1].deadTime = CRAB.deathFade;
  assert.equal(encodeSnapshot(world).length, full - 9);
  const guest = createWorld(lineup(2));
  assert.equal(applySnapshot(guest, decodeSnapshot(encodeSnapshot(world))).crabs[1], null);
  assert.equal(guest.crabs[1].alive, false);
});

test('guests move the urchins by the rules of the host: little to correct between snapshots', () => {
  const host = createWorld(lineup(4));
  const guest = createWorld(lineup(4));
  const rng = createRng(3);
  const dt = 1 / 60;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    host.urchins.items.push(createUrchin(100 + i, ARENA.x + Math.cos(a) * 150, ARENA.y + Math.sin(a) * 150));
  }
  const writer = createSnapshotWriter();
  let worst = 0;
  let sent = 0;
  const steps = 60 * 8;
  for (let i = 0; i < steps; i++) {
    const intents = new Map(host.crabs.map((c) => [c.id, { ...idleIntent(), moveX: Math.cos(i / 50 + c.id), moveY: Math.sin(i / 50 + c.id) }]));
    stepWorld(host, intents, dt, rng);
    for (const c of host.crabs) c.hp = c.maxHp;
    if (i % 3 === 0) {
      const snap = decodeSnapshot(writer.write(host));
      const places = applySnapshot(guest, snap);
      places.crabs.forEach((p, id) => p && Object.assign(guest.crabs[id], p));
      if (places.urchins) sent++;
      for (const s of places.urchins ?? []) {
        const u = guest.urchins.items.find((g) => g.id === s.id);
        if (!u) continue;
        worst = Math.max(worst, Math.hypot(u.x - s.x, u.y - s.y));
        Object.assign(u, { x: s.x, y: s.y });
      }
    }
    extrapolate(guest, dt);
    followUrchins(guest.urchins.items, guest.crabs, dt, guest.time, guest.tide);
  }
  assert.ok(sent < steps / 3 / 2, `most snapshots go without urchins (${sent})`);
  assert.ok(worst < 6, `never further than an urchin's radius (${worst.toFixed(2)})`);
});

test('changes: only the entries that differ from the last ones sent', () => {
  const changes = createChanges();
  assert.deepEqual(changes.of([[0, 5], [1, 7]]), [[0, 5], [1, 7]]);
  assert.deepEqual(changes.of([[0, 5], [1, 8]]), [[1, 8]]);
  assert.equal(changes.isNew('shared', [1]), true);
  assert.equal(changes.isNew('shared', [1]), false);
  changes.reset();
  assert.deepEqual(changes.of([[0, 5]]), [[0, 5]]);
});
