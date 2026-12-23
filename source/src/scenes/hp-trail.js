// Health bar animations, pure state per crab fed with the current health every frame, so they
// work the same on the host and on guests (health comes from snapshots):
// - Heal: the added part shows light green while it fills up, then turns normal green a moment
//   later. Several heals in a row add up to one light part that settles after the last one.
// - Damage: the lost part shows red for a moment, then drains away. Several hits in a row add up
//   to one red part that drains after the last one.

import { DAMAGE_FX, HEAL_FX } from '../config.js';

/**
 * Health values of one bar: [0, settled] is drawn normal green, [settled, grown] light green,
 * [grown, lost] red.
 * @typedef {{settled: number, grown: number, hold: number, lost: number, lostHold: number}} HpTrail
 */

/** @param {number} hp @returns {HpTrail} */
export const createHpTrail = (hp) => ({ settled: hp, grown: hp, hold: 0, lost: hp, lostHold: 0 });

/**
 * Follow the crab's health for one frame.
 * @param {HpTrail} trail
 * @param {number} hp Current health.
 * @param {number} maxHp
 * @param {number} dt
 * @returns {HpTrail} The same trail, updated.
 */
export function updateHpTrail(trail, hp, maxHp, dt) {
  if (hp < trail.grown) {
    // A hit: what the bar showed down to the new health turns red (on top of any red already there).
    trail.lost = Math.max(trail.lost, trail.grown);
    trail.lostHold = DAMAGE_FX.hold;
    trail.grown = hp; // damage eats the bar from the top, light part first
    if (hp < trail.settled) trail.settled = hp;
  } else if (trail.lost > trail.grown) {
    trail.lostHold -= dt;
    if (trail.lostHold <= 0) trail.lost = Math.max(trail.grown, trail.lost - DAMAGE_FX.drainSpeed * maxHp * dt);
  }
  if (trail.grown < hp) {
    // Refill: the light part grows towards the new health; the hold starts once it gets there.
    trail.grown = Math.min(hp, trail.grown + HEAL_FX.fillSpeed * maxHp * dt);
    trail.hold = HEAL_FX.hold;
  } else if (trail.settled < trail.grown) {
    trail.hold -= dt;
    if (trail.hold <= 0) trail.settled = trail.grown;
  }
  if (trail.lost < trail.grown) trail.lost = trail.grown; // a heal covers the red part
  return trail;
}
