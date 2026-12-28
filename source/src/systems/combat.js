// Knife hits and body pushes between crabs. Pure functions over crab data.
// Contact rule: a knife hurts a crab once per contact; it hurts again only after the contact ends.
// A slash hurts each crab once at most: its push may end the contact while the knife still sweeps.

import { ATTACKS, KNIFE } from '../config.js';
import { damageCrab, healCrab, knifePose, knifeSegment, liftBody, pushCrab, stunCrab } from '../entities/crab.js';

/** Largest angle step between two sampled knife poses when sweeping a fast knife. */
const SWEEP_STEP = 0.25;

/**
 * Squared distance from a point to a segment.
 * @param {number} px @param {number} py
 * @param {{x1: number, y1: number, x2: number, y2: number}} s
 */
export function pointSegmentDist2(px, py, s) {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - s.x1) * dx + (py - s.y1) * dy) / l2)) : 0;
  const cx = s.x1 + dx * t - px;
  const cy = s.y1 + dy * t - py;
  return cx * cx + cy * cy;
}

/** Shortest signed angle from a to b. @param {number} a @param {number} b */
const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/**
 * Does the attacker's knife touch the victim's body at any point of this step?
 * The blade is swept from its previous pose so a fast spin cannot jump over a crab.
 * @param {import('../entities/crab.js').Crab} attacker
 * @param {{x: number, y: number, r: number}} victim
 */
export function knifeTouches(attacker, victim) {
  const now = knifePose(attacker);
  const prev = attacker.prevKnife && attacker.prevKnife.mode === now.mode ? attacker.prevKnife : now;
  const turn = angleDelta(prev.angle, now.angle);
  const samples = Math.max(1, Math.ceil(Math.abs(turn) / SWEEP_STEP));
  const reach = victim.r + KNIFE.width / 2;
  for (let i = 1; i <= samples; i++) {
    const t = i / samples;
    const offset = prev.offset + (now.offset - prev.offset) * t;
    // A slash hits along the whole line from the claw to the tip (the arm carries the knife out),
    // so it covers the full sector of its preview: far out, a charged slash would skip close crabs.
    const pose = now.mode === 'slash' ? { ...now, angle: prev.angle + turn * t, offset: 0, length: now.length + offset } : { ...now, angle: prev.angle + turn * t, offset };
    if (pointSegmentDist2(victim.x, victim.y, knifeSegment(attacker, pose)) < reach * reach) return true;
  }
  return false;
}

/** Damage dealt by a knife in a given mode, before multipliers. @param {import('../entities/crab.js').KnifeMode} mode */
export function knifeDamage(mode) {
  return mode === 'rest' ? KNIFE.restDamage : ATTACKS[mode].damage;
}

/**
 * Apply every new knife contact of this step.
 * @param {import('../entities/crab.js').Crab[]} crabs
 * @param {import('../entities/crab.js').GameEvent[]} events Output: 'hit' and 'death' events.
 */
export function resolveKnifeHits(crabs, events) {
  for (const attacker of crabs) {
    if (!attacker.alive || !attacker.armed) {
      attacker.touching.clear();
      continue;
    }
    const mode = knifePose(attacker).mode;
    /** @type {Set<number>} */
    const touching = new Set(mode === 'slash' ? attacker.touching : []);
    for (const victim of crabs) {
      if (victim === attacker || !victim.alive || !knifeTouches(attacker, victim)) continue;
      touching.add(victim.id);
      if (!attacker.touching.has(victim.id)) applyHit(attacker, victim, mode, events);
    }
    attacker.touching = touching;
  }
}

/**
 * @param {import('../entities/crab.js').Crab} attacker
 * @param {import('../entities/crab.js').Crab} victim
 * @param {import('../entities/crab.js').KnifeMode} mode
 * @param {import('../entities/crab.js').GameEvent[]} events
 */
function applyHit(attacker, victim, mode, events) {
  const damage = damageCrab(victim, knifeDamage(mode) * attacker.stats.damageMul);
  healCrab(attacker, damage * attacker.stats.lifesteal);
  if (mode === 'stab' && victim.alive) stunCrab(victim, ATTACKS.stab.stun);
  if (mode === 'slash') {
    // A more charged slash makes its speed bonus and shield last longer.
    const charge = attacker.attack?.charge ?? 0;
    const time = ATTACKS.slash.bonusTime * (1 + ATTACKS.slash.chargeBonusTime * charge);
    attacker.slashBonus = time;
    if (!attacker.stats.bubble) attacker.shield = time; // the card's shield is already on
    if (victim.alive) slashPush(attacker, victim);
  }
  events.push({ type: 'hit', attacker: attacker.id, victim: victim.id, mode, damage, x: victim.x, y: victim.y });
  if (!victim.alive) events.push({ type: 'death', crab: victim.id, by: attacker.id });
}

/**
 * A slash pushes a body away from where the attacker started it (it may have moved since).
 * @param {import('../entities/crab.js').Crab} attacker
 * @param {{x: number, y: number, push: import('../entities/crab.js').Push | null}} body
 */
function slashPush(attacker, body) {
  const { attack } = attacker;
  const from = { x: attack?.x ?? attacker.x, y: attack?.y ?? attacker.y };
  pushCrab(body, from, ATTACKS.slash.push * (1 + ATTACKS.slash.chargePush * (attack?.charge ?? 0)), attacker.aim);
}

/**
 * Knives never hurt urchins: a slash pushes them and a stab lifts them, once per attack each.
 * @param {import('../entities/crab.js').Crab[]} crabs
 * @param {import('./urchins.js').Urchin[]} urchins
 */
export function moveUrchins(crabs, urchins) {
  for (const c of crabs) {
    if (!c.alive || !c.attack) {
      c.movedUrchins.clear();
      continue;
    }
    for (const u of urchins) {
      if (!u.inside || c.movedUrchins.has(u.id) || !knifeTouches(c, u)) continue;
      c.movedUrchins.add(u.id);
      if (c.attack.kind === 'slash') slashPush(c, u);
      else liftBody(u, ATTACKS.stab.stun);
    }
  }
}

/**
 * Push overlapping living bodies apart (half each).
 * @param {{x: number, y: number, r: number, alive: boolean}[]} crabs
 */
export function separateBodies(crabs) {
  for (let i = 0; i < crabs.length; i++) {
    const a = crabs[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < crabs.length; j++) {
      const b = crabs[j];
      if (!b.alive) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const overlap = a.r + b.r - d;
      if (overlap <= 0) continue;
      const nx = d > 0 ? dx / d : 1;
      const ny = d > 0 ? dy / d : 0;
      a.x -= (nx * overlap) / 2;
      a.y -= (ny * overlap) / 2;
      b.x += (nx * overlap) / 2;
      b.y += (ny * overlap) / 2;
    }
  }
}
