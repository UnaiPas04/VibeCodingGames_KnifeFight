// Crab entity: body, knife, health, ammo, attacks and timers.
// Plain data + pure functions (no canvas, no DOM) so it can be unit tested.

import { AMMO, ARENA, ATTACKS, CRAB, KNIFE, PICKUPS } from '../config.js';
import { approach } from '../core/math.js';

const TAU = Math.PI * 2;

/**
 * What a crab wants to do this step, from a human or a bot.
 * @typedef {object} Intent
 * @property {number} moveX Each axis in [-1, 1].
 * @property {number} moveY
 * @property {number} aim Radians, where the crab points.
 * @property {boolean} stab Start a stab (left button released).
 * @property {boolean} slash Start a slash (right button released).
 * @property {boolean} spin Spin while wanted (the mouse wheel keeps turning).
 * @property {number} spinDir 1 clockwise, -1 counterclockwise.
 * @property {'stab' | 'slash' | null} preview Attack being aimed (button held): only drawn, no effect on rules.
 */

/**
 * Multipliers changed by upgrade cards. 1 (or 0 for lifesteal) is the base value.
 * @typedef {object} CrabStats
 * @property {number} damageMul Red knives.
 * @property {number} reloadMul Red claws.
 * @property {number} speedMul Golden claws.
 * @property {number} knifeScale Cyan knives: size and reach of every attack.
 * @property {number} lifesteal Green knives: share of dealt damage healed.
 * @property {number} damageTakenMul Bubble shield.
 */

/** @typedef {'rest' | 'stab' | 'slash' | 'spin'} KnifeMode */
/** @typedef {{angle: number, offset: number, length: number, mode: KnifeMode}} KnifePose */
/** @typedef {{kind: 'stab' | 'slash', t: number}} Attack */
/** @typedef {{type: string, [key: string]: any}} GameEvent  World output, re-emitted on the event bus by the scene. */

/** @returns {Intent} */
export const idleIntent = () => ({ moveX: 0, moveY: 0, aim: 0, stab: false, slash: false, spin: false, spinDir: 1, preview: /** @type {'stab' | 'slash' | null} */ (null) });

/** @returns {CrabStats} */
export const baseStats = () => ({ damageMul: 1, reloadMul: 1, speedMul: 1, knifeScale: 1, lifesteal: 0, damageTakenMul: 1 });

/**
 * @param {object} options
 * @param {number} options.id
 * @param {string} [options.name]
 * @param {string} options.color
 * @param {number} options.x
 * @param {number} options.y
 * @param {number} [options.aim]
 * @param {boolean} [options.bot]
 */
export function createCrab({ id, name = '', color, x, y, aim = 0, bot = false, armed = true }) {
  return {
    id,
    name,
    color,
    bot,
    armed, // has a knife (practice bots may not): without it the crab cannot hurt, attack nor spin
    x,
    y,
    vx: 0,
    vy: 0,
    wantVx: 0, // velocity the controls ask for this step (the arena wall slides the crab where they push)
    wantVy: 0,
    r: CRAB.radius,
    aim,
    hp: CRAB.maxHp,
    maxHp: CRAB.maxHp,
    ammo: AMMO.max,
    alive: true,
    deadTime: 0, // seconds since death, for the fade out
    cooldown: 0, // counts down from the longest attack cooldown after each mouse attack (see cooldownLeft)
    stun: 0, // cannot move nor attack while > 0 (lifted off the ground)
    stunTotal: 0, // length of the current stun, for the lift animation
    slashBonus: 0, // speed bonus time after a slash hit
    fury: 0, // reload bonus time
    inRing: false, // inside the outer ring (faster); set by the world every step
    /** @type {Attack | null} */
    attack: null,
    spinning: false,
    spinAngle: 0,
    spinTurn: 0, // seconds into the current paid turn
    spinDir: 1, // 1 clockwise, -1 counterclockwise
    spinDry: false, // ran out of ammo while spinning: needs ATTACKS.spin.minAmmo to spin again
    spinWanted: false, // the player wants to spin (the ammo bar blinks when it cannot)
    /** @type {'stab' | 'slash' | null} */
    preview: null, // attack being aimed, for the preview drawing
    /** Attack asked for while not allowed yet; fires if it becomes allowed within ATTACKS.buffer. */
    /** @type {{kind: 'stab' | 'slash', time: number} | null} */
    queued: null,
    stats: baseStats(),
    /** Knife pose at the start of the step: hits are swept from it to the current pose. */
    /** @type {KnifePose | null} */
    prevKnife: null,
    /** Ids of crabs this knife is touching: a knife hurts again only after the contact ends. */
    touching: new Set()
  };
}

/** @typedef {ReturnType<typeof createCrab>} Crab */

/**
 * Current top speed. Temporary bonuses add up as shares of the base speed
 * (the crab's own speed with its permanent upgrades).
 * @param {Crab} c
 */
