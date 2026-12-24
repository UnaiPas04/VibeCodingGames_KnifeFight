// Won krill flying to the krill row under a trial: when the local player's score grows, each new
// krill flies from where it was won (the trial says where) to its slot in the row, which fills when
// it lands, and a "+1" / "+2" shows next to the row for a moment. Drawing only: the tracking below
// is plain data (tested without a canvas); the trial's score never changes here.

import { TRIALS } from '../../config.js';
import { drawKrill, drawNumber } from './kit.js';

const FLY = TRIALS.prizeFly;

/** @typedef {{x: number, y: number}} Point */
/** @typedef {{slot: number, from: Point, start: number}} Flight */
/**
 * @typedef {object} PrizeTracker
 * @property {number | null} score The score last seen (null: none yet).
 * @property {Flight[]} flights Krill on their way to the row.
 * @property {{n: number, at: number} | null} label The last "+n" and when it showed.
 */

/** @returns {PrizeTracker} */
export const createPrizeTracker = () => ({ score: null, flights: [], label: null });

/**
 * Note the score at this time. When it grew, the new krill take off from `from` (one point per
 * krill; fewer points are reused in turn), one after another.
 * @param {PrizeTracker} tracker
 * @param {number} score
 * @param {number} time
 * @param {() => Point[]} from Where the krill were won (asked only when the score grew).
 */
export function trackPrize(tracker, score, time, from) {
  tracker.flights = tracker.flights.filter((f) => time < f.start + FLY.time);
  if (tracker.score === null || score < tracker.score) {
    // First look (or the trial started over, as the tutorial's videos do): nothing flies.
    tracker.score = score;
    tracker.flights = [];
    tracker.label = null;
    return;
  }
  const n = score - tracker.score;
  if (n <= 0) return;
  const points = from();
  if (!points.length) throw new Error('trackPrize: no point to fly from');
  for (let k = 0; k < n; k++) tracker.flights.push({ slot: tracker.score + k, from: points[k % points.length], start: time + k * FLY.stagger });
  tracker.label = { n, at: time };
  tracker.score = score;
}

/** Whether slot i of the row shows its krill: won, and not still flying there. @param {PrizeTracker} tracker @param {number} i */
export const landed = (tracker, i) => tracker.score !== null && i < tracker.score && !tracker.flights.some((f) => f.slot === i);

/**
 * Where a flying krill is at this time (null: not yet off): eased in and out, along a small arc.
 * @param {Flight} f
 * @param {Point} to Its slot in the row.
 * @param {number} time
 * @returns {Point | null}
 */
export function flightAt(f, to, time) {
  const k = (time - f.start) / FLY.time;
  if (k < 0) return null;
  const c = Math.min(k, 1);
  const e = c < 0.5 ? 2 * c * c : 1 - (2 - 2 * c) ** 2 / 2;
  const lift = Math.sin(c * Math.PI) * FLY.arc;
  return { x: f.from.x + (to.x - f.from.x) * e, y: f.from.y + (to.y - f.from.y) * e - lift };
}

/**
 * The row of krill under a trial, the krill flying to it and the last "+n" next to it.
 * @param {CanvasRenderingContext2D} ctx
 * @param {PrizeTracker} tracker
 * @param {number} goal Slots in the row.
 * @param {number} time
 * @param {(i: number) => Point} slotAt Center of slot i.
 * @param {number} size Krill radius in the row.
 */
export function drawPrizeRow(ctx, tracker, goal, time, slotAt, size) {
  for (let i = 0; i < goal; i++) {
    const at = slotAt(i);
    drawKrill(ctx, at.x, at.y, size, landed(tracker, i));
  }
  for (const f of tracker.flights) {
    const to = slotAt(f.slot);
    const at = flightAt(f, to, time);
    // Waiting its turn: it stays where it was won; flying: it shrinks to the row's size.
    const k = Math.max(0, (time - f.start) / FLY.time);
    const r = FLY.size + (size - FLY.size) * Math.min(k, 1);
    drawKrill(ctx, at?.x ?? f.from.x, at?.y ?? f.from.y, r, true);
  }
  const label = tracker.label;
  if (label && time < label.at + FLY.labelTime) {
    const k = (time - label.at) / FLY.labelTime;
    const end = slotAt(goal - 1);
    ctx.save();
    ctx.globalAlpha = 1 - k * k;
    drawNumber(ctx, `+${label.n}`, end.x + FLY.labelGap, end.y - k * FLY.labelRise, FLY.labelFont, TRIALS.gold);
    ctx.restore();
  }
}
