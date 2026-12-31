// Crab entity: body, knife, health, ammo, attacks and timers.
// Plain data + pure functions (no canvas, no DOM) so it can be unit tested.

import { AMMO, ARENA, ATTACKS, CARDS, CRAB, KNIFE, PICKUPS } from '../config.js';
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
 * @property {'stab' | 'slash' | null} preview Attack being aimed (button held): drawn, and aiming charges the attack.
 * @property {boolean} emote Show the happy face (it does nothing else).
 */

/**
 * What cards change. 1 (0 for lifesteal and weakness, false for bubble and steady) is the base value.
 * @typedef {object} CrabStats
 * @property {number} damageMul Red knives.
 * @property {number} reloadMul Red claws.
 * @property {number} speedMul Golden claws.
 * @property {number} knifeScale Cyan knives: size and reach of every attack.
 * @property {number} lifesteal Green knives: share of dealt damage healed.
 * @property {boolean} bubble Bubble card: the shield is on the whole round (see isShielded).
 * @property {number} weakness Target: share of extra damage taken, of what the shield lets through.
 * @property {boolean} steady Anchor: cannot be pushed nor stunned.
 */

/** @typedef {'rest' | 'stab' | 'slash' | 'spin'} KnifeMode */
/** @typedef {{angle: number, offset: number, length: number, mode: KnifeMode}} KnifePose */
/** @typedef {{kind: 'stab' | 'slash', t: number, extend: number, arc: number, charge?: number, x?: number, y?: number}} Attack  extend: knife travel, in knife lengths; arc: slash cone (radians); charge: 0 to 1; x, y: where the crab started it. */
/** @typedef {{dx: number, dy: number, time: number}} Push  Being pushed along (dx, dy), its whole way, for `time` more seconds. */
/** @typedef {{type: string, [key: string]: any}} GameEvent  World output, re-emitted on the event bus by the scene. */

/** @returns {Intent} */
export const idleIntent = () => ({ moveX: 0, moveY: 0, aim: 0, stab: false, slash: false, spin: false, spinDir: 1, preview: /** @type {'stab' | 'slash' | null} */ (null), emote: false });

/** @returns {CrabStats} */
export const baseStats = () => ({ damageMul: 1, reloadMul: 1, speedMul: 1, knifeScale: 1, lifesteal: 0, bubble: false, weakness: 0, steady: false });

/**
 * @param {object} options
 * @param {number} options.id
 * @param {string} [options.name]
 * @param {string} options.color
 * @param {number} options.x
 * @param {number} options.y
 * @param {number} [options.aim]
 * @param {boolean} [options.bot]
 * @param {boolean} [options.armed] Has a knife (knifeless practice bots: false).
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
    chains: 0, // grey chains card: cannot move while > 0, but still aims, attacks and spins
    /** Slash hit. Cannot walk meanwhile. */
    /** @type {Push | null} */
    push: null,
    slashBonus: 0, // speed bonus time after a slash hit
    shield: 0, // bubble shield time left after a slash hit (see isShielded)
    fury: 0, // reload bonus time
    stingSafe: 0, // no sea urchin stings it while > 0 (it was just stung)
    cards: 0, // cards picked so far (more cards, more urchins)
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
    /** @type {'stab' | 'slash' | null} */
    aimKind: null, // attack being charged (button held)...
    aimTime: 0, // ...for this many seconds: more reach (and a wider slash), see attackCharge
    /** Attack asked for while not allowed yet; fires if it becomes allowed within ATTACKS.buffer. */
    /** @type {{kind: 'stab' | 'slash', time: number, aimed: number} | null} */
    queued: null,
    stats: baseStats(),
    /** Knife pose at the start of the step: hits are swept from it to the current pose. */
    /** @type {KnifePose | null} */
    prevKnife: null,
    /** Ids of crabs this knife is touching: a knife hurts again only after the contact ends. */
    touching: new Set(),
    /** Ids of the urchins the attack under way already moved. */
    /** @type {Set<number>} */
    movedUrchins: new Set()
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

/** Height above the ground while lifted by a stun: 0 on the ground, peak mid-stun. @param {{stun: number, stunTotal: number}} c A crab or an urchin. @param {number} peak */
export function liftHeight(c, peak) {
  if (c.stun <= 0 || c.stunTotal <= 0) return 0;
  return Math.sin(Math.PI * (1 - c.stun / c.stunTotal)) * peak;
}

/** Blade length with the knife size applied. @param {Crab} c */
export const knifeLength = (c) => KNIFE.length * c.stats.knifeScale;

