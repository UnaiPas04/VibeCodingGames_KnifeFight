// Reflex trial drawing: a patch of sand where the krill pops up, a red cross after an early
// click (locked out), and the reaction time of the last catch.

import { TRIALS } from '../../config.js';
import { isOut, nextKrill } from '../../systems/trials/reflex.js';
import { circle, drawKrill, drawNumber } from './kit.js';

const REFLEX = TRIALS.reflex;
const SPOT = REFLEX.spot;
/** Seconds the red cross of an early click and the reaction time stay. */
const MARK = 0.6;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer | null} me
 */
export function drawReflex(ctx, trial, me) {
  const t = trial.time;
  /** @type {import('../../systems/trials/reflex.js').ReflexPlayer | null} */
  const s = me?.state ?? null;
  const locked = s && s.earlyAt !== null && t < s.waitFrom;
  ctx.fillStyle = locked ? '#3b2230' : '#2b2a22';
  circle(ctx, SPOT.x, SPOT.y, SPOT.radius + 22);
  ctx.fill();
  ctx.strokeStyle = locked ? 'rgba(255,93,115,0.6)' : 'rgba(255,209,102,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
  if (!s || me?.doneAt !== null) return;

  if (isOut(trial.seed, s, t)) {
    const k = nextKrill(trial.seed, s);
    drawKrill(ctx, k.x, k.y, 16, true);
  }
  if (s.earlyAt !== null && t - s.earlyAt < MARK) {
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
  } else if (s.react !== null && t < s.waitFrom + MARK) {
    drawNumber(ctx, s.react.toFixed(2), SPOT.x, SPOT.y, '800 28px system-ui, sans-serif');
  }
}
