// Binary snapshot of the combat world, sent by the host NET.sendHz times per second. It carries
// only what guests cannot work out by themselves; the rest is derived when it is applied:
// - from the cards, which every machine applies: max health, knife size;
// - from the charge of an attack: its reach, its cone and the cooldown after it;
// - by time: spin angle, timers, the tide, how long a crab has been dead;
// - by the same rules as the host: the urchins' way and pushes (systems/urchins.js, followUrchins).
// Every snapshot has the living crabs (they move all the time) and what happened since the last
// one. Pickups and urchins go when something changed that guests could not foresee, and now and
// then anyway (NET.pickupHz, NET.urchinHz) to correct small differences.
// Layout (sizes in net/bytes.js):
//   time f32, crab count u8, pickup count u8, urchin count u8 (NOT_SENT: unchanged), event count u8
//   crab: flags u16; if placed: x, y, aim, hp, ammo; if stunned: stun, stunTotal; if attacking: t, charge
//   pickup: kind u8, x, y
//   urchin: id u16, flags u8, x, y; if stunned: stun, stunTotal; if pushed: dx, dy, time
//   event: type and detail u8, crab u8; if it has a place of its own: x, y
// Crabs are in lineup order (the same ids on every machine). Pure: tested in tests/net.test.js.

import { AMMO, ATTACKS, CRAB, PICKUPS } from '../config.js';
import { attackCooldown, chargedAttack } from '../entities/crab.js';
import { createUrchin } from '../systems/urchins.js';
import { createByteReader, createByteWriter } from './bytes.js';
import { NET } from './session.js';

/** @typedef {import('../entities/crab.js').GameEvent} GameEvent */

const PICKUP_KINDS = /** @type {const} */ (['heal', 'fury']);
const NOT_SENT = 255;

const ALIVE = 1;
const SPINNING = 2;
const SPIN_WANTED = 4;
const COUNTERCLOCKWISE = 8;
const FURY = 16; // fury on (guests only draw it)
const SHIELD = 32; // bubble shield of a slash hit on (the card's comes from the cards) (guests only draw it)
const CHAINED = 64; // grey chains card on (guests only draw it)
const PLACED = 128; // its values follow: every crab but the dead that already faded out
const STUNNED = 256;
const STABBING = 512;
const SLASHING = 1024;

const URCHIN_STUNNED = 1;
const URCHIN_PUSHED = 2;

/** Seconds, for short timers (stuns, pushes): one byte, up to this many. */
const TIMER_MAX = 2;
/** Health: 1/32 of a point (up to 2047). */
const HP = 32;

/**
 * Events guests need (sounds, sparks, emotes): the detail each one carries and its possible values, the
 * field with its crab, and whether it goes with its place (a hit is drawn on its victim).
 * @type {{type: string, detail: string, values: readonly string[], crab: string, place: boolean}[]}
 */
const EVENTS = [
  { type: 'attack', detail: 'kind', values: ['stab', 'slash'], crab: 'crab', place: false },
  { type: 'hit', detail: 'mode', values: ['rest', 'stab', 'slash', 'spin'], crab: 'victim', place: false },
  { type: 'pickup', detail: 'kind', values: PICKUP_KINDS, crab: 'crab', place: true },
  { type: 'urchin', detail: '', values: [], crab: 'crab', place: true },
  { type: 'death', detail: '', values: [], crab: 'crab', place: false },
  { type: 'emote', detail: '', values: [], crab: 'crab', place: false }
];
/** Values an event's detail may have: its type is multiplied by this in its first byte. */
const DETAILS = 8;
/** Most events in one snapshot (the count is a byte). */
const MAX_EVENTS = 255;

/** @typedef {{kind: 'stab' | 'slash', t: number, charge: number}} AttackState */
/**
 * @typedef {object} CrabState
 * @property {boolean} alive @property {boolean} spinning @property {boolean} spinWanted @property {number} spinDir
 * @property {number} fury Above 0 while fury is on (1 on guests: only drawn).
 * @property {number} shield Above 0 while the slash bubble is on (1 on guests: only drawn).
 * @property {number} chains Above 0 while chained (1 on guests: only drawn).
 * @property {{x: number, y: number, aim: number, hp: number, ammo: number} | null} placed Null once a dead crab faded out.
 * @property {number} stun @property {number} stunTotal
 * @property {AttackState | null} attack
 */
