// Tests for the optional online module (delete together with source/src/net/).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CRAB_COLORS } from '../source/src/config.js';
import { createRng } from '../source/src/core/rng.js';
import { idleIntent, stunCrab } from '../source/src/entities/crab.js';
import { applyPhaseMessage, phaseMessage } from '../source/src/net/match-sync.js';
import { readGuestIntent } from '../source/src/net/online-play.js';
import { normalizeCode, randomCode } from '../source/src/net/room.js';
import { applySnapshot, decodeSnapshot, encodeSnapshot, extrapolate } from '../source/src/net/snapshot.js';
import { practiceLineup } from '../source/src/systems/lineup.js';
import { createMatch, endTrial, startTrial } from '../source/src/systems/match.js';
import { createWorld, stepWorld } from '../source/src/systems/world.js';

const lineup = (/** @type {number} */ n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, color: CRAB_COLORS[i], bot: false }));

test('room codes are 4 digits and typed codes keep only digits', () => {
  for (let i = 0; i < 50; i++) assert.match(randomCode(), /^[0-9]{4}$/);
  assert.equal(normalizeCode(' 12-3 4 '), '1234');
  assert.equal(normalizeCode('0042'), '0042', 'leading zeros are kept');
  assert.equal(normalizeCode('123456'), '1234');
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
  c.spinAngle = 1.25;
  c.attack = { kind: 'slash', t: 0.05, extend: 1.4 };
  stunCrab(host.crabs[2], 0.3);
  host.crabs[0].alive = false;
  const bytes = new Uint8Array(encodeSnapshot(host, 9).buffer);
  // A received chunk may not start at offset 0 of its buffer.
  const shifted = new Uint8Array(bytes.length + 3);
  shifted.set(bytes, 3);
  const snap = decodeSnapshot(shifted.subarray(3));
  assert.equal(snap.tick, 9);

  const guest = createWorld(lineup(3));
  const targets = applySnapshot(guest, snap);
  const g = guest.crabs[1];
  assert.deepEqual([g.hp, g.ammo, g.spinning, g.spinWanted, g.spinDir, g.attack?.kind, g.attack?.extend.toFixed(3)], [77.5, 12, true, true, -1, 'slash', '1.400']);
  assert.ok(Math.abs(g.spinAngle - 1.25) < 1e-6);
  assert.ok(Math.abs(guest.crabs[2].stunTotal - 0.3) < 1e-6);
  assert.equal(guest.crabs[0].alive, false);
  assert.ok(Math.abs(targets[1].x - c.x) < 1e-3, 'positions come back as targets');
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
  const intent = readGuestIntent({ mx: 5, my: -9, aim: 'x', spin: 'yes', dir: -1, stab: true }, idleIntent());
  assert.deepEqual([intent.moveX, intent.moveY, intent.aim, intent.spin, intent.spinDir, intent.stab], [1, -1, 0, false, -1, true]);
  readGuestIntent({ mx: 0, my: 0, aim: 1 }, intent); // a later message without the attack
  assert.equal(intent.stab, true, 'still waiting for the host step');
});

test('the host reads the aimed attack from guest input, so it can time the stab charge', () => {
  const intent = idleIntent();
  readGuestIntent({ pv: 'stab' }, intent);
  assert.equal(intent.preview, 'stab');
  readGuestIntent({ pv: 'anything' }, intent);
  assert.equal(intent.preview, null);
});

test('snapshots tell guests when a crab has the slash bubble on', () => {
  const world = createWorld(practiceLineup('Me', 1, 'normal', (n) => `Bot ${n}`));
  world.crabs[1].shield = 0.2;
  const snap = decodeSnapshot(encodeSnapshot(world, 1));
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
