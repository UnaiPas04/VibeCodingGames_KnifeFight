// Draws a match, whatever phase it is in: the combat live; between combats (trial, ranking, card
// pick) the arena is paused, so it is a kept picture of it, already dimmed, with the trial on top.
// The picture is taken again when something in it changes: a health bar still moving, a card that
// heals, a player who leaves. Reads match data, never changes it.

import { TRIALS, VIEW } from '../config.js';
import { drawWorld } from './play-render.js';
import { drawTrial } from './trial-render.js';

/** Everything the paused arena looks like depends on, as text. @param {import('../systems/world.js').World} world @param {import('./play-render.js').Effects} effects */
const lookOf = (world, effects) =>
  JSON.stringify([world.time, world.crabs, world.crabs.map((c) => effects.heal(c.id)), world.pickups.items, world.urchins.items.map((u) => [u, effects.urchinFacing(u).toFixed(2)]), effects.sparks]);

/** The dimmed arena. @param {CanvasRenderingContext2D} ctx @param {import('../systems/world.js').World} world @param {import('./play-render.js').Effects} effects @param {number} selfId */
function drawDimmed(ctx, world, effects, selfId) {
  drawWorld(ctx, world, effects, selfId);
  ctx.fillStyle = TRIALS.dim;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

/** @param {{makeCanvas?: () => HTMLCanvasElement, paint?: typeof drawDimmed}} [options] For the tests. */
export function createMatchPainter({ makeCanvas = () => document.createElement('canvas'), paint = drawDimmed } = {}) {
  /** @type {HTMLCanvasElement | null} */
  let picture = null;
  /** What the picture shows: which pause, what it looked like, and the match clock then. */
  let taken = { match: /** @type {import('../systems/match.js').Match | null} */ (null), phase: '', look: '', clock: 0 };

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {import('../systems/match.js').Match} match
   * @param {import('./play-render.js').Effects} effects
   * @param {number} selfId
   */
  function drawPaused(ctx, match, effects, selfId) {
    const { canvas } = ctx;
    picture ??= makeCanvas();
    const look = lookOf(match.world, effects);
    const other = taken.match !== match || taken.phase !== match.phase || picture.width !== canvas.width || picture.height !== canvas.height;
    // Small changes under the dimming can wait a little; the last one is always shown in the end.
    if (other || (look !== taken.look && Math.abs(match.clock - taken.clock) >= 1 / TRIALS.backdropHz)) {
      paint(ctx, match.world, effects, selfId);
      picture.width = canvas.width; // also clears it
      picture.height = canvas.height;
      picture.getContext('2d')?.drawImage(canvas, 0, 0);
      taken = { match, phase: match.phase, look, clock: match.clock };
      return;
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0); // pixel by pixel
    ctx.drawImage(picture, 0, 0);
    ctx.restore();
  }

  return {
    /**
     * @param {CanvasRenderingContext2D} ctx
     * @param {import('../systems/match.js').Match} match
     * @param {import('./play-render.js').Effects} effects
     * @param {number} selfId The local player's crab (a dead one only watches the trials).
     * @param {(key: string) => string} t Translates a text key.
     * @param {{x: number, y: number} | null} [pointer] The local player's.
     */
    draw(ctx, match, effects, selfId, t, pointer = null) {
      if (match.phase === 'combat') return drawWorld(ctx, match.world, effects, selfId);
      drawPaused(ctx, match, effects, selfId);
      if (match.phase === 'trial') drawTrial(ctx, match, selfId, t, pointer);
    }
  };
}