/** @typedef {{id: number, x: number, y: number, stun: number, stunTotal: number, push: import('../entities/crab.js').Push | null}} UrchinState */
/** @typedef {{kind: 'heal' | 'fury', x: number, y: number}} PickupState */
/** @typedef {{time: number, crabs: CrabState[], pickups: PickupState[] | null, urchins: UrchinState[] | null, events: GameEvent[]}} Snapshot  Null pickups or urchins: nothing new about them. */

/**
 * Host: writes the snapshots of one match, knowing what guests already have.
 */
export function createSnapshotWriter() {
  /** @type {GameEvent[]} */
  let events = [];
  let pickupsSent = '';
  let pickupsDue = 0; // world time of their next correction
  /** @type {Map<number, {stun: number, push: number}>} The urchins' timers in the last snapshot. */
  let urchinTimers = new Map();
  let urchinsDue = 0;

  /** Something guests cannot foresee: an urchin came, died, was lifted or was pushed. @param {import('../systems/urchins.js').Urchin[]} urchins */
  const urchinsChanged = (urchins) =>
    urchins.length !== urchinTimers.size ||
    urchins.some((u) => {
      const last = urchinTimers.get(u.id);
      return !last || u.stun > last.stun || (u.push?.time ?? 0) > last.push;
    });

  return {
    /** Things that happened, for the next snapshot (the ones guests do not need are skipped). @param {GameEvent[]} list */
    add(list) {
      events.push(...list.filter((e) => EVENTS.some((kind) => kind.type === e.type)));
    },
    /** @param {import('../systems/world.js').World} world */
    write(world) {
      const pickups = world.pickups.items;
      const urchins = world.urchins.items;
      const ids = pickups.map((p) => p.id).join();
      const withPickups = world.time >= pickupsDue || ids !== pickupsSent;
      if (withPickups) {
        pickupsSent = ids;
        pickupsDue = world.time + 1 / NET.pickupHz;
      }
      const withUrchins = world.time >= urchinsDue || urchinsChanged(urchins);
      if (withUrchins) urchinsDue = world.time + 1 / NET.urchinHz;
      urchinTimers = new Map(urchins.map((u) => [u.id, { stun: u.stun, push: u.push?.time ?? 0 }]));
      const bytes = encodeSnapshot(world, events, withPickups, withUrchins);
      events = [];
      return bytes;
    }
  };
}

/**
 * @param {import('../systems/world.js').World} world
 * @param {GameEvent[]} [events]
 * @param {boolean} [withPickups]
 * @param {boolean} [withUrchins]
 */
export function encodeSnapshot(world, events = [], withPickups = true, withUrchins = true) {
  const out = createByteWriter();
  const happened = events.slice(0, MAX_EVENTS);
  out.f32(world.time);
  out.u8(world.crabs.length);
  out.u8(withPickups ? world.pickups.items.length : NOT_SENT);
  out.u8(withUrchins ? world.urchins.items.length : NOT_SENT);
  out.u8(happened.length);
  for (const c of world.crabs) writeCrab(out, c);
  if (withPickups) {
    for (const p of world.pickups.items) {
      out.u8(PICKUP_KINDS.indexOf(p.kind));
      out.place(p.x);
      out.place(p.y);
    }
  }
  if (withUrchins) for (const u of world.urchins.items) writeUrchin(out, u);
  for (const e of happened) writeEvent(out, e);
  return out.done();
}