/**
 * How charged an attack aimed for some seconds is: 0 (a quick click) to 1 (aimed chargeTime or more).
 * @param {'stab' | 'slash'} kind
 * @param {number} aimed Seconds.
 */
export const attackCharge = (kind, aimed) => Math.min(Math.max(aimed, 0) / ATTACKS[kind].chargeTime, 1);

/**
 * Farthest point a mouse attack reaches, measured from the crab's center. The longer it was
 * aimed, the further: up to +chargeReach after chargeTime seconds.
 * @param {Crab} c
 * @param {'stab' | 'slash'} kind
 * @param {number} [aimed] Seconds the attack was aimed.
 */
export function attackReach(c, kind, aimed = 0) {
  const base = c.r + KNIFE.gap + knifeLength(c) * (1 + ATTACKS[kind].extend);
  return base * (1 + ATTACKS[kind].chargeReach * attackCharge(kind, aimed));
}

/** Cone a slash sweeps, in radians: wider the longer it was aimed. @param {number} [aimed] Seconds. */
export const slashArc = (aimed = 0) => ATTACKS.slash.arc * (1 + ATTACKS.slash.chargeArc * attackCharge('slash', aimed));

/** Seconds the crab has been aiming this kind of attack (0 for any other). @param {Crab} c @param {'stab' | 'slash'} kind */
export const aimedFor = (c, kind) => (c.aimKind === kind ? c.aimTime : 0);

/**
 * Knife travel of an attack, in knife lengths, so that it reaches attackReach.
 * @param {Crab} c
 * @param {'stab' | 'slash'} kind
 * @param {number} aimed
 */
const attackExtend = (c, kind, aimed) => (attackReach(c, kind, aimed) - c.r - KNIFE.gap) / knifeLength(c) - 1;

/**
 * A mouse attack about to start: how far and how wide it goes with this charge.
 * @param {Crab} c
 * @param {'stab' | 'slash'} kind
 * @param {number} charge 0 to 1.
 * @returns {Attack}
 */
export function chargedAttack(c, kind, charge) {
  const aimed = charge * ATTACKS[kind].chargeTime;
  return { kind, t: 0, extend: attackExtend(c, kind, aimed), arc: kind === 'slash' ? slashArc(aimed) : 0, charge, x: c.x, y: c.y };
}

/**
 * Count how long the current attack has been aimed (button held); switching or releasing starts
 * again from 0. Guests run it for their own crab too, to draw the preview.
 * @param {Crab} c
 * @param {'stab' | 'slash' | null} preview
 * @param {number} dt
 */
export function aimAttack(c, preview, dt) {
  c.aimTime = preview && preview === c.aimKind ? c.aimTime + dt : preview ? dt : 0;
  c.aimKind = preview;
}

/**
 * Could a mouse attack start right now (used to dim the preview)?
 * @param {Crab} c
 * @param {'stab' | 'slash'} kind
 */
export const canAttack = (c, kind) => c.alive && c.armed && c.stun <= 0 && !c.spinning && !c.attack && cooldownLeft(c, kind) <= 0 && c.ammo >= ATTACKS[kind].cost;

/** The longest mouse attack cooldown: what c.cooldown restarts from after each attack. */
const LONGEST_COOLDOWN = Math.max(ATTACKS.stab.cooldown, ATTACKS.slash.cooldown);

