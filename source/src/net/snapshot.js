// Binary snapshot of the combat world, sent by the host ~20 times per second.
// Layout (Float32): [tick, time, crabCount, pickupCount, urchinCount, CRAB_FIELDS * crabs, (kind, x, y) * pickups, (id, x, y, stun, stunTotal) * urchins]
// Crabs are in lineup order (the same ids on every machine). Pure: tested in tests/net.test.js.

import { ATTACKS, PICKUPS } from '../config.js';
import { createUrchin } from '../systems/urchins.js';

const ATTACK_KINDS = /** @type {const} */ ([null, 'stab', 'slash']);
const PICKUP_KINDS = /** @type {const} */ (['heal', 'fury']);
const FLAG_ALIVE = 1;
const FLAG_SPINNING = 2;
const FLAG_SPIN_WANTED = 4;
const FLAG_COUNTERCLOCKWISE = 8;
const FLAG_FURY = 16; // fury on (guests only draw it)
const FLAG_SHIELD = 32; // slash bubble on (guests only draw it)
const FLAG_CHAINED = 64; // grey chains card on (guests only draw it)
const CRAB_FIELDS = 16;
const URCHIN_FIELDS = 5;
const HEADER = 5;

/**
 * @typedef {object} CrabState
 * @property {number} x @property {number} y @property {number} aim
 * @property {number} hp @property {number} maxHp @property {number} ammo
 * @property {boolean} alive @property {boolean} spinning @property {boolean} spinWanted @property {number} spinDir
 * @property {number} fury Above 0 while fury is on (1 on guests: only drawn).
 * @property {number} shield Above 0 while the slash bubble is on (1 on guests: only drawn).
 * @property {number} chains Above 0 while chained (1 on guests: only drawn).
 * @property {number} stun @property {number} stunTotal @property {number} spinAngle
 * @property {{kind: 'stab' | 'slash', t: number, extend: number, arc: number} | null} attack
 * @property {number} cooldown @property {number} deadTime
 */
/** @typedef {{tick: number, time: number, crabs: CrabState[], pickups: {kind: 'heal' | 'fury', x: number, y: number}[], urchins: {id: number, x: number, y: number, stun: number, stunTotal: number}[]}} Snapshot */

/**
 * @param {import('../systems/world.js').World} world
 * @param {number} tick Increasing counter, so receivers can drop out-of-date snapshots.
 */
export function encodeSnapshot(world, tick) {
  const { crabs } = world;
  const items = world.pickups.items;
  const urchins = world.urchins.items;
  const out = new Float32Array(HEADER + crabs.length * CRAB_FIELDS + items.length * 3 + urchins.length * URCHIN_FIELDS);
  let i = 0;
  out[i++] = tick;
  out[i++] = world.time;
  out[i++] = crabs.length;
  out[i++] = items.length;
  out[i++] = urchins.length;
  for (const c of crabs) {
    out[i++] = c.x;
    out[i++] = c.y;
    out[i++] = c.aim;
    out[i++] = c.hp;
    out[i++] = c.maxHp;
    out[i++] = c.ammo;
    out[i++] = (c.alive ? FLAG_ALIVE : 0) | (c.spinning ? FLAG_SPINNING : 0) | (c.spinWanted ? FLAG_SPIN_WANTED : 0) | (c.spinDir < 0 ? FLAG_COUNTERCLOCKWISE : 0) | (c.fury > 0 ? FLAG_FURY : 0) | (c.shield > 0 ? FLAG_SHIELD : 0) | (c.chains > 0 ? FLAG_CHAINED : 0);
    out[i++] = c.stun;
    out[i++] = c.stunTotal;
    out[i++] = c.spinAngle;
    out[i++] = ATTACK_KINDS.indexOf(c.attack?.kind ?? null);
    out[i++] = c.attack?.t ?? 0;
    out[i++] = c.attack?.extend ?? 0;
    out[i++] = c.attack?.arc ?? 0;
    out[i++] = c.cooldown;
    out[i++] = c.deadTime;
  }
  for (const p of items) {
    out[i++] = PICKUP_KINDS.indexOf(p.kind);
    out[i++] = p.x;
    out[i++] = p.y;
  }
  for (const u of urchins) {
    out[i++] = u.id;
    out[i++] = u.x;
    out[i++] = u.y;
    out[i++] = u.stun;
    out[i++] = u.stunTotal;
  }
  return out;
}

