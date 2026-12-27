// The sea urchin's drawing, shared by the combat (play-render.js) and the current trial: its shape
// art (assets/art/sea-urchin.json, made with npm run art) turned so its eyes look the way it goes.

import { ARENA, URCHINS } from '../config.js';
import { drawArt, drawStillArt } from '../core/shape-art-draw.js';
import { PROP_ART } from './prop-art.js';

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x @param {number} y
 * @param {number} r The radius that stings (the design's radius maps to it).
 * @param {number} facing Radians: where it looks.
 * @param {import('../core/shape-art.js').Art} [art]
 */
export function drawUrchin(ctx, x, y, r, facing, art = PROP_ART['sea-urchin']) {
  // The shape editor's design changes as it is edited: drawn shape by shape.
  const draw = art === PROP_ART['sea-urchin'] ? drawStillArt : drawArt;
  draw(ctx, art, { x, y, size: r, angle: facing });
}

/** Where an urchin that has not moved yet looks: the center of the arena, as it comes out of the wall. @param {{x: number, y: number}} u */
const inwards = (u) => Math.atan2(ARENA.y - u.y, ARENA.x - u.x);

/**
 * Where each urchin looks: the way it moves, worked out from its positions (guests online only get
 * those). It turns little by little, and tiny shoves from the others do not turn it. Pushed by a
 * slash it keeps looking where it did.
 */
export function createUrchinFacings() {
  /** @type {Map<number, {x: number, y: number, facing: number, to: number, hold: number}>} By urchin id: where it was when it last picked a direction, where it looks, that direction, and seconds until it may pick another. */
  const looks = new Map();
  return {
    /** @param {{id: number, x: number, y: number, push?: object | null}[]} urchins @param {number} dt */
    update(urchins, dt) {
      const here = new Set(urchins.map((u) => u.id));
      for (const id of looks.keys()) if (!here.has(id)) looks.delete(id);
      for (const u of urchins) {
        const look = looks.get(u.id);
        if (!look) {
          looks.set(u.id, { x: u.x, y: u.y, facing: inwards(u), to: inwards(u), hold: 0 });
          continue;
        }
        look.hold = u.push ? URCHINS.facing.hold : Math.max(0, look.hold - dt);
        if (look.hold > 0) Object.assign(look, { x: u.x, y: u.y }); // that way does not count
        const dx = u.x - look.x;
        const dy = u.y - look.y;
        if (Math.hypot(dx, dy) >= URCHINS.facing.step) Object.assign(look, { x: u.x, y: u.y, to: Math.atan2(dy, dx) });
        const turn = Math.atan2(Math.sin(look.to - look.facing), Math.cos(look.to - look.facing)); // the short way around
        look.facing += turn * (1 - Math.exp(-URCHINS.facing.turn * dt));
      }
    },
    /** @param {{id: number, x: number, y: number}} u */
    of: (u) => looks.get(u.id)?.facing ?? inwards(u)
  };
}