export function crabSpeed(c) {
  let bonus = 0;
  if (c.spinning) bonus += ATTACKS.spin.speedBonus;
  if (c.slashBonus > 0) bonus += ATTACKS.slash.speedBonus;
  if (c.inRing) bonus += ARENA.ringSpeedBonus;
  return CRAB.speed * c.stats.speedMul * (1 + bonus);
}

/** Ammo per second with every bonus applied. @param {Crab} c */
export function reloadRate(c) {
  return AMMO.reload * c.stats.reloadMul * (c.fury > 0 ? 1 + PICKUPS.fury.reloadBonus : 1);
}

/** Height above the ground while lifted by a stun: 0 on the ground, peak mid-stun. @param {Crab} c @param {number} peak */
export function liftHeight(c, peak) {
  if (c.stun <= 0 || c.stunTotal <= 0) return 0;
  return Math.sin(Math.PI * (1 - c.stun / c.stunTotal)) * peak;
}

/** Blade length with the knife size applied. @param {Crab} c */
export const knifeLength = (c) => KNIFE.length * c.stats.knifeScale;

/**
 * Farthest point a mouse attack reaches, measured from the crab's center.
 * @param {Crab} c
 * @param {'stab' | 'slash'} kind
 */
export const attackReach = (c, kind) => c.r + KNIFE.gap + knifeLength(c) * (1 + ATTACKS[kind].extend);

/**
 * Could a mouse attack start right now (used to dim the preview)?
 * @param {Crab} c
 * @param {'stab' | 'slash'} kind
 */
export const canAttack = (c, kind) => c.alive && c.armed && c.stun <= 0 && !c.spinning && !c.attack && cooldownLeft(c, kind) <= 0 && c.ammo >= ATTACKS[kind].cost;

/** The longest mouse attack cooldown: what c.cooldown restarts from after each attack. */
const LONGEST_COOLDOWN = Math.max(ATTACKS.stab.cooldown, ATTACKS.slash.cooldown);

/**
 * Seconds until this kind of attack is allowed again (0 or less: allowed). One timer serves both
 * kinds: each one is ready when the time since the last attack reaches its own cooldown.
 * @param {Crab} c
 * @param {'stab' | 'slash'} kind
 */
export const cooldownLeft = (c, kind) => c.cooldown - (LONGEST_COOLDOWN - ATTACKS[kind].cooldown);

/**
 * Where the knife is now: angle, how far it is pushed out, and which move it belongs to.
 * @param {Crab} c
 * @returns {KnifePose}
 */
export function knifePose(c) {
  const length = knifeLength(c);
  if (c.spinning) return { angle: c.spinAngle, offset: 0, length, mode: 'spin' };
  if (c.attack?.kind === 'stab') {
    const p = c.attack.t / ATTACKS.stab.duration;
    const outAndBack = p < 0.5 ? p * 2 : (1 - p) * 2;
    return { angle: c.aim, offset: ATTACKS.stab.extend * length * outAndBack, length, mode: 'stab' };
  }
  if (c.attack?.kind === 'slash') {
    const p = c.attack.t / ATTACKS.slash.duration;
    const angle = c.aim - ATTACKS.slash.arc / 2 + ATTACKS.slash.arc * p;
    // Out fast, held out across the cone, back fast (sqrt flattens the sine's top).
    return { angle, offset: ATTACKS.slash.extend * length * Math.sqrt(Math.sin(Math.PI * p)), length, mode: 'slash' };
  }
  return { angle: c.aim, offset: 0, length, mode: 'rest' };
}

/**
 * The blade as a segment, from its base (next to the claw) to its tip.
 * @param {{x: number, y: number, r: number}} c
 * @param {KnifePose} pose
 */
export function knifeSegment(c, pose) {
  const dx = Math.cos(pose.angle);
  const dy = Math.sin(pose.angle);
  const base = c.r + KNIFE.gap + pose.offset;
  return { x1: c.x + dx * base, y1: c.y + dy * base, x2: c.x + dx * (base + pose.length), y2: c.y + dy * (base + pose.length) };
}

/**
 * Advance one crab by one step: timers, spin, attacks, ammo and movement.
 * Arena bounds and hits are handled by the world.
 * @param {Crab} c
 * @param {Intent} intent
 * @param {number} dt
 * @param {GameEvent[]} events Output: 'attack' events.
 */
