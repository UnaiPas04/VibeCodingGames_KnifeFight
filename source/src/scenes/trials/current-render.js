// Current trial drawing: the strip of sea floor, arrows for the stream, the sea urchins (the
// same for every crossing and player), the golden krill on the far side, the other crabs
// (see-through, each in its color, on their own crossing) and the player's crab with its ring.
// The crabs are the match's crab design, legs walking while they move, facing up or down.

import { TRIALS } from '../../config.js';
import { krillSpot, startY, streamAt, urchins } from '../../systems/trials/current.js';
import { CRAB_SHAPES, createWalkClock, drawCrabArt, drawOwnRing } from '../crab-art.js';
import { circle, drawKrill } from './kit.js';

const CUR = TRIALS.current;
const STRIP = CUR.strip;
/** Rows of stream arrows, and seconds a touched urchin flashes the crab red. */
const ROWS = 9;
const OUCH = 0.35;
const OUCH_COLOR = '#ff5d73';
/** A crab turns to face up or down once it moves that way faster than this (units per second). */
const TURN_SPEED = 15;
const UP = -Math.PI / 2;

/**
 * Per trial: walk clocks and facings, worked out from the crabs' positions frame to frame.
 * @type {WeakMap<import('../../systems/trial.js').Trial, {time: number, walks: ReturnType<typeof createWalkClock>, facing: Map<number, {y: number, angle: number}>}>}
 */
const looks = new WeakMap();

/**
 * One crab of the trial: the crab design in its color, legs walking while it moves.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {number} id
 * @param {{x: number, y: number}} at
 * @param {string} tint
 */
function drawTrialCrab(ctx, trial, id, at, tint) {
  let look = looks.get(trial);
  if (!look) looks.set(trial, (look = { time: trial.time, walks: createWalkClock(), facing: new Map() }));
  const dt = Math.max(0, trial.time - look.time);
  look.walks.step(id, at.x, at.y, dt);
  const face = look.facing.get(id) ?? { y: at.y, angle: UP };
  if (dt > 0 && Math.abs(at.y - face.y) / dt > TURN_SPEED) face.angle = at.y < face.y ? UP : -UP;
  face.y = at.y;
  look.facing.set(id, face);
  drawCrabArt(ctx, CRAB_SHAPES, { x: at.x, y: at.y, r: CUR.crabRadius, facing: face.angle, tint, armed: false, phase: look.walks.phase(id) });
}

/** Call once per frame after every crab is drawn: the next frame measures from now. @param {import('../../systems/trial.js').Trial} trial */
function endFrame(trial) {
  const look = looks.get(trial);
  if (look) look.time = trial.time;
}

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
  ctx.fillStyle = CUR.floor;
  ctx.fillRect(left, top, STRIP.w, STRIP.h);
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 2;
  ctx.strokeRect(left, top, STRIP.w, STRIP.h);

  // The stream: one arrow per row, pointing and sized like its push.
  ctx.strokeStyle = CUR.arrows;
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
    for (const u of urchins(trial.seed)) urchin(ctx, u.x, u.y, CUR.urchinRadius);
    drawOthers(ctx, trial, me, colorOf);
    endFrame(trial);
    return;
  }
  /** @type {import('../../systems/trials/current.js').CurrentPlayer} */
  const s = me.state;
  if (me.doneAt === null) {
    // The krill to touch, in the middle of the far side.
    const krill = krillSpot(s.crossings);
    drawKrill(ctx, krill.x, krill.y, CUR.krillRadius, true);
  }
  for (const u of urchins(trial.seed)) urchin(ctx, u.x, u.y, CUR.urchinRadius);
  drawOthers(ctx, trial, me, colorOf);
  const ouch = s.urchinAt !== null && t - s.urchinAt < OUCH;
  drawOwnRing(ctx, s.x, s.y, CUR.crabRadius);
  drawTrialCrab(ctx, trial, me.id, s, ouch ? OUCH_COLOR : colorOf(me.id));
  endFrame(trial);
}

/**
 * The other crabs still crossing: see-through, each in its color (they dodge the same urchins,
 * maybe crossing the other way). Before their first position arrives they wait at the start.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer | null} me
 * @param {(id: number) => string} colorOf
 */
function drawOthers(ctx, trial, me, colorOf) {
  ctx.globalAlpha = 0.55;
  for (const p of trial.players) {
    if (p === me || p.doneAt !== null) continue;
    drawTrialCrab(ctx, trial, p.id, p.cursor ?? { x: STRIP.x, y: startY(0) }, colorOf(p.id));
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

/**
 * Where a krill won in this trial flies from to the krill row: the krill of the crossing just made.
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer} me
 * @returns {{x: number, y: number}[]}
 */
export const currentPrizeFrom = (trial, me) => [krillSpot(Math.max(0, me.state.crossings - 1))];