/**
 * @param {Uint8Array | Float32Array} data
 * @returns {Snapshot}
 */
export function decodeSnapshot(data) {
  // Copy into an aligned buffer: received bytes may start at any offset.
  const f = data instanceof Float32Array ? data : new Float32Array(data.slice().buffer);
  let i = 0;
  const tick = f[i++];
  const time = f[i++];
  const crabCount = f[i++];
  const pickupCount = f[i++];
  const urchinCount = f[i++];
  /** @type {CrabState[]} */
  const crabs = [];
  for (let n = 0; n < crabCount; n++) {
    const x = f[i++];
    const y = f[i++];
    const aim = f[i++];
    const hp = f[i++];
    const maxHp = f[i++];
    const ammo = f[i++];
    const flags = f[i++];
    const stun = f[i++];
    const stunTotal = f[i++];
    const spinAngle = f[i++];
    const kind = ATTACK_KINDS[f[i++]] ?? null;
    const t = f[i++];
    const extend = f[i++];
    const arc = f[i++];
    const cooldown = f[i++];
    const deadTime = f[i++];
    crabs.push({
      x, y, aim, hp, maxHp, ammo, stun, stunTotal, spinAngle, cooldown, deadTime,
      alive: (flags & FLAG_ALIVE) !== 0,
      spinning: (flags & FLAG_SPINNING) !== 0,
      spinWanted: (flags & FLAG_SPIN_WANTED) !== 0,
      spinDir: flags & FLAG_COUNTERCLOCKWISE ? -1 : 1,
      fury: flags & FLAG_FURY ? 1 : 0,
      shield: flags & FLAG_SHIELD ? 1 : 0,
      chains: flags & FLAG_CHAINED ? 1 : 0,
      attack: kind ? { kind, t, extend, arc } : null
    });
  }
  const pickups = [];
  for (let n = 0; n < pickupCount; n++) {
    const kind = PICKUP_KINDS[f[i++]] ?? 'heal';
    pickups.push({ kind, x: f[i++], y: f[i++] });
  }
  const urchins = [];
  for (let n = 0; n < urchinCount; n++) urchins.push({ id: f[i++], x: f[i++], y: f[i++], stun: f[i++], stunTotal: f[i++] });
  return { tick, time, crabs, pickups, urchins };
}

/**
 * Copy a snapshot into a guest's display world. Positions are returned, not applied, so the
 * caller can move the drawn crabs smoothly towards them.
 * @param {import('../systems/world.js').World} world
 * @param {Snapshot} snap
 * @returns {{x: number, y: number}[]} Target position of each crab.
 */
export function applySnapshot(world, snap) {
  world.time = snap.time;
  snap.crabs.forEach((s, id) => {
    const c = world.crabs[id];
    if (!c) return;
    const { x, y, ...rest } = s;
    Object.assign(c, rest);
  });
  world.pickups.items = snap.pickups.map((p, n) => ({ id: n, kind: p.kind, x: p.x, y: p.y, r: PICKUPS.radius }));
  // A known urchin stays where it is drawn (the caller moves it smoothly too); a new one starts at its place.
  const known = new Map(world.urchins.items.map((u) => [u.id, u]));
  world.urchins.items = snap.urchins.map((s) => Object.assign(known.get(s.id) ?? createUrchin(s.id, s.x, s.y), { stun: s.stun, stunTotal: s.stunTotal }));
  return snap.crabs.map((s) => ({ x: s.x, y: s.y }));
}

/**
 * Guests: move the display world forward between snapshots (spin angle, attack and stun timers),
 * so fast animations stay smooth. The next snapshot overwrites these values.
 * @param {import('../systems/world.js').World} world
 * @param {number} dt
 */
export function extrapolate(world, dt) {
  world.time += dt;
  for (const u of world.urchins.items) {
    u.stun = Math.max(0, u.stun - dt);
  }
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
