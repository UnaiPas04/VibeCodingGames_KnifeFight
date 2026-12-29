// Simon trial drawing: four shells (lit while the sequence shows, flashing when clicked) and
// dots in the middle for the sequence: dim while it shows, filling up while you repeat it.

import { TRIALS } from '../../config.js';
import { SHELLS, canRepeat, litShell, sequence, shellCenter } from '../../systems/trials/simon.js';
import { jellyfish } from './pieces.js';
import { circle } from './kit.js';

const SIMON = TRIALS.simon;
/** Seconds a clicked shell flashes. */
const FLASH = 0.2;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer | null} me
 */
export function drawSimon(ctx, trial, me) {
  const t = trial.time;
  /** @type {import('../../systems/trials/simon.js').SimonPlayer | null} */
  const s = me?.state ?? null;
  const lit = s && me?.doneAt === null ? litShell(trial.seed, s, t) : -1;
  const flash = s?.last && t - s.last.t < FLASH ? s.last.shell : -1;
  for (let i = 0; i < SHELLS; i++) {
    const c = shellCenter(i);
    jellyfish(ctx, i, c.x, c.y, i === lit || i === flash, litSince(s, i, lit, t), t);
  }
  if (!s || me?.doneAt !== null) return;
  // Sequence dots: how many shells, and how many repeated so far.
  const seq = sequence(trial.seed, s.level);
  const ready = canRepeat(trial.seed, s, t);
  const gap = 9;
  for (let n = 0; n < seq.length; n++) {
    ctx.fillStyle = ready ? (n < s.step ? TRIALS.gold : 'rgba(255,255,255,0.35)') : 'rgba(255,255,255,0.12)';
    circle(ctx, SIMON.shell.x + (n - (seq.length - 1) / 2) * gap, SIMON.shell.y, 3);
    ctx.fill();
  }
}

/**
 * Seconds since shell i lit up, by the sequence (`lit` now) or by a click, for its hop; Infinity if it is long over.
 * @param {import('../../systems/trials/simon.js').SimonPlayer | null} s
 * @param {number} i
 * @param {number} lit Shell the sequence lights now, or -1.
 * @param {number} t
 */
export function litSince(s, i, lit, t) {
  if (!s) return Infinity;
  if (i === lit) return (t - s.showFrom) % (SIMON.lit + SIMON.gap);
  return s.last?.shell === i ? t - s.last.t : Infinity;
}

/**
 * Where a krill won in this trial flies from to the krill row: the middle of the shells.
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer} me
 * @returns {{x: number, y: number}[]}
 */
export const simonPrizeFrom = (trial, me) => [{ x: SIMON.shell.x, y: SIMON.shell.y }];
