// Reflex trial drawing: a patch of sand that says "Wait..." until it is time to click and then
// "Click!", a red cross after an early click (locked out), and the reaction time of the last catch.

import { TRIALS } from '../../config.js';
import { isOut } from '../../systems/trials/reflex.js';
import { circle, drawNumber } from './kit.js';

const REFLEX = TRIALS.reflex;
const SPOT = REFLEX.spot;
/** Seconds the red cross of an early click and the reaction time stay. */
const MARK = 0.6;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer | null} me
 * @param {(id: number) => string} _colorOf
 * @param {(key: string) => string} t Translates a text key.
 */
export function drawReflex(ctx, trial, me, _colorOf, t) {
  const now = trial.time;
  /** @type {import('../../systems/trials/reflex.js').ReflexPlayer | null} */
  const s = me?.state ?? null;
  const locked = s && s.earlyAt !== null && now < s.waitFrom;
  const out = !!s && isOut(trial.seed, s, now);
  ctx.fillStyle = locked ? '#3b2230' : out ? '#3a3420' : '#2b2a22';
  circle(ctx, SPOT.x, SPOT.y, SPOT.radius + 22);
  ctx.fill();
  ctx.strokeStyle = locked ? 'rgba(255,93,115,0.6)' : out ? TRIALS.gold : 'rgba(255,209,102,0.25)';
  ctx.lineWidth = out ? 4 : 2;
  ctx.stroke();
  if (!s || me?.doneAt !== null) return;

  if (s.earlyAt !== null && now - s.earlyAt < MARK) {
    // Too soon: a red cross.
    ctx.strokeStyle = '#ff5d73';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(SPOT.x - 20, SPOT.y - 20);
    ctx.lineTo(SPOT.x + 20, SPOT.y + 20);
    ctx.moveTo(SPOT.x + 20, SPOT.y - 20);
    ctx.lineTo(SPOT.x - 20, SPOT.y + 20);
    ctx.stroke();
    ctx.lineCap = 'butt';
  } else if (s.react !== null && now < s.waitFrom + MARK) {
    drawNumber(ctx, s.react.toFixed(2), SPOT.x, SPOT.y, REFLEX.font);
  } else if (out) {
    drawNumber(ctx, t('trial.reflex.go'), SPOT.x, SPOT.y, REFLEX.font);
  } else if (now >= 0 && !locked) {
    drawNumber(ctx, t('trial.reflex.wait'), SPOT.x, SPOT.y, REFLEX.font, REFLEX.waitColor);
  }
}

/**
 * Where a krill won in this trial flies from to the krill row: the middle, where "Click!" shows.
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer} me
 * @returns {{x: number, y: number}[]}
 */
export const reflexPrizeFrom = (trial, me) => [{ x: SPOT.x, y: SPOT.y }];
