// The small still picture next to a name: a crab (trial panel, results) or an enemy (results).

import { TRIAL_PANEL, URCHINS } from '../config.js';
import { createPicture } from '../core/picture.js';
import { CRAB_SHAPES, drawCrabArt } from '../scenes/crab-art.js';
import { drawUrchin } from '../scenes/urchin-art.js';

/** @typedef {(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => void} DrawBody  Looking right. */

/**
 * Every kind of enemy: the color of its bars in the chart, and its drawing.
 * @type {Record<import('../systems/enemies.js').EnemyKind, {color: string, draw: DrawBody}>}
 */
export const ENEMY_LOOKS = {
  urchin: { color: URCHINS.color, draw: (ctx, x, y, r) => drawUrchin(ctx, x, y, r, 0) }
};

/** @param {DrawBody} draw */
function portrait(draw) {
  const { crabRadius, crabSize } = TRIAL_PANEL;
  const scale = 2; // drawn at twice the size: sharp on high-density screens
  const canvas = createPicture(crabSize * scale, crabSize * scale, (ctx) => {
    ctx.scale(scale, scale);
    draw(ctx, crabSize / 2, crabSize / 2, crabRadius);
  });
  canvas.style.width = canvas.style.height = `${crabSize}px`;
  return canvas;
}

/** A crab in its color. @param {string} tint */
export const crabPicture = (tint) => portrait((ctx, x, y, r) => drawCrabArt(ctx, CRAB_SHAPES, { x, y, r, facing: 0, tint, armed: false }));

/** @param {import('../systems/enemies.js').EnemyKind} kind */
export const enemyPicture = (kind) => portrait(ENEMY_LOOKS[kind].draw);
