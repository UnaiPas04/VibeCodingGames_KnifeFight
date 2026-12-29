// Draws the weeds of the sea floor, waving with the current: behind the menus (menu-sea.js) and in
// the deep water of the trials (deep-sea.js). Where they bend: sea-life.js.

import { weedLine } from './sea-life.js';

/** @typedef {CanvasRenderingContext2D} Ctx */

/**
 * A weed in the current fill color, thinner towards its tip.
 * @param {Ctx} ctx @param {import('./sea-life.js').Weed} weed
 * @param {number} x Its root. @param {number} root Its height there. @param {number} time Seconds.
 */
export function drawWeed(ctx, weed, x, root, time) {
  const line = weedLine(weed, time);
  // Up one side and down the other.
  const side = (/** @type {number} */ s) => line.map((p, j) => ({ x: x + p.x + s * (weed.wide / 2) * (1 - (j / (line.length - 1)) ** 2), y: root + p.y }));
  smoothPath(ctx, [...side(-1), ...side(1).reverse()]);
  ctx.fill();
}

/** A closed path through the points, rounded except at both ends. @param {Ctx} ctx @param {{x: number, y: number}[]} points */
function smoothPath(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i++) {
    const [p, q] = [points[i], points[i + 1]];
    ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
  }
  const end = points[points.length - 1];
  ctx.lineTo(end.x, end.y);
  ctx.closePath();
}
