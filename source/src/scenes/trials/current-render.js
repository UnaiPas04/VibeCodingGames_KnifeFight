// Current trial drawing: the strip of sand, arrows for the stream, the sea urchins of this
// crossing, the golden krill on the far side, the other crabs (see-through, each in its color,
// on their own crossing) and the player's crab.

import { TRIALS } from '../../config.js';
import { goalAtTop, krillY, startY, streamAt, urchins } from '../../systems/trials/current.js';
import { circle, drawKrill } from './kit.js';

const CUR = TRIALS.current;
const STRIP = CUR.strip;
/** Rows of stream arrows, and seconds a touched urchin flashes the crab red. */
const ROWS = 9;
const OUCH = 0.35;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer | null} me
 * @param {(id: number) => string} colorOf
 */
export function drawCurrent(ctx, trial, me, colorOf) {
  const t = trial.time;
  const left = STRIP.x - STRIP.w / 2;
  const top = STRIP.y - STRIP.h / 2;
  ctx.fillStyle = '#c9b48a';
  ctx.fillRect(left, top, STRIP.w, STRIP.h);
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 2;
  ctx.strokeRect(left, top, STRIP.w, STRIP.h);

  // The stream: one arrow per row, pointing and sized like its push.
  ctx.strokeStyle = 'rgba(40,90,140,0.55)';
  ctx.lineWidth = 2;
  for (let r = 0; r < ROWS; r++) {
    const y = top + ((r + 0.5) / ROWS) * STRIP.h;
    const push = streamAt(y, t) / CUR.stream; // -1 to 1
    for (const col of [0.25, 0.75]) {
      const x = left + col * STRIP.w;
      const len = push * 18;
      ctx.beginPath();
      ctx.moveTo(x - len, y);
      ctx.lineTo(x + len, y);
      ctx.lineTo(x + len - Math.sign(len) * 5, y - 4);
      ctx.moveTo(x + len, y);
      ctx.lineTo(x + len - Math.sign(len) * 5, y + 4);
      ctx.stroke();
    }
  }
  if (!me) {
    drawOthers(ctx, trial, me, colorOf);
    return;
  }
  /** @type {import('../../systems/trials/current.js').CurrentPlayer} */
  const s = me.state;
  if (me.doneAt === null) {
    // The far side glows gold, with the krill in the middle.
    const gy = krillY(s.crossings);
    ctx.fillStyle = 'rgba(255,209,102,0.25)';
    ctx.fillRect(left, goalAtTop(s.crossings) ? top : gy, STRIP.w, CUR.crabRadius * 1);
    drawKrill(ctx, STRIP.x, gy, 9, true);
  }
  for (const u of urchins(trial.seed, s.crossings)) urchin(ctx, u.x, u.y, CUR.urchinRadius);
  drawOthers(ctx, trial, me, colorOf);
  const ouch = s.urchinAt !== null && t - s.urchinAt < OUCH;
  ctx.fillStyle = ouch ? '#ff5d73' : colorOf(me.id);
  circle(ctx, s.x, s.y, CUR.crabRadius);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/**
 * The other crabs still crossing: see-through, each in its color (they cross their own way, past
 * their own urchins). Before their first position arrives they wait at the start.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer | null} me
 * @param {(id: number) => string} colorOf
 */
function drawOthers(ctx, trial, me, colorOf) {
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 1;
  for (const p of trial.players) {
    if (p === me || p.doneAt !== null) continue;
    const at = p.cursor ?? { x: STRIP.x, y: startY(0) };
    ctx.fillStyle = colorOf(p.id);
    circle(ctx, at.x, at.y, CUR.crabRadius);
    ctx.fill();
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** A sea urchin: a dark ball with spines. @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} r */
function urchin(ctx, x, y, r) {
  ctx.strokeStyle = '#3d2152';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.moveTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6);
    ctx.lineTo(x + Math.cos(a) * r * 1.35, y + Math.sin(a) * r * 1.35);
  }
  ctx.stroke();
  ctx.fillStyle = '#5b2f7a';
  circle(ctx, x, y, r * 0.75);
  ctx.fill();
}
