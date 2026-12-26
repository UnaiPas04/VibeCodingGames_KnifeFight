// Draws Phase B over the paused arena: the local player's trial (each one in scenes/trials/), the
// 3-2-1 before it and the krill won so far, each new one flying to that row from where it was won
// (trials/prize-flight.js); a dimmed arena during the ranking and the card pick.
// Reads match data, never changes it. Texts and cards are HTML (ui/round-hud.js, ui/card-picker.js).

import { KNIFE, TRIALS, VIEW } from '../config.js';
import { trialPlayer } from '../systems/trial.js';
import { aimPrizeFrom, drawAim } from './trials/aim-render.js';
import { currentPrizeFrom, drawCurrent } from './trials/current-render.js';
import { drawFishing, fishingPrizeFrom } from './trials/fishing-render.js';
import { drawNumber } from './trials/kit.js';
import { drawPairs, pairsPrizeFrom } from './trials/pairs-render.js';
import { createPrizeTracker, drawPrizeRow, trackPrize } from './trials/prize-flight.js';
import { drawReflex, reflexPrizeFrom } from './trials/reflex-render.js';
import { drawSimon, simonPrizeFrom } from './trials/simon-render.js';

/** @typedef {import('../systems/trial.js').Trial} Trial */
/** @typedef {import('../systems/trial.js').TrialPlayer} TrialPlayer */

/**
 * One drawing per trial. `me` is the local player (null: a dead player watching); colorOf gives
 * any player's color; t translates a text key (words drawn on the canvas); pointer: the
 * local player's, for what reacts to it.
 * @type {Record<string, (ctx: CanvasRenderingContext2D, trial: Trial, me: TrialPlayer | null, colorOf: (id: number) => string, t: (key: string) => string, pointer: {x: number, y: number} | null) => void>}
 */
const DRAW = { aim: drawAim, current: drawCurrent, fishing: drawFishing, pairs: drawPairs, reflex: drawReflex, simon: drawSimon };

/**
 * Per trial: where a won krill flies from (called after the trial is drawn this frame).
 * @type {Record<string, (trial: Trial, me: TrialPlayer) => {x: number, y: number}[]>}
 */
const PRIZE_FROM = { aim: aimPrizeFrom, current: currentPrizeFrom, fishing: fishingPrizeFrom, pairs: pairsPrizeFrom, reflex: reflexPrizeFrom, simon: simonPrizeFrom };

/** @type {WeakMap<Trial, import('./trials/prize-flight.js').PrizeTracker>} */
const prizes = new WeakMap();

/**
 * Draw whatever Phase B shows now (nothing during combat).
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../systems/match.js').Match} match
 * @param {number} selfId The local player's crab (a dead one only watches).
 * @param {(key: string) => string} t Translates a text key.
 * @param {{x: number, y: number} | null} [pointer] The local player's.
 */
export function drawPhase(ctx, match, selfId, t, pointer = null) {
  if (match.phase === 'combat') return;
  ctx.fillStyle = TRIALS.dim;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  if (match.phase === 'trial') drawTrial(ctx, match, selfId, t, pointer);
}

/**
 * Draw only the running trial (its drawing, the krill won and the countdown), over whatever is
 * there: the dimmed arena in a match, a plain background in the tutorial.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../systems/match.js').Match} match
 * @param {number} selfId
 * @param {(key: string) => string} t
 * @param {{x: number, y: number} | null} [pointer]
 */
export function drawTrial(ctx, match, selfId, t, pointer = null) {
  const trial = match.trial;
  if (!trial) return;
  const me = trialPlayer(trial, selfId);
  DRAW[trial.kind]?.(ctx, trial, me, (id) => match.world.crabs[id]?.color ?? KNIFE.color, t, pointer);
  const { countY, prizeGap, prizeSize, prizeY, x } = TRIALS.layout;
  if (me) {
    let tracker = prizes.get(trial);
    if (!tracker) prizes.set(trial, (tracker = createPrizeTracker()));
    const from = PRIZE_FROM[trial.kind];
    trackPrize(tracker, me.score, trial.time, () => from?.(trial, me) ?? [{ x, y: VIEW.height / 2 }]);
    drawPrizeRow(ctx, tracker, trial.goal, trial.time, (i) => ({ x: x + (i - (trial.goal - 1) / 2) * prizeGap, y: prizeY }), prizeSize);
  }
  if (trial.time < 0) drawNumber(ctx, String(Math.ceil(-trial.time)), x, countY);
}
