// The little live crabs of the room list, one canvas each: the game's own crab in the player's color,
// walking on the spot, turning and stabbing (scenes/idle-crab.js). Look and numbers: ROOM_CRABS.

import { ROOM_CRABS } from '../config.js';
import { mixSeed } from '../core/rng.js';
import { phaseAt } from '../core/shape-art.js';
import { createCrab } from '../entities/crab.js';
import { CRAB_SHAPES } from '../scenes/crab-art.js';
import { idleCrabAt } from '../scenes/idle-crab.js';
import { drawCrab } from '../scenes/play-render.js';

/** @typedef {{canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, crab: import('../entities/crab.js').Crab, seed: number}} Avatar */

export function createCrabAvatars() {
  /** @type {Map<string, Avatar>} By player or bot id: a list drawn again keeps its crabs going. */
  const avatars = new Map();
  const visit = Math.floor(Math.random() * 2 ** 31); // other moves every time the game opens

  /** @param {string} id @returns {Avatar} */
  function create(id) {
    const canvas = document.createElement('canvas');
    canvas.className = 'crab-avatar';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.width = `${ROOM_CRABS.width}px`;
    canvas.style.height = `${ROOM_CRABS.height}px`;
    return {
      canvas,
      ctx: /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')),
      crab: createCrab({ id: 0, color: '', x: 0, y: 0 }),
      seed: mixSeed(visit, ...[...id].map((c) => c.charCodeAt(0)))
    };
  }

  return {
    /**
     * The crab of a player, to put in its row.
     * @param {string} id
     * @param {string} color
     * @param {boolean} armed With a knife (practice bots have none, so they do not stab).
     */
    element(id, color, armed) {
      let avatar = avatars.get(id);
      if (!avatar) avatars.set(id, (avatar = create(id)));
      Object.assign(avatar.crab, { color, armed });
      return avatar.canvas;
    },
    /** Draw the ones on the page, and forget the rest. @param {number} time Seconds. */
    draw(time) {
      const density = window.devicePixelRatio || 1;
      const [w, h] = [Math.round(ROOM_CRABS.width * density), Math.round(ROOM_CRABS.height * density)];
      const scale = ROOM_CRABS.scale * density;
      for (const [id, { canvas, crab, ctx, seed }] of avatars) {
        if (!canvas.isConnected) {
          avatars.delete(id);
          continue;
        }
        if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
        const { aim, stab, walk } = idleCrabAt(seed, time);
        crab.aim = aim;
        crab.attack = stab === null ? null : { kind: 'stab', t: stab, extend: ROOM_CRABS.stab.extend, arc: 0 };
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, w, h);
        ctx.setTransform(scale, 0, 0, scale, ROOM_CRABS.x * density, h / 2);
        drawCrab(ctx, crab, false, phaseAt(CRAB_SHAPES, walk), time);
      }
    }
  };
}
