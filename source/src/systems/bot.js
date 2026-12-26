// Bot brains: turn the world into an Intent, like a human's input would. Pure logic (uses the seeded rng).

import { ATTACKS, BOT, BOT_LEVELS, KNIFE } from '../config.js';
import { attackReach, idleIntent, knifeLength } from '../entities/crab.js';

/** @typedef {keyof typeof BOT_LEVELS} BotLevel */

/** Difficulty names, in menu order (BOT_LEVELS[level].order: config keys are alphabetical). */
export const BOT_LEVEL_NAMES = /** @type {BotLevel[]} */ (Object.keys(BOT_LEVELS)).sort((a, b) => BOT_LEVELS[a].order - BOT_LEVELS[b].order);


/** @param {BotLevel} level */
export function createBrain(level) {
  const skill = BOT_LEVELS[level];
  if (!skill) throw new Error(`Unknown bot level: ${level}`);
  return {
    skill,
    think: 0, // seconds until the next decision
    strafe: 1, // side the bot circles around its target
    spinFor: 0, // seconds left holding a spin
    aimError: 0,
    /** @type {import('../entities/crab.js').Intent} */
    intent: idleIntent()
  };
}

/** @typedef {ReturnType<typeof createBrain>} Brain */

/**
 * Decide what the bot crab does this step. Attacks are only requested on decision steps.
 * @param {Brain} brain
 * @param {import('../entities/crab.js').Crab} self
 * @param {import('../entities/crab.js').Crab[]} crabs
 * @param {import('./pickups.js').Pickup[]} pickups
 * @param {number} dt
 * @param {import('../core/rng.js').Rng} rng
 * @param {import('./urchins.js').Urchin[]} [urchins] They steer away from the close ones.
 * @returns {import('../entities/crab.js').Intent}
 */
export function botIntent(brain, self, crabs, pickups, dt, rng, urchins = []) {
  const intent = brain.intent;
  intent.stab = false;
  intent.slash = false;
  brain.spinFor = Math.max(0, brain.spinFor - dt);
  intent.spin = brain.spinFor > 0;

  const target = nearest(self, crabs.filter((c) => c.alive && c !== self));
  if (!target) {
    intent.moveX = 0;
    intent.moveY = 0;
    intent.spin = false;
    return intent;
  }

  const dx = target.x - self.x;
  const dy = target.y - self.y;
  const dist = Math.hypot(dx, dy);
  intent.aim = Math.atan2(dy, dx) + brain.aimError;

  brain.think -= dt;
  if (brain.think > 0) return intent;
  brain.think = rng.range(brain.skill.thinkMin, brain.skill.thinkMax);
  brain.aimError = rng.range(-brain.skill.aimError, brain.skill.aimError);
  if (rng.chance(0.15)) brain.strafe = -brain.strafe;

  // Low on health: go for the nearest heal if there is one.
  const heal = self.hp < self.maxHp * BOT.healBelow ? nearest(self, pickups.filter((p) => p.kind === 'heal')) : null;
  const gap = dist - self.r - target.r;
  const blade = KNIFE.gap + knifeLength(self);
  let mx = 0;
  let my = 0;
  if (heal) {
    mx = heal.x - self.x;
    my = heal.y - self.y;
  } else {
    // Close in, keep some distance, and circle around the target.
    const toward = gap > BOT.keepDistance ? 1 : gap < BOT.keepDistance * 0.5 ? -0.6 : 0;
    const nx = dx / (dist || 1);
    const ny = dy / (dist || 1);
    mx = nx * toward - ny * brain.strafe * 0.7;
    my = ny * toward + nx * brain.strafe * 0.7;
  }
  const threat = nearest(self, urchins);
  if (threat) {
    const away = Math.hypot(self.x - threat.x, self.y - threat.y) || 1;
    if (away - self.r - threat.r < BOT.urchinGap) {
      // Directly away counts as much as where it was going: it goes around.
      const go = Math.hypot(mx, my) || 1;
      mx = mx / go + (self.x - threat.x) / away;
      my = my / go + (self.y - threat.y) / away;
    }
  }
  const len = Math.hypot(mx, my) || 1;
  intent.moveX = brain.skill.moves ? mx / len : 0;
  intent.moveY = brain.skill.moves ? my / len : 0;
  if (!self.armed) return intent; // knifeless practice bots never attack nor spin

  const stabReach = attackReach(self, 'stab') - self.r;
  const slashReach = attackReach(self, 'slash') - self.r;
  if (gap < blade * 1.2 && self.ammo > 60 && rng.chance(brain.skill.spinChance)) {
    brain.spinFor = rng.range(BOT.spinMin, BOT.spinMax);
    intent.spin = true;
  } else if (!intent.spin && gap < stabReach && rng.chance(brain.skill.attackChance)) {
    if (gap < slashReach * 0.8) intent.slash = true;
    else intent.stab = true;
  }
  return intent;
}

/**
 * @template {{x: number, y: number}} T
 * @param {{x: number, y: number}} from
 * @param {T[]} list
 * @returns {T | null}
 */
function nearest(from, list) {
  let best = null;
  let bestD = Infinity;
  for (const item of list) {
    const d = (item.x - from.x) ** 2 + (item.y - from.y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = item;
    }
  }
  return best;
}
