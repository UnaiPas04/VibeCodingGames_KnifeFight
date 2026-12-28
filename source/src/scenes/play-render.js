// Draws the Phase A combat world on the canvas (crabs from their shape art, the rest greybox).
// Reads world data, never changes it.

import { AMMO, ARENA, ATTACKS, BARS, CRAB, DAMAGE_FX, HEAL_FX, KNIFE, LIFT, MARKS, NAMES, PICKUPS, PREVIEW, SHIELD, VIEW } from '../config.js';
import { mixHex } from '../core/color.js';
import { clamp } from '../core/math.js';
import { createRng } from '../core/rng.js';
import { dieSpots } from './card-art.js';
import { CRAB_SHAPES, createWalkClock, drawCrabArt, drawOwnRing } from './crab-art.js';
import { PROP_ART, drawBubbleArt, drawChainRingArt, drawIconArt, drawMarkArt } from './prop-art.js';
import { shoreRadius, widestShore } from '../systems/arena.js';
import { aimedFor, attackReach, canAttack, isShielded, knifePose, knifeSegment, liftHeight, slashArc } from '../entities/crab.js';
import { createUrchinFacings, drawUrchin } from './urchin-art.js';
import { createHpTrail, updateHpTrail } from './hp-trail.js';

const TAU = Math.PI * 2;
/** Seconds a hit spark stays on screen. */
const SPARK_TIME = 0.25;

/**
 * Visual-only effects (hit sparks, heal animation on the health bars, walk animation), fed from
 * world events and crab positions.
 */
export function createEffects() {
  /** @type {{x: number, y: number, t: number, color: string}[]} */
  const sparks = [];
  /** @type {Map<number, import('./hp-trail.js').HpTrail>} One per crab id. */
  const heals = new Map();
  const walks = createWalkClock();
  const facings = createUrchinFacings();
  return {
    /** @param {import('../entities/crab.js').GameEvent[]} events */
    add(events) {
      for (const e of events) {
        if (e.type === 'hit') sparks.push({ x: e.x, y: e.y, t: 0, color: e.mode === 'stab' ? '#ffffff' : '#ffd6a5' });
        if (e.type === 'urchin') sparks.push({ x: e.x, y: e.y, t: 0, color: '#c58af0' });
        if (e.type === 'pickup') sparks.push({ x: e.x, y: e.y, t: 0, color: PICKUPS[/** @type {'heal'} */ (e.kind)].color });
      }
    },
    /** @param {number} dt @param {import('../entities/crab.js').Crab[]} crabs @param {import('../systems/urchins.js').Urchin[]} [urchins] */
    update(dt, crabs, urchins = []) {
      facings.update(urchins, dt);
      for (const s of sparks) s.t += dt;
      while (sparks.length && sparks[0].t > SPARK_TIME) sparks.shift();
      for (const c of crabs) {
        const trail = heals.get(c.id);
        if (trail) updateHpTrail(trail, c.hp, c.maxHp, dt);
        else heals.set(c.id, createHpTrail(c.hp));
        walks.step(c.id, c.x, c.y, dt);
      }
    },
    /** @param {number} id */
    heal: (id) => heals.get(id),
    /** Where a crab's walk animation is. @param {number} id */
    walk: walks.phase,
    /** Where an urchin looks (radians). @type {(u: import('../systems/urchins.js').Urchin) => number} */
    urchinFacing: facings.of,
    sparks
  };
}

/** @typedef {ReturnType<typeof createEffects>} Effects */

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../systems/world.js').World} world
 * @param {Effects} effects
 * @param {number} humanId Crab marked as the local player.
 */
