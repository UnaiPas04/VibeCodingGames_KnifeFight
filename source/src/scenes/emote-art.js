// The emote of a crab: a happy face in a speech bubble over its name, or under it at the top of the screen (assets/art/emote-happy.json,
// made with npm run art). It pops out with a hop, hops again with every press and fades. Times and sizes: EMOTE in config.js.

import { EMOTE } from '../config.js';
import { clamp } from '../core/math.js';
import { drawArt, drawStillArt } from '../core/shape-art-draw.js';
import { PROP_ART } from './prop-art.js';

/** @typedef {{age: number, again: boolean, hop: number, idle: number}} Emote Seconds since it came out, since its hop started and since the last press; again: another hop comes after this one. */

/** How high it hops, in game units. */
const HOP = EMOTE.hop.by * EMOTE.radius * 2;

/**
 * How it looks now; null once it is over.
 * @param {Pick<Emote, 'age' | 'hop' | 'idle'>} emote
 * @returns {{alpha: number, hop: number, scale: number} | null} hop: how far from its place, in game units.
 */
export function emoteLook({ age, hop, idle }) {
  if (idle >= EMOTE.time) return null;
  const k = clamp(age / EMOTE.pop.time, 0, 1);
  return {
    alpha: clamp((EMOTE.time - idle) / EMOTE.fade, 0, 1),
    hop: Math.sin(clamp(hop / EMOTE.hop.time, 0, 1) * Math.PI) * HOP,
    scale: k + Math.sin(k * Math.PI) * EMOTE.pop.over // it grows past its size and settles
  };
}

/** The emotes on screen, by crab id. One that is already out stays and hops again; pressed in the middle of a hop, it lands first. */
export function createEmotes() {
  /** @type {Map<number, Emote>} */
  const emotes = new Map();
  return {
    /** @param {number} crab */
    start(crab) {
      const e = emotes.get(crab);
      if (!e) return void emotes.set(crab, { age: 0, again: false, hop: 0, idle: 0 });
      e.idle = 0;
      if (e.hop < EMOTE.hop.time) e.again = true;
      else e.hop = 0;
    },
    /** @param {number} dt */
    update(dt) {
      for (const [crab, e] of emotes) {
        e.age += dt;
        e.hop += dt;
        e.idle += dt;
        if (e.again && e.hop >= EMOTE.hop.time) {
          e.hop -= EMOTE.hop.time;
          e.again = false;
        }
        if (!emoteLook(e)) emotes.delete(crab);
      }
    },
    /** Its look now, or null. @param {number} crab */
    of(crab) {
      const e = emotes.get(crab);
      return e ? emoteLook(e) : null;
    }
  };
}

/**
 * Where the bubble goes: over the crab's name, or under the crab when there is no room at the top
 * of the screen (the time left is there).
 * @param {number} top Where the tip of the bubble points from above: right over the name.
 * @param {number} bottom ...and from below: right under the body.
 * @returns {{y: number, under: boolean}} y: its center.
 */
export function emotePlace(top, bottom) {
  const far = EMOTE.radius + EMOTE.tail;
  const under = top - far - EMOTE.radius - HOP < EMOTE.minTop;
  return { y: under ? bottom + far : top - far, under };
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} top See emotePlace.
 * @param {number} bottom
 * @param {{alpha: number, hop: number, scale: number}} look
 */
export function drawEmote(ctx, x, top, bottom, { alpha, hop, scale }) {
  const art = PROP_ART['emote-happy'];
  const { y, under } = emotePlace(top, bottom);
  const size = EMOTE.radius * scale;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (under) {
    // The bubble upside down, so that its tail points up at the crab, with the face as always.
    drawArt(ctx, art, { x, y: y + hop, size, angle: Math.PI, only: ['bubble'] });
    drawArt(ctx, art, { x, y: y + hop, size, only: ['face'] });
  } else drawStillArt(ctx, art, { x, y: y - hop, angle: 0, size });
  ctx.restore();
}