/** What c.cooldown is some seconds after an attack started. @param {number} [since] */
export const attackCooldown = (since = 0) => Math.max(0, LONGEST_COOLDOWN - since);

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
    return { angle: c.aim, offset: c.attack.extend * length * outAndBack, length, mode: 'stab' };
  }
  if (c.attack?.kind === 'slash') {
    const p = c.attack.t / ATTACKS.slash.duration;
    const angle = c.aim - c.attack.arc / 2 + c.attack.arc * p;
    // Out fast, held out across the cone, back fast (sqrt flattens the sine's top).
    return { angle, offset: c.attack.extend * length * Math.sqrt(Math.sin(Math.PI * p)), length, mode: 'slash' };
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
 * @param {GameEvent[]} events Output: 'attack' and 'emote' events.
 */
export function updateCrab(c, intent, dt, events) {
  if (!c.alive) {
    c.deadTime += dt;
    return;
  }
  if (intent.emote) events.push({ type: 'emote', crab: c.id });
  c.prevKnife = knifePose(c);
  c.cooldown = Math.max(0, c.cooldown - dt);
  c.stun = Math.max(0, c.stun - dt);
  c.chains = Math.max(0, c.chains - dt);
  c.slashBonus = Math.max(0, c.slashBonus - dt);
  c.shield = Math.max(0, c.shield - dt);
  c.fury = Math.max(0, c.fury - dt);
  c.stingSafe = Math.max(0, c.stingSafe - dt);
  c.spinWanted = intent.spin;
  c.spinDir = intent.spinDir < 0 ? -1 : 1;
  c.preview = intent.preview;
  const stunned = c.stun > 0; // no moving, attacking nor spinning

  if (c.attack) {
    c.attack.t += dt;
    const duration = ATTACKS[c.attack.kind].duration;
    if (c.attack.t >= duration) c.attack = null;
  }

  updateSpin(c, intent.spin && !stunned && !c.attack, dt);

  // The knife points at the aim, except while a stab or slash is under way.
  if (c.stun <= 0 && !c.attack) c.aim = intent.aim;

  const requested = intent.stab ? 'stab' : intent.slash ? 'slash' : null;
  // The release ends the aiming: the charge it built goes with the attack.
  if (requested) c.queued = { kind: requested, time: ATTACKS.buffer, aimed: aimedFor(c, requested) };
  aimAttack(c, intent.preview, dt);
  if (c.queued) {
    const { kind, aimed } = c.queued;
    if (canAttack(c, kind)) {
      c.queued = null;
      c.ammo -= ATTACKS[kind].cost;
      c.attack = chargedAttack(c, kind, attackCharge(kind, aimed));
      c.cooldown = attackCooldown();
      c.touching.clear(); // a new attack is a new contact
      events.push({ type: 'attack', crab: c.id, kind });
    } else {
      c.queued.time -= dt;
      if (c.queued.time <= 0) c.queued = null;
    }
  }

  c.ammo = Math.min(AMMO.max, c.ammo + reloadRate(c) * dt);

  const canMove = !stunned && !c.push && c.chains <= 0 && c.attack?.kind !== 'stab';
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
  movePushed(c, dt);
}

/**
 * Carry on with a push: fast at first, slowing down to a stop when its time is up.
 * @param {{x: number, y: number, push: Push | null}} c A crab or an urchin.
 * @param {number} dt
 */
export function movePushed(c, dt) {
  if (!c.push) return;
  const { dx, dy, time } = c.push;
  const left = Math.max(0, time - dt);
  const share = (time ** 2 - left ** 2) / ATTACKS.slash.pushTime ** 2; // of the whole way, covered this step
  c.x += dx * share;
  c.y += dy * share;
  c.push = left > 0 ? { dx, dy, time: left } : null;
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

/** Is the bubble shield on? One and the same, from the card or from a slash hit. @param {Crab} c */
export const isShielded = (c) => c.stats.bubble || c.shield > 0;

/**
 * Take damage; returns the damage really taken.
 * @param {Crab} c
 * @param {number} amount Before the victim's own multipliers.
 */
export function damageCrab(c, amount) {
  const share = (isShielded(c) ? 1 - CARDS.kinds.bubble.per : 1) * (1 + c.stats.weakness);
  const taken = Math.min(c.hp, amount * share);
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
 * Push a crab away from a point (slash hit), along the ground: it cannot walk until the push ends,
 * but it still aims, attacks and spins. A new push replaces the one under way. A steady crab stays put.
 * @param {{x: number, y: number, push: Push | null, stats?: CrabStats}} c A crab or an urchin.
 * @param {{x: number, y: number}} from
 * @param {number} distance
 * @param {number} [fallback] Direction (radians) when the crab is right on that point.
 */
export function pushCrab(c, from, distance, fallback = 0) {
  if (c.stats?.steady) return;
  const angle = c.x === from.x && c.y === from.y ? fallback : Math.atan2(c.y - from.y, c.x - from.x);
  c.push = { dx: Math.cos(angle) * distance, dy: Math.sin(angle) * distance, time: ATTACKS.slash.pushTime };
}

/**
 * Lift a body off the ground for a while; one already in the air stays as it was.
 * @param {{stun: number, stunTotal: number}} body A crab or an urchin.
 * @param {number} time
 * @returns {boolean} Whether it was lifted.
 */
export function liftBody(body, time) {
  if (body.stun > 0) return false;
  body.stun = time;
  body.stunTotal = time;
  return true;
}

/**
 * Stop moving and attacking for a while (stab hit). Drawn as a lift off the ground. A crab already
 * in the air is not stunned again: only a stab on the ground stuns. A steady crab is never stunned.
 * @param {Crab} c
 * @param {number} time
 */
export function stunCrab(c, time) {
  if (c.stats.steady) return;
  if (!liftBody(c, time)) return; // already in the air: a new stun only lands on the ground
  c.spinning = false;
  c.attack = null;
  c.vx = 0;
  c.vy = 0;
}
