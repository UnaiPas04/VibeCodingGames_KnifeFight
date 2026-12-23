// Draws Phase B over the paused arena: the local player's trial (each one in scenes/trials/), the
// 3-2-1 before it and the krill won so far; a dimmed arena during the ranking and the card pick.
// Reads match data, never changes it. Texts and cards are HTML (ui/round-hud.js, ui/card-picker.js).

import { KNIFE, TRIALS, VIEW } from '../config.js';
import { trialPlayer } from '../systems/trial.js';
import { drawAim } from './trials/aim-render.js';
import { drawCurrent } from './trials/current-render.js';
import { drawFishing } from './trials/fishing-render.js';
import { drawKrill, drawNumber } from './trials/kit.js';
import { drawPairs } from './trials/pairs-render.js';
import { drawReflex } from './trials/reflex-render.js';
import { drawSimon } from './trials/simon-render.js';

/** Gap between the won krill under a trial. */
const PRIZE_GAP = 16;

/**
 * One drawing per trial. `me` is the local player (null: a dead player watching); colorOf gives
 * any player's color; t translates a text key (words drawn on the canvas).
 * @type {Record<string, (ctx: CanvasRenderingContext2D, trial: import('../systems/trial.js').Trial, me: import('../systems/trial.js').TrialPlayer | null, colorOf: (id: number) => string, t: (key: string) => string) => void>}
 */
const DRAW = { aim: drawAim, current: drawCurrent, fishing: drawFishing, pairs: drawPairs, reflex: drawReflex, simon: drawSimon };

/**
 * Draw whatever Phase B shows now (nothing during combat).
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../systems/match.js').Match} match
 * @param {number} selfId The local player's crab (a dead one only watches).
 * @param {(key: string) => string} t Translates a text key.
 */
export function drawPhase(ctx, match, selfId, t) {
  if (match.phase === 'combat') return;
  ctx.fillStyle = TRIALS.dim;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const trial = match.trial;
  if (match.phase !== 'trial' || !trial) return;
  const me = trialPlayer(trial, selfId);
  DRAW[trial.kind]?.(ctx, trial, me, (id) => match.world.crabs[id]?.color ?? KNIFE.color, t);
  const { countY, prizeY, x } = TRIALS.layout;
  if (me) {
    for (let i = 0; i < trial.goal; i++) drawKrill(ctx, x + (i - (trial.goal - 1) / 2) * PRIZE_GAP, prizeY, 5, i < me.score);
  }
  if (trial.time < 0) drawNumber(ctx, String(Math.ceil(-trial.time)), x, countY);
}