export function drawWorld(ctx, world, effects, humanId) {
  ctx.fillStyle = VIEW.background;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawArena(ctx, world.time, world.tide);
  for (const p of world.pickups.items) {
    // About to be lost to the water: it fades.
    const { alpha, from } = PICKUPS.wetFade;
    const dry = clamp((shoreRadius(world.time, world.tide) - Math.hypot(p.x - ARENA.x, p.y - ARENA.y)) / from, 0, 1);
    ctx.globalAlpha = alpha + (1 - alpha) * dry;
    drawPickup(ctx, p, world.time);
  }
  ctx.globalAlpha = 1;
  const human = world.crabs.find((c) => c.id === humanId);
  if (human?.alive && human.preview) drawPreview(ctx, human, human.preview);
  for (const c of world.crabs) if (!c.alive) drawCrab(ctx, c, false, effects.walk(c.id), world.time);
  drawUrchins(ctx, world.urchins.items, effects.urchinFacing);
  for (const c of world.crabs) if (c.alive) drawCrab(ctx, c, c.id === humanId, effects.walk(c.id), world.time);
  for (const c of world.crabs) if (c.alive) drawBars(ctx, c, world.time, effects.heal(c.id));
  for (const s of effects.sparks) {
    const k = s.t / SPARK_TIME;
    ctx.strokeStyle = s.color;
    ctx.globalAlpha = 1 - k;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 4 + k * 10, 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Specks on the sand: fixed positions, so they never flicker (all over the island at its largest; the water covers them). */
const GRAINS = (() => {
  const rng = createRng(ARENA.grains.seed);
  return Array.from({ length: ARENA.grains.count }, () => {
    const a = rng.range(0, TAU);
    const r = Math.sqrt(rng.next()) * widestShore;
    return { x: ARENA.x + Math.cos(a) * r, y: ARENA.y + Math.sin(a) * r, size: rng.range(0.8, 1.8) };
  });
})();

/** Thickness of the wall around the water. */
const WALL_WIDTH = 3;

/** Points around the shoreline path. */
const SHORE_STEPS = 120;

/**
 * A closed wavy circle around the arena center: radius r plus waves that travel around and
 * wash in and out.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} r
 * @param {number} time
 * @param {number} phase Shifts the waves (the outer foam line lags the shore).
 */
function wavyCircle(ctx, r, time, phase) {
  const { amp, count, speed } = ARENA.waves;
  const wash = Math.sin(time * speed * 1.5 + phase) * amp * 0.5; // the whole line comes and goes
  ctx.beginPath();
  for (let i = 0; i <= SHORE_STEPS; i++) {
    const a = (i / SHORE_STEPS) * TAU;
    // Two sets of waves going opposite ways, so the shore never looks like a regular cog.
    const d = r + wash + (Math.sin(a * count + time * speed + phase) * 0.4 + Math.sin(a * (count * 2 + 3) - time * speed * 1.3 + phase * 2) * 0.3) * amp;
    const px = ARENA.x + Math.cos(a) * d;
    const py = ARENA.y + Math.sin(a) * d;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/**
 * The sand island in its ring of water; the shore moves with the tide (systems/arena.js) and
 * waves wash on it.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} time World seconds.
 * @param {import('../systems/tide.js').Tide} tide
 */
function drawArena(ctx, time, tide) {
  const { x, y, radius } = ARENA;
  const shore = shoreRadius(time, tide);
  ctx.fillStyle = ARENA.ringColor;
  circle(ctx, x, y, radius);
  ctx.fill();
  // An outer line of foam, a bit behind the waves, then the sand with foam on its edge.
  ctx.strokeStyle = ARENA.foam;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1.5;
  wavyCircle(ctx, shore + ARENA.waves.foamGap, time, 1.2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = ARENA.floor;
  wavyCircle(ctx, shore, time, 0);
  ctx.fill();
  // The specks end at the shore.
  ctx.save();
  ctx.clip();
  ctx.fillStyle = ARENA.grains.color;
  for (const g of GRAINS) ctx.fillRect(g.x, g.y, g.size, g.size);
  ctx.restore();
  ctx.lineWidth = 2;
  wavyCircle(ctx, shore, time, 0);
  ctx.stroke();
  ctx.strokeStyle = ARENA.edge;
  ctx.lineWidth = WALL_WIDTH;
  circle(ctx, x, y, radius);
  ctx.stroke();
}

/**
 * Where a held mouse attack will land on release: a line for the stab, an arc for the slash.
 * Dimmed when releasing would do nothing (cooldown, ammo, spinning, stunned).
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../entities/crab.js').Crab} c
 * @param {'stab' | 'slash'} kind
 */
function drawPreview(ctx, c, kind) {
  const inner = c.r + KNIFE.gap;
  const aimed = aimedFor(c, kind); // the preview grows while the attack charges
  const outer = attackReach(c, kind, aimed);
  ctx.fillStyle = c.ammo < ATTACKS[kind].cost ? PREVIEW.noAmmo : canAttack(c, kind) ? PREVIEW.color : PREVIEW.blocked;
  ctx.beginPath();
  if (kind === 'stab') {
    const half = KNIFE.width + c.r * 0.3;
    const dx = Math.cos(c.aim);
    const dy = Math.sin(c.aim);
    ctx.moveTo(c.x + dx * inner - dy * half, c.y + dy * inner + dx * half);
    ctx.lineTo(c.x + dx * outer - dy * half, c.y + dy * outer + dx * half);
    ctx.lineTo(c.x + dx * outer + dy * half, c.y + dy * outer - dx * half);
    ctx.lineTo(c.x + dx * inner + dy * half, c.y + dy * inner - dx * half);
  } else {
    const from = c.aim - slashArc(aimed) / 2;
    const to = c.aim + slashArc(aimed) / 2;
    ctx.arc(c.x, c.y, outer, from, to);
    ctx.arc(c.x, c.y, inner, to, from, true);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../systems/pickups.js').Pickup} p
 * @param {number} time
 */
function drawPickup(ctx, p, time) {
  // A soft glow that pulses (each item on its own beat, from its id).
  ctx.save();
  ctx.shadowColor = PICKUPS[p.kind].color;
  ctx.shadowBlur = PICKUPS.glowBlur[p.kind] * (0.55 + 0.45 * Math.sin((time * PICKUPS.glowHz + p.id * 0.37) * TAU));
  // The krill and claw designs (assets/art/krill.json, claw.json), the pickup's radius across, in its color.
  const art = p.kind === 'heal' ? PROP_ART.krill : PROP_ART.claw;
  drawIconArt(ctx, art, p.x, p.y, PICKUPS[p.kind].color, p.r / art.radius);
  ctx.restore();
}

/**
 * The shadow under a lifted body: smaller the higher it is.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x: number, y: number, r: number}} body
 * @param {number} height 0 on the ground, 1 at the peak.
 */
function drawLiftShadow(ctx, { x, y, r }, height) {
  const size = 1 - height * 0.45;
  ctx.fillStyle = LIFT.shadow;
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.5, r * size, r * 0.45 * size, 0, 0, TAU);
  ctx.fill();
}

/** The sea urchins: those on the ground come out from behind the wall. @param {CanvasRenderingContext2D} ctx @param {import('../systems/urchins.js').Urchin[]} urchins @param {(u: import('../systems/urchins.js').Urchin) => number} facing */
function drawUrchins(ctx, urchins, facing) {
  ctx.save();
  circle(ctx, ARENA.x, ARENA.y, ARENA.radius - WALL_WIDTH / 2);
  ctx.clip();
  for (const u of urchins) if (u.stun <= 0) drawUrchin(ctx, u.x, u.y, u.r, facing(u));
  ctx.restore();
  for (const u of urchins) if (u.stun > 0) drawLiftedUrchin(ctx, u, facing(u));
}

/** It jumps like a crab. @param {CanvasRenderingContext2D} ctx @param {import('../systems/urchins.js').Urchin} u @param {number} facing */
function drawLiftedUrchin(ctx, u, facing) {
  const lift = liftHeight(u, LIFT.height);
  const height = lift / LIFT.height;
  if (lift > 0) drawLiftShadow(ctx, u, height);
  drawUrchin(ctx, u.x, u.y - lift, u.r * (1 + height * LIFT.scale), facing);
}

/**
 * The pictures over a crab: the anchor and the target while their cards last; with both, smaller
 * and like the 2 of a die.
 * @param {import('../entities/crab.js').Crab} c
 * @returns {{kind: 'anchor' | 'target', dx: number, dy: number, radius: number}[]} dx, dy: from its center.
 */
export function marksOf(c) {
  /** @type {('anchor' | 'target')[]} */
  const kinds = [];
  if (c.stats.weakness > 0) kinds.push('target');
  if (c.stats.steady) kinds.push('anchor'); // the last spot: at the bottom
  if (kinds.length === 0) return [];
  const { scale, spread } = kinds.length > 1 ? MARKS.pair : { scale: 1, spread: 0 };
  const spots = dieSpots(kinds.length);
  return kinds.map((kind, i) => ({ kind, dx: spots[i][0] * spread, dy: spots[i][1] * spread, radius: MARKS[kind].radius * scale }));
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../entities/crab.js').Crab} c
 * @param {boolean} isHuman
 * @param {import('../core/shape-art.js').Phase} phase Where its walk animation is.
 * @param {number} time World time, for the chain ring's animation.
 */
export function drawCrab(ctx, c, isHuman, phase, time) {
  if (!c.alive) {
    ctx.globalAlpha = Math.max(0, 1 - c.deadTime / CRAB.deathFade) * 0.6;
    if (ctx.globalAlpha <= 0) {
      ctx.globalAlpha = 1;
      return;
    }
  }
  if (isHuman) drawOwnRing(ctx, c.x, c.y, c.r);
  // Lifted: shadow on the ground, crab drawn higher up.
  const lift = c.alive ? liftHeight(c, LIFT.height) : 0;
  const height = lift / LIFT.height; // 0 on the ground, 1 at the peak
  if (lift > 0) drawLiftShadow(ctx, c, height);
  // Raise the crab and scale it around its own center.
  const scale = 1 + height * LIFT.scale;
  ctx.save();
  ctx.translate(c.x, c.y - lift);
  ctx.scale(scale, scale);
  ctx.translate(-c.x, -c.y);
  if (c.spinning && c.armed) {
    const pose = knifePose(c);
    ctx.strokeStyle = 'rgba(217,221,230,0.25)';
    ctx.lineWidth = pose.length;
    circle(ctx, c.x, c.y, c.r + KNIFE.gap + pose.length / 2);
    ctx.stroke();
  }

  // The crab design (assets/art/crab.json) facing the aim; with a knife, the arm and blade too.
  // Without one the pincer rests against the body, where the knife's base would be.
  const facing = c.spinning ? c.spinAngle : c.aim;
  const armed = c.alive && c.armed;
  const pose = armed ? knifePose(c) : { ...knifePose(c), angle: facing, offset: 0 };
  const knife = { angle: pose.angle, ...knifeSegment(c, pose) };
  drawCrabArt(ctx, CRAB_SHAPES, { x: c.x, y: c.y, r: c.r, facing, tint: c.color, knife, armed, phase });
  if (c.alive && isShielded(c)) {
    // Bubble shield (the card's or a slash hit's): the bubble of the card, around the crab.
    drawBubbleArt(ctx, c.x, c.y, c.r + SHIELD.pad);
  }
  if (c.alive && c.chains > 0) drawChainRingArt(ctx, c.x, c.y, c.r, time); // grey chains card (assets/art/chain-ring.json)
  for (const { kind, dx, dy, radius } of c.alive ? marksOf(c) : []) {
    // Over the crab and its bubble.
    const { color, halo } = { halo: undefined, ...MARKS[kind] };
    drawMarkArt(ctx, PROP_ART[kind], c.x + dx, c.y + dy, radius, color, halo);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

/**
 * Health (green) and ammo (red) bars above the crab. The ammo bar blinks while the spin is wanted
 * but there is not enough ammo to spin.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../entities/crab.js').Crab} c
 * @param {number} time World time, for the blink.
 * @param {import('./hp-trail.js').HpTrail} [heal] Health bar animation (heal and damage) of this crab.
 */
export function drawBars(ctx, c, time, heal) {
  const x = c.x - BARS.width / 2;
  const lift = liftHeight(c, LIFT.height); // the bars rise with a lifted crab
  const top = c.y - lift - c.r * (1 + (lift / LIFT.height) * LIFT.scale) - BARS.offset - BARS.height * 2 - BARS.gap;
  bar(ctx, x, top, (heal?.settled ?? c.hp) / c.maxHp, BARS.hp);
  if (heal && heal.grown > heal.settled) drawHealed(ctx, x, top, heal, c.maxHp, time);
  if (heal && heal.lost > heal.grown) {
    ctx.fillStyle = DAMAGE_FX.color; // what the last hits took, before it drains
    ctx.fillRect(x + (BARS.width * heal.grown) / c.maxHp, top, (BARS.width * (heal.lost - heal.grown)) / c.maxHp, BARS.height);
  }
  if (c.name) {
    ctx.font = NAMES.font;
    ctx.fillStyle = NAMES.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineJoin = 'round';
    ctx.lineWidth = NAMES.outlineWidth;
    ctx.strokeStyle = NAMES.outline;
    ctx.strokeText(c.name, c.x, top - NAMES.gap);
    ctx.fillText(c.name, c.x, top - NAMES.gap);
  }
  const cannotSpin = c.spinWanted && !c.spinning && c.stun <= 0 && !c.attack;
  const hidden = cannotSpin && Math.floor(time * BARS.blinkHz) % 2 === 0;
  // Fury: a smooth pulse between two blends of the red with white, with a halo that grows towards white.
  const ammoY = top + BARS.height + BARS.gap;
  if (c.fury > 0 && !hidden) {
    const k = 0.5 - 0.5 * Math.cos(time * BARS.furyPulseHz * TAU);
    const [low, high] = BARS.furyWhite;
    const color = mixHex(BARS.ammo, '#ffffff', low + (high - low) * k);
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = BARS.furyHalo * k;
    bar(ctx, x, ammoY, c.ammo / AMMO.max, color);
    ctx.restore();
  } else {
    bar(ctx, x, ammoY, c.ammo / AMMO.max, hidden ? BARS.back : BARS.ammo);
  }
}

/**
 * The light green part a heal just added, with a highlight sweeping along it.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {import('./hp-trail.js').HpTrail} heal
 * @param {number} maxHp
 * @param {number} time
 */
function drawHealed(ctx, x, y, heal, maxHp, time) {
  const from = x + (BARS.width * heal.settled) / maxHp;
  const width = (BARS.width * (heal.grown - heal.settled)) / maxHp;
  ctx.fillStyle = HEAL_FX.color;
  ctx.fillRect(from, y, width, BARS.height);
  const shine = Math.min(width, 2);
  ctx.fillStyle = HEAL_FX.shine;
  ctx.fillRect(from + ((time * HEAL_FX.shineHz) % 1) * (width - shine), y, shine, BARS.height);
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x @param {number} y @param {number} fill 0..1 @param {string} color
 */
function bar(ctx, x, y, fill, color) {
  ctx.fillStyle = BARS.back;
  ctx.fillRect(x - 0.5, y - 0.5, BARS.width + 1, BARS.height + 1);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, BARS.width * Math.max(0, Math.min(1, fill)), BARS.height);
}

/** @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} r */
function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}
