// Simon trial drawing: four shells (lit while the sequence shows, flashing when clicked) and
// dots in the middle for the sequence: dim while it shows, filling up while you repeat it.

import { TRIALS } from '../../config.js';
import { mixHex } from '../../core/color.js';
import { SHELLS, canRepeat, litShell, sequence, shellCenter } from '../../systems/trials/simon.js';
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
    const on = i === lit || i === flash;
    const color = SIMON.colors[i];
    ctx.save();
    if (on) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 22;
    }
    ctx.fillStyle = on ? mixHex(color, '#ffffff', 0.35) : mixHex(color, '#14141f', 0.65);
    shell(ctx, c.x, c.y, SIMON.shell.radius, (i * Math.PI) / 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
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
 * A scallop shell: a fan whose hinge points to the middle.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} r
 * @param {number} turn 0 for the top shell, then a quarter turn each.
 */
function shell(ctx, x, y, r, turn) {
  const toward = turn + Math.PI / 2; // the hinge faces the center
  const hx = x + Math.cos(toward) * r * 0.75;
  const hy = y + Math.sin(toward) * r * 0.75;
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.arc(hx, hy, r * 1.45, toward + Math.PI - 0.75, toward + Math.PI + 0.75);
  ctx.closePath();
}

/**
 * Where a krill won in this trial flies from to the krill row: the middle of the shells.
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer} me
 * @returns {{x: number, y: number}[]}
 */
export const simonPrizeFrom = (trial, me) => [{ x: SIMON.shell.x, y: SIMON.shell.y }];