export function updateCrab(c, intent, dt, events) {
  if (!c.alive) {
    c.deadTime += dt;
    return;
  }
  c.prevKnife = knifePose(c);
  c.cooldown = Math.max(0, c.cooldown - dt);
  c.stun = Math.max(0, c.stun - dt);
  c.slashBonus = Math.max(0, c.slashBonus - dt);
  c.fury = Math.max(0, c.fury - dt);
  c.spinWanted = intent.spin;
  c.spinDir = intent.spinDir < 0 ? -1 : 1;
  c.preview = intent.preview;
  const stunned = c.stun > 0;

  if (c.attack) {
    c.attack.t += dt;
    const duration = ATTACKS[c.attack.kind].duration;
    if (c.attack.t >= duration) c.attack = null;
  }

  updateSpin(c, intent.spin && !stunned && !c.attack, dt);

  // The knife points at the aim, except while a stab or slash is under way.
  if (!stunned && !c.attack) c.aim = intent.aim;

  const requested = intent.stab ? 'stab' : intent.slash ? 'slash' : null;
  if (requested) c.queued = { kind: requested, time: ATTACKS.buffer };
  if (c.queued) {
    const { kind } = c.queued;
    if (canAttack(c, kind)) {
      c.queued = null;
      c.ammo -= ATTACKS[kind].cost;
      c.attack = { kind, t: 0 };
      c.cooldown = LONGEST_COOLDOWN;
      c.touching.clear(); // a new attack is a new contact
      events.push({ type: 'attack', crab: c.id, kind });
    } else {
      c.queued.time -= dt;
      if (c.queued.time <= 0) c.queued = null;
    }
  }

  c.ammo = Math.min(AMMO.max, c.ammo + reloadRate(c) * dt);

  const canMove = !stunned && c.attack?.kind !== 'stab';
  if (!canMove) {
    c.vx = 0;
    c.vy = 0;
    c.wantVx = 0;
    c.wantVy = 0;
  } else {
    const len = Math.hypot(intent.moveX, intent.moveY);
    const k = len > 1 ? 1 / len : 1; // diagonals are not faster
    const speed = crabSpeed(c);
    c.wantVx = intent.moveX * k * speed;
    c.wantVy = intent.moveY * k * speed;
    c.vx = approach(c.vx, c.wantVx, CRAB.accel * dt);
    c.vy = approach(c.vy, c.wantVy, CRAB.accel * dt);
  }
  c.x += c.vx * dt;
  c.y += c.vy * dt;
}

/**
 * Spin while held: every full turn costs ammo. Running dry stops it until minAmmo is back;
 * a stun or a mouse attack only pauses it (it resumes as soon as one turn can be paid).
 * @param {Crab} c
 * @param {boolean} wanted
 * @param {number} dt
 */
function updateSpin(c, wanted, dt) {
  const spin = ATTACKS.spin;
  if (!wanted || !c.armed) {
    c.spinning = false;
    return;
  }
  if (!c.spinning) {
    if (c.ammo < (c.spinDry ? spin.minAmmo : spin.costPerTurn)) return;
    c.spinDry = false;
    c.spinning = true;
    c.spinAngle = c.aim;
    c.spinTurn = 0;
    c.ammo -= spin.costPerTurn;
    c.touching.clear();
    return;
  }
  c.spinAngle = (c.spinAngle + (c.spinDir * TAU * dt) / spin.turnTime) % TAU;
  c.spinTurn += dt;
  while (c.spinTurn >= spin.turnTime) {
    c.spinTurn -= spin.turnTime;
    if (c.ammo < spin.costPerTurn) {
      c.spinning = false;
      c.spinDry = true;
      return;
    }
    c.ammo -= spin.costPerTurn;
  }
}

/**
 * Why a crab that wants to spin is not spinning, or null when it is (or it does not want to).
 * @param {Crab} c
 * @returns {'stunned' | 'attacking' | 'no-ammo' | 'dead' | null}
 */
export function spinBlockReason(c) {
  if (!c.spinWanted || c.spinning) return null;
  if (!c.alive) return 'dead';
  if (c.stun > 0) return 'stunned';
  if (c.attack) return 'attacking';
  return 'no-ammo';
}

/**
 * Take damage; returns the damage really taken.
 * @param {Crab} c
 * @param {number} amount Before the victim's own multipliers.
 */
export function damageCrab(c, amount) {
  const taken = Math.min(c.hp, amount * c.stats.damageTakenMul);
  c.hp -= taken;
  if (c.hp <= 0) {
    c.hp = 0;
    c.alive = false;
    c.spinning = false;
    c.attack = null;
    c.vx = 0;
    c.vy = 0;
  }
  return taken;
}

/** @param {Crab} c @param {number} amount */
export function healCrab(c, amount) {
  if (c.alive) c.hp = Math.min(c.maxHp, c.hp + amount);
}

/**
 * Stop moving and attacking for a while (stab hit). Drawn as a lift off the ground. A crab already
 * in the air is not stunned again: only a stab on the ground stuns.
 * @param {Crab} c
 * @param {number} time
 */
export function stunCrab(c, time) {
  if (c.stun > 0) return; // already lifted in the air: a new stun only lands on the ground
  c.stun = time;
  c.stunTotal = time;
  c.spinning = false;
  c.attack = null;
  c.vx = 0;
  c.vy = 0;
}