/** @param {import('./bytes.js').ByteWriter} out @param {import('../entities/crab.js').Crab} c */
function writeCrab(out, c) {
  const { attack } = c;
  const placed = c.alive || c.deadTime < CRAB.deathFade;
  out.u16(
    (c.alive ? ALIVE : 0) |
      (c.spinning ? SPINNING : 0) |
      (c.spinWanted ? SPIN_WANTED : 0) |
      (c.spinDir < 0 ? COUNTERCLOCKWISE : 0) |
      (c.fury > 0 ? FURY : 0) |
      (c.shield > 0 ? SHIELD : 0) |
      (c.chains > 0 ? CHAINED : 0) |
      (placed ? PLACED : 0) |
      (c.stun > 0 ? STUNNED : 0) |
      (attack?.kind === 'stab' ? STABBING : 0) |
      (attack?.kind === 'slash' ? SLASHING : 0)
  );
  if (placed) {
    out.place(c.x);
    out.place(c.y);
    out.angle(c.aim);
    out.u16(c.hp * HP);
    out.share(c.ammo, AMMO.max);
  }
  if (c.stun > 0) writeStun(out, c);
  if (attack) {
    out.share(attack.t, ATTACKS[attack.kind].duration);
    out.share(attack.charge ?? 0, 1);
  }
}

/** @param {import('./bytes.js').ByteWriter} out @param {{stun: number, stunTotal: number}} body */
function writeStun(out, body) {
  out.share(body.stun, TIMER_MAX);
  out.share(body.stunTotal, TIMER_MAX);
}

/** @param {import('./bytes.js').ByteWriter} out @param {import('../systems/urchins.js').Urchin} u */
function writeUrchin(out, u) {
  out.u16(u.id);
  out.u8((u.stun > 0 ? URCHIN_STUNNED : 0) | (u.push ? URCHIN_PUSHED : 0));
  out.place(u.x);
  out.place(u.y);
  if (u.stun > 0) writeStun(out, u);
  if (u.push) {
    out.place(u.push.dx);
    out.place(u.push.dy);
    out.share(u.push.time, TIMER_MAX);
  }
}

/** @param {import('./bytes.js').ByteWriter} out @param {GameEvent} e */
function writeEvent(out, e) {
  const type = EVENTS.findIndex((kind) => kind.type === e.type);
  const { detail, values, crab, place } = EVENTS[type];
  out.u8(type * DETAILS + Math.max(0, values.indexOf(e[detail])));
  out.u8(e[crab]);
  if (place) {
    out.place(e.x);
    out.place(e.y);
  }
}

/**
 * @param {Uint8Array} bytes
 * @returns {Snapshot}
 */
export function decodeSnapshot(bytes) {
  const input = createByteReader(bytes);
  const time = input.f32();
  const crabCount = input.u8();
  const pickupCount = input.u8();
  const urchinCount = input.u8();
  const eventCount = input.u8();
  const list = (/** @type {number} */ length, /** @type {() => any} */ read) => Array.from({ length }, read);
  const crabs = list(crabCount, () => readCrab(input));
  const pickups = pickupCount === NOT_SENT ? null : list(pickupCount, () => ({ kind: PICKUP_KINDS[input.u8()] ?? 'heal', x: input.place(), y: input.place() }));
  const urchins = urchinCount === NOT_SENT ? null : list(urchinCount, () => readUrchin(input));
  const events = list(eventCount, () => readEvent(input, crabs));
  return { time, crabs, pickups, urchins, events };
}

/** @param {import('./bytes.js').ByteReader} input @returns {CrabState} */
function readCrab(input) {
  const flags = input.u16();
  const has = (/** @type {number} */ flag) => (flags & flag) !== 0;
  const placed = has(PLACED) ? { x: input.place(), y: input.place(), aim: input.angle(), hp: input.u16() / HP, ammo: input.share(AMMO.max) } : null;
  const stun = has(STUNNED) ? readStun(input) : { stun: 0, stunTotal: 0 };
  const kind = has(STABBING) ? 'stab' : has(SLASHING) ? 'slash' : null;
  return {
    alive: has(ALIVE),
    spinning: has(SPINNING),
    spinWanted: has(SPIN_WANTED),
    spinDir: has(COUNTERCLOCKWISE) ? -1 : 1,
    fury: has(FURY) ? 1 : 0,
    shield: has(SHIELD) ? 1 : 0,
    chains: has(CHAINED) ? 1 : 0,
    placed,
    ...stun,
    attack: kind && { kind, t: input.share(ATTACKS[kind].duration), charge: input.share(1) }
  };
}

