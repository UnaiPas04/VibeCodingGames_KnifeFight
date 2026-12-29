// What the trials are drawn on: small islands with the sand, the water and the foam of the arena
// (scenes/island-art.js) on deep water with weeds (scenes/deep-sea.js), a target and cards. The other
// pieces (jellyfish, clam, the tray of the krill row): pieces.js. Drawing only, never the rules.

import { ARENA, CARDS, TRIALS } from '../../config.js';
import { drawPairsBack } from '../card-back.js';
import { drawIsland, drawLagoon, widened } from '../island-art.js';
import { streamFoam, streamWeeds } from './pieces.js';
import { box, disc, grown, line } from './shapes.js';

/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {import('../island-art.js').Shape} Shape */
/** @typedef {{x: number, y: number, w: number, h: number}} Rect */

const { aim: AIM, current: CUR, fishing: FISH, pairs: PAIRS } = TRIALS;
const { gap, h: cardH, w: cardW } = PAIRS.card;
/** Rings of the target, and corner radius of a card. */
const RINGS = 5;
const CORNER = 5;
/** Width of the sand around the water of a trial. */
const SAND = 16;
/** Where the krill swim. @type {Shape} */
const POND = { x: FISH.pond.x, y: FISH.pond.y, w: FISH.pond.radius, h: FISH.pond.radius };
/** The water to cross: a bit more than the crabs can reach, so the waves never uncover them. @type {Shape} */
export const STRIP = { x: CUR.strip.x, y: CUR.strip.y, w: CUR.strip.w / 2 + 4, h: CUR.strip.h / 2 + 4, square: 12 };
/** The sand under the cards. @type {Shape} */
const TABLE = { x: PAIRS.card.x, y: PAIRS.card.y, w: 2 * cardW + 1.5 * gap + 20, h: cardH + gap / 2 + 20, square: 5 };
/** The weeds beside the water to cross: side and height. @type {[-1 | 1, number][]} */
const WEEDS = [[-1, -0.3], [-1, 0.05], [-1, 0.38], [1, -0.12], [1, 0.22], [1, 0.45]];

/** Fishing: the lagoon the krill swim in. @param {Ctx} ctx @param {number} t Trial seconds. */
export function drawPond(ctx, t) {
  drawIsland(ctx, widened(POND, SAND), t);
  drawLagoon(ctx, POND, t);
}

/** Aim: the target (the krill goes on its center). @param {Ctx} ctx */
export function drawTarget(ctx) {
  const { radius, rings, x, y } = AIM.target;
  for (let i = 0; i < RINGS; i++) disc(ctx, x, y, radius * (1 - i / RINGS), rings[i % rings.length]);
  disc(ctx, x, y, radius);
  line(ctx, 'rgba(0,0,0,0.55)', 2);
}

/** Current: the water to cross, its stream and the weeds beside it. @param {Ctx} ctx @param {number} t Trial seconds. */
export function drawStrip(ctx, t) {
  drawIsland(ctx, { ...widened(STRIP, SAND), square: 6 }, t);
  drawLagoon(ctx, STRIP, t);
  streamFoam(ctx, t, ARENA.foam);
  streamWeeds(ctx, t, WEEDS);
}

/** Pairs: the sand under the cards. @param {Ctx} ctx @param {number} t Trial seconds. */
export const drawTable = (ctx, t) => drawIsland(ctx, TABLE, t);

/** Pairs: a card face down. @param {Ctx} ctx @param {Rect} rect */
export const drawCardBack = (ctx, rect) => drawPairsBack(ctx, rect, CORNER);

/** Pairs: a card face up: dark like the prize cards, with a frame in its krill's color (the krill goes on its center). @param {Ctx} ctx @param {Rect} rect @param {string} color */
export function drawCardFace(ctx, rect, color) {
  box(ctx, grown(rect, -1), CORNER - 1);
  ctx.fillStyle = CARDS.face;
  ctx.fill();
  line(ctx, color, 2);
}

/** Pairs: around a pair just found or a wrong one. @param {Ctx} ctx @param {Rect} rect @param {string} color */
export function drawCardRing(ctx, rect, color) {
  box(ctx, grown(rect, 2.5), CORNER + 2.5);
  line(ctx, color, 2);
}

/** Pairs: the mark a card that went away leaves on the sand. @param {Ctx} ctx @param {Rect} rect */
export function drawCardGone(ctx, rect) {
  box(ctx, grown(rect, -1), CORNER);
  ctx.fillStyle = 'rgba(30,18,8,0.2)';
  ctx.fill();
}
