// Current trial drawing: the strip of sea floor, arrows for the stream, the sea urchins (the
// same for every crossing and player), the golden krill on the far side, the other crabs
// (see-through, each in its color, on their own crossing) and the player's crab with its ring.
// The crabs are the match's crab design, legs walking while they move, facing up or down.

import { TRIALS } from '../../config.js';
import { krillSpot, startY, urchins } from '../../systems/trials/current.js';
import { CRAB_SHAPES, createWalkClock, drawCrabArt, drawOwnRing } from '../crab-art.js';
import { drawStrip } from './scenery.js';
import { drawUrchin } from '../urchin-art.js';
import { drawKrill } from './kit.js';

const CUR = TRIALS.current;
const STRIP = CUR.strip;
/** Seconds a touched urchin flashes the crab red. */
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
  drawStrip(ctx, t);
  if (!me) {
    for (const u of urchins(trial.seed)) drawUrchin(ctx, u.x, u.y, CUR.urchinRadius, u.facing);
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
  for (const u of urchins(trial.seed)) drawUrchin(ctx, u.x, u.y, CUR.urchinRadius, u.facing);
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

/**
 * Where a krill won in this trial flies from to the krill row: the krill of the crossing just made.
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer} me
 * @returns {{x: number, y: number}[]}
 */
export const currentPrizeFrom = (trial, me) => [krillSpot(Math.max(0, me.state.crossings - 1))];
