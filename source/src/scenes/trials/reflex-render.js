// Reflex trial drawing: a clam that says "Wait..." until it is time to click and then opens and
// says "Click!", a red cross after an early click (locked out), and the reaction time of the last catch.

import { TRIALS } from '../../config.js';
import { nextKrill } from '../../systems/trials/reflex.js';
import { clam } from './pieces.js';
import { drawNumber } from './kit.js';

const REFLEX = TRIALS.reflex;
const SPOT = REFLEX.spot;
/** Seconds the red cross of an early click and the reaction time stay. */
const MARK = 0.6;
/** How far under the middle of the clam its words go. */
const TEXT_BELOW = 92;
/** Half the size of that cross. */
const CROSS = 16;
/** Times this close are the same (sums of decimals). */
const EPSILON = 1e-6;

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
  const { phase, since } = reflexPhase(trial, me);
  clam(ctx, phase, since, now);
  const { x } = SPOT;
  const y = SPOT.y + TEXT_BELOW;
  if (!s || me?.doneAt !== null) return;

  if (s.earlyAt !== null && now - s.earlyAt < MARK) {
    // Too soon: a red cross.
    ctx.strokeStyle = '#ff5d73';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - CROSS, y - CROSS);
    ctx.lineTo(x + CROSS, y + CROSS);
    ctx.moveTo(x + CROSS, y - CROSS);
    ctx.lineTo(x - CROSS, y + CROSS);
    ctx.stroke();
    ctx.lineCap = 'butt';
  } else if (s.react !== null && now < s.waitFrom + MARK) {
    drawNumber(ctx, s.react.toFixed(2), x, y, REFLEX.font);
  } else if (phase === 'go') {
    drawNumber(ctx, t('trial.reflex.go'), x, y, REFLEX.font);
  } else if (phase === 'wait') {
    drawNumber(ctx, t('trial.reflex.wait'), x, y, REFLEX.font, REFLEX.waitColor);
  }
}

/**
 * What the local player's trial is at, and for how many seconds: waiting, time to click, locked
 * out after an early click, right after a catch, or nothing to do (before it starts, once done).
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer | null} me
 * @returns {{phase: import('./pieces.js').ReflexPhase, since: number}}
 */
export function reflexPhase(trial, me) {
  const now = trial.time;
  /** @type {import('../../systems/trials/reflex.js').ReflexPlayer | null} */
  const s = me?.state ?? null;
  if (!s || now < 0) return { phase: 'idle', since: 0 };
  if (now < s.waitFrom) {
    if (s.earlyAt !== null && s.waitFrom - REFLEX.early <= s.earlyAt + EPSILON) return { phase: 'early', since: now - s.earlyAt };
    return { phase: 'caught', since: now - (s.waitFrom - REFLEX.next) };
  }
  if (me?.doneAt !== null) return { phase: 'idle', since: now - s.waitFrom };
  const { at } = nextKrill(trial.seed, s);
  return now >= at ? { phase: 'go', since: now - at } : { phase: 'wait', since: now - s.waitFrom };
}

/**
 * Where a krill won in this trial flies from to the krill row: the middle, where "Click!" shows.
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer} me
 * @returns {{x: number, y: number}[]}
 */
export const reflexPrizeFrom = (trial, me) => [{ x: SPOT.x, y: SPOT.y }];
