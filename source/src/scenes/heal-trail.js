// Health bar heal animation: the part of the bar a heal adds shows light green while it fills
// up, then turns normal green a moment later. Pure state per crab, fed with the current health
// every frame, so it works the same on the host and on guests (health comes from snapshots).
// Several heals in a row add up to one light green segment that settles after the last one.

import { HEAL_FX } from '../config.js';

/**
 * Health values of one bar: [0, settled] is drawn normal green, [settled, grown] light green.
 * @typedef {{settled: number, grown: number, hold: number}} HealTrail
 */

/** @param {number} hp @returns {HealTrail} */
export const createHealTrail = (hp) => ({ settled: hp, grown: hp, hold: 0 });

/**
 * Follow the crab's health for one frame.
 * @param {HealTrail} trail
 * @param {number} hp Current health.
 * @param {number} maxHp
 * @param {number} dt
 * @returns {HealTrail} The same trail, updated.
 */
export function updateHealTrail(trail, hp, maxHp, dt) {
  // Damage eats the bar from the top, light part first.
  if (hp < trail.grown) trail.grown = hp;
  if (hp < trail.settled) trail.settled = hp;
  if (trail.grown < hp) {
    // Refill: the light part grows towards the new health; the hold starts once it gets there.
    trail.grown = Math.min(hp, trail.grown + HEAL_FX.fillSpeed * maxHp * dt);
    trail.hold = HEAL_FX.hold;
  } else if (trail.settled < trail.grown) {
    trail.hold -= dt;
    if (trail.hold <= 0) trail.settled = trail.grown;
  }
  return trail;
}
