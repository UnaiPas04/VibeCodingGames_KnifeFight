// Shape editor: the attack preview. A real crab (entities/crab.js) runs the game's own rules, so
// the stab, slash and spin look exactly as in a match: same timing, reach and sweep. Attacks go
// uncharged (a quick click: their shortest reach).
// Pure: no DOM; the page draws what lookOf returns.

import { AMMO } from '../../source/src/config.js';
import { createCrab, idleIntent, knifePose, knifeSegment, updateCrab } from '../../source/src/entities/crab.js';

export const MOVES = ['stab', 'slash', 'spin'];
/** Seconds the spin is held in the preview. */
const SPIN_TIME = 0.6;
/** Seconds between two attacks when repeating. */
const REPEAT_PAUSE = 0.5;

/**
 * @typedef {object} AttackPreview
 * @property {import('../../source/src/entities/crab.js').Crab} crab
 * @property {string | null} move The move playing, or null when idle.
 * @property {boolean} fire The stab or slash still has to be sent.
 * @property {number} spinLeft Seconds of spin left.
 * @property {number} wait Seconds until the next repeat.
 */

/** @returns {AttackPreview} */
export const createAttackPreview = () => ({ crab: createCrab({ id: 0, color: '#ffffff', x: 0, y: 0 }), move: null, fire: false, spinLeft: 0, wait: 0 });

/**
 * Start a move.
 * @param {AttackPreview} p
 * @param {string} move One of MOVES.
 */
export function startMove(p, move) {
  if (!MOVES.includes(move)) throw new Error(`Unknown move: ${move}`);
  const c = p.crab;
  p.move = move;
  p.wait = 0;
  c.cooldown = 0;
  c.ammo = AMMO.max;
  if (move === 'spin') {
    p.spinLeft = SPIN_TIME;
    return;
  }
  p.fire = true;
}

/**
 * Advance the preview crab.
 * @param {AttackPreview} p
 * @param {number} facing Where the crab aims, in radians.
 * @param {number} dt Seconds.
 * @param {boolean} [repeat] Play the move again after a pause.
 */
export function stepAttackPreview(p, facing, dt, repeat = false) {
  const c = p.crab;
  const intent = { ...idleIntent(), aim: facing, stab: p.fire && p.move === 'stab', slash: p.fire && p.move === 'slash', spin: p.move === 'spin' && p.spinLeft > 0 };
  updateCrab(c, intent, dt, []);
  c.ammo = AMMO.max; // the preview never runs dry
  p.fire = false;
  p.spinLeft = Math.max(0, p.spinLeft - dt);
  if (!p.move || c.attack || c.spinning || p.spinLeft > 0) return;
  if (!repeat) {
    p.move = null;
    return;
  }
  p.wait += dt;
  if (p.wait >= REPEAT_PAUSE) startMove(p, p.move);
}

/**
 * Where the body faces and where the blade is, for drawCrabArt.
 * @param {AttackPreview} p
 * @param {number} r The body radius to draw at.
 * @param {number} [stretch] At rest, push the knife out this many knife lengths (to check the arm).
 */
export function lookOf(p, r, stretch = 0) {
  const c = p.crab;
  const pose = knifePose(c);
  const rest = !p.move && pose.mode === 'rest';
  const knifePoseShown = rest ? { ...pose, offset: stretch * pose.length } : pose;
  return {
    facing: c.spinning ? c.spinAngle : c.aim,
    knife: { angle: knifePoseShown.angle, ...knifeSegment({ x: 0, y: 0, r }, knifePoseShown) },
    mode: pose.mode
  };
}