/** @param {import('./bytes.js').ByteReader} input */
const readStun = (input) => ({ stun: input.share(TIMER_MAX), stunTotal: input.share(TIMER_MAX) });

/** @param {import('./bytes.js').ByteReader} input @returns {UrchinState} */
function readUrchin(input) {
  const id = input.u16();
  const flags = input.u8();
  return {
    id,
    x: input.place(),
    y: input.place(),
    ...(flags & URCHIN_STUNNED ? readStun(input) : { stun: 0, stunTotal: 0 }),
    push: flags & URCHIN_PUSHED ? { dx: input.place(), dy: input.place(), time: input.share(TIMER_MAX) } : null
  };
}

/** @param {import('./bytes.js').ByteReader} input @param {CrabState[]} crabs @returns {GameEvent} */
function readEvent(input, crabs) {
  const code = input.u8();
  const kind = EVENTS[Math.floor(code / DETAILS)];
  if (!kind) throw new Error(`Snapshot: unknown event ${code}`);
  const id = input.u8();
  const at = kind.place ? { x: input.place(), y: input.place() } : { x: crabs[id]?.placed?.x ?? 0, y: crabs[id]?.placed?.y ?? 0 };
  return { type: kind.type, [kind.crab]: id, ...(kind.detail && { [kind.detail]: kind.values[code % DETAILS] }), ...at };
}

/**
 * Copy a snapshot into a guest's display world. Where crabs and known urchins have to go is
 * returned, not applied, so the caller can move the drawn ones there smoothly.
 * @param {import('../systems/world.js').World} world
 * @param {Snapshot} snap
 * @returns {{crabs: ({x: number, y: number} | null)[], urchins: UrchinState[] | null}} By crab id (null: it stays) and by urchin (null: nothing new).
 */
export function applySnapshot(world, snap) {
  world.time = snap.time;
  snap.crabs.forEach((s, id) => {
    const c = world.crabs[id];
    if (c) applyCrab(c, s);
  });
  if (snap.pickups) world.pickups.items = snap.pickups.map((p, n) => ({ id: n, ...p, r: PICKUPS.radius }));
  if (snap.urchins) {
    // A known urchin stays where it is drawn; a new one starts at its place.
    const known = new Map(world.urchins.items.map((u) => [u.id, u]));
    world.urchins.items = snap.urchins.map((s) => Object.assign(known.get(s.id) ?? createUrchin(s.id, s.x, s.y), { stun: s.stun, stunTotal: s.stunTotal, push: s.push && { ...s.push } }));
  }
  return { crabs: snap.crabs.map((s) => s.placed && { x: s.placed.x, y: s.placed.y }), urchins: snap.urchins };
}

/** @param {import('../entities/crab.js').Crab} c @param {CrabState} s */
function applyCrab(c, s) {
  const { placed, attack, ...state } = s;
  const startsSpin = s.spinning && !c.spinning;
  Object.assign(c, state);
  if (placed) {
    c.aim = placed.aim;
    c.hp = placed.hp;
    c.ammo = placed.ammo;
  }
  if (startsSpin) c.spinAngle = c.aim; // a spin starts at the aim; extrapolate keeps turning it
  c.attack = attack && { ...chargedAttack(c, attack.kind, attack.charge), t: attack.t };
  if (attack) c.cooldown = attackCooldown(attack.t);
}

/**
 * Guests: move the crabs' timers forward between snapshots (spin angle, attacks, stuns,
 * cooldowns), so fast animations stay smooth.
 * @param {import('../systems/world.js').World} world
 * @param {number} dt
 */
export function extrapolate(world, dt) {
  world.time += dt;
  for (const c of world.crabs) {
    if (!c.alive) {
      c.deadTime += dt;
      continue;
    }
    if (c.spinning) c.spinAngle += (c.spinDir * Math.PI * 2 * dt) / ATTACKS.spin.turnTime;
    if (c.attack) c.attack.t = Math.min(c.attack.t + dt, ATTACKS[c.attack.kind].duration);
    c.stun = Math.max(0, c.stun - dt);
    c.cooldown = Math.max(0, c.cooldown - dt);
  }
}
