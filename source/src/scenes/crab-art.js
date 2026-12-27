// A crab drawn from its shape art (assets/art/crab.json, made with npm run art): the body facing
// its aim and, with a knife, the stretchy arm, the knife (scenes/prop-art.js) and the pincer holding it. The arm is a
// box shape of the design (part "arm", any fill, outline or texture) stretched from the body's arm
// anchor to the pincer's wrist; without one, a plain line in the crab color.
// What the design must name (parts and anchors) is in CRAB_ART.

import crabDesign from '../../assets/art/crab.json' with { type: 'json' };
import { ARM, CRAB, KNIFE } from '../config.js';
import { POINT_TYPES, artToWorld, normalizeArt, phaseAt } from '../core/shape-art.js';
import { drawArt, drawShape } from '../core/shape-art-draw.js';
import { drawKnifeArt } from './prop-art.js';

/** The crab design the game draws (checked at load: a broken file fails right away, clearly). */
export const CRAB_SHAPES = normalizeArt(crabDesign);

/**
 * How fast the legs cycle for a crab that moved some distance in dt: 1 at base speed, faster when
 * it runs (up to CRAB.legsMaxRate), 0 standing still.
 * @param {number} distance World units.
 * @param {number} dt Seconds.
 */
export const legRate = (distance, dt) => (dt > 0 ? Math.min(CRAB.legsMaxRate, distance / dt / CRAB.speed) : 0);

/**
 * Walk animation clocks, one per crab id, fed with positions (guests online only get positions):
 * each one runs while its crab moves, faster when it runs.
 */
export function createWalkClock() {
  /** @type {Map<number, {x: number, y: number, t: number}>} */
  const walks = new Map();
  return {
    /** @param {number} id @param {number} x @param {number} y @param {number} dt */
    step(id, x, y, dt) {
      const w = walks.get(id);
      if (!w) return void walks.set(id, { x, y, t: 0 });
      w.t += dt * legRate(Math.hypot(x - w.x, y - w.y), dt);
      w.x = x;
      w.y = y;
    },
    /** Where a crab's walk animation is. @param {number} id */
    phase: (id) => phaseAt(CRAB_SHAPES, walks.get(id)?.t ?? 0)
  };
}

/**
 * The ring that marks the local player's crab.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} r The crab's body radius.
 */
export function drawOwnRing(ctx, x, y, r) {
  ctx.strokeStyle = CRAB.ownRing;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r + CRAB.ownRingGap, 0, Math.PI * 2);
  ctx.stroke();
}

/** Names the crab design uses: parts (groups of shapes) and anchors (points). */
export const CRAB_ART = {
  arm: 'arm', // anchor on the body: where the stretchy arm comes out
  armPart: 'arm', // part: box shapes stretched along the arm, from the arm anchor to the wrist (their height is the arm's thickness)
  grip: 'grip', // anchor on the pincer: where it holds the knife handle (goes to the blade's base)
  heldClaw: 'claw-right', // part never drawn in the match: the pincer takes its place (on the arm, or against the body without a knife)
  pincer: 'pincer', // part drawn at the end of the arm; without a knife, at the resting spot against the body
  wrist: 'wrist' // anchor on the pincer: where the arm joins it (the grip if missing)
};
const ARM_EDGE = 'rgba(0,0,0,0.5)';
const ORIGIN = { x: 0, y: 0 };

/**
 * @typedef {object} CrabLook
 * @property {number} x
 * @property {number} y
 * @property {number} r Body radius.
 * @property {number} facing Radians.
 * @property {string} tint The crab's color.
 * @property {{angle: number, x1: number, y1: number, x2: number, y2: number}} [knife] The blade from
 *   its base to its tip (entities/crab.js knifeSegment): the pincer holds its base. Without a knife
 *   it is the resting spot, so the pincer stays against the body (left out: in front, facing).
 * @property {boolean} armed With a knife: the arm and the blade show.
 * @property {import('../core/shape-art.js').Phase} [phase] Walk animation moment.
 * @property {import('../core/shape-art.js').Art} [knifeArt] The knife design (the game's by default).
 */

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../core/shape-art.js').Art} art
 * @param {CrabLook} look
 */
export function drawCrabArt(ctx, art, look) {
  const body = { x: look.x, y: look.y, angle: look.facing, size: look.r };
  drawArt(ctx, art, { ...body, tint: look.tint, hide: [CRAB_ART.pincer, CRAB_ART.armPart, CRAB_ART.heldClaw], phase: look.phase });
  const rest = look.r + KNIFE.gap;
  const k = look.knife ?? { angle: look.facing, x1: look.x + Math.cos(look.facing) * rest, y1: look.y + Math.sin(look.facing) * rest, x2: 0, y2: 0 };
  const grip = art.anchors[CRAB_ART.grip] ?? ORIGIN;
  const hand = { x: k.x1, y: k.y1, angle: k.angle, size: look.r, pivot: grip };
  if (look.armed) {
    const from = artToWorld(art, art.anchors[CRAB_ART.arm] ?? ORIGIN, body);
    const to = artToWorld(art, art.anchors[CRAB_ART.wrist] ?? grip, hand);
    drawArm(ctx, art, from, to, look);
    drawKnifeArt(ctx, { x: k.x1, y: k.y1 }, { x: k.x2, y: k.y2 }, look.tint, { art: look.knifeArt });
  }
  drawArt(ctx, art, { ...hand, tint: look.tint, only: [CRAB_ART.pincer], phase: look.phase });
}

/**
 * The stretchy arm between two world points: the design's arm shapes stretched to fit, or a plain line.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../core/shape-art.js').Art} art
 * @param {{x: number, y: number}} from
 * @param {{x: number, y: number}} to
 * @param {CrabLook} look
 */
function drawArm(ctx, art, from, to, look) {
  const shapes = art.shapes.filter((s) => s.part === CRAB_ART.armPart && !POINT_TYPES.includes(s.type));
  ctx.save();
  if (!shapes.length) {
    // Dark edge first, then the crab color.
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.strokeStyle = ARM_EDGE;
    ctx.lineWidth = ARM.width + 1.5;
    ctx.stroke();
    ctx.strokeStyle = look.tint;
    ctx.lineWidth = ARM.width;
    ctx.stroke();
    ctx.restore();
    return;
  }
  const k = look.r / art.radius; // world units per art unit
  const length = Math.hypot(to.x - from.x, to.y - from.y) / k;
  ctx.translate(from.x, from.y);
  ctx.rotate(Math.atan2(to.y - from.y, to.x - from.x));
  ctx.scale(k, k);
  // Stretched, not scaled: the texture repeats along the arm instead of smearing.
  for (const s of shapes) drawShape(ctx, { ...s, x: length / 2, y: 0, offsetX: 0, offsetY: 0, rotation: 0, w: Math.max(0.1, length) }, look.tint, { changing: true });
  ctx.restore();
}
