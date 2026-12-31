// Draws a match, whatever phase it is in: the combat live in a still sea, the trial, and deep water behind the ranking
// and the card pick. During the pick the paused arena is on a map (ui/arena-map.js): a kept picture,
// painted again only when something in it changes: a health bar still moving, a card that heals, a
// player who leaves. Reads match data, never changes it.

import { ARENA, TRIALS, VIEW } from '../config.js';
import { onRestored } from '../core/picture.js';
import { applyArenaView } from '../systems/arena-view.js';
import { openSea } from './deep-sea.js';
import { drawWorld } from './play-render.js';
import { drawStillSea } from './still-sea.js';
import { drawTrial } from './trial-render.js';

/** Everything the paused arena looks like depends on, as text. @param {import('../systems/world.js').World} world @param {import('./play-render.js').Effects} effects */
const lookOf = (world, effects) =>
  JSON.stringify([world.time, world.crabs, world.crabs.map((c) => effects.heal(c.id)), world.pickups.items, world.urchins.items.map((u) => [u, effects.urchinFacing(u).toFixed(2)]), effects.sparks]);

/** What the map shows, from the middle of the arena to each side, in the game's units. */
const REACH = ARENA.radius + ARENA.edge.foamGap + 3;

/** @param {{paint?: typeof drawWorld}} [options] For the tests. */
export function createMatchPainter({ paint = drawWorld } = {}) {
  /** What the map shows: which pause, what it looked like, and the match clock then. */
  let taken = { map: /** @type {HTMLCanvasElement | null} */ (null), match: /** @type {import('../systems/match.js').Match | null} */ (null), look: '', clock: 0 };

  /**
   * Paint the arena on the map again if it would look different.
   * @param {HTMLCanvasElement} map
   * @param {number} unit Pixels per game unit.
   * @param {import('../systems/match.js').Match} match
   * @param {import('./play-render.js').Effects} effects
   * @param {number} selfId
   */
  function paintMap(map, unit, match, effects, selfId) {
    const side = Math.round(REACH * 2 * unit);
    const now = lookOf(match.world, effects);
    const other = taken.map !== map || taken.match !== match || map.width !== side;
    // Small changes can wait a little; the last one is always shown in the end.
    if (!other && (now === taken.look || Math.abs(match.clock - taken.clock) < 1 / TRIALS.mapHz)) return;
    if (taken.map !== map) onRestored(map, () => Object.assign(taken, { look: '', clock: -Infinity })); // blank again
    map.width = map.height = side; // also clears it
    const ctx = /** @type {CanvasRenderingContext2D} */ (map.getContext('2d'));
    ctx.setTransform(unit, 0, 0, unit, (REACH - ARENA.x) * unit, (REACH - ARENA.y) * unit);
    paint(ctx, match.world, effects, selfId);
    taken = { map, match, look: now, clock: match.clock };
  }

  return {
    /**
     * @param {CanvasRenderingContext2D} ctx
     * @param {import('../systems/match.js').Match} match
     * @param {import('./play-render.js').Effects} effects
     * @param {number} selfId The local player's crab (a dead one only watches the trials).
     * @param {(key: string) => string} t Translates a text key.
     * @param {{x: number, y: number} | null} [pointer] The local player's.
     * @param {HTMLCanvasElement | null} [map] Card pick: the canvas the arena goes on.
     */
    draw(ctx, match, effects, selfId, t, pointer = null, map = null) {
      if (match.phase === 'combat') {
        drawStillSea(ctx);
        ctx.save();
        applyArenaView(ctx);
        paint(ctx, match.world, effects, selfId);
        ctx.restore();
        return;
      }
      const trialTime = match.trial?.time ?? 0;
      // The ranking goes on from the water of the trial.
      openSea(ctx, match.phase === 'trial' ? trialTime : match.phase === 'ranking' ? trialTime + match.clock : match.clock);
      if (match.phase === 'trial') drawTrial(ctx, match, selfId, t, pointer);
      if (match.phase === 'cards' && map) paintMap(map, ctx.canvas.width / VIEW.width, match, effects, selfId);
    }
  };
}
