// The sea around the arena in combat: the one behind the menus, without krill or bubbles and stopped.
// It is painted once and kept: each frame only copies the picture, so the combat has the time for itself.

import { paintSea } from './menu-sea.js';
import { VIEW_BOX, seaBox, showSea } from './window-sea.js';
import { VIEW } from '../config.js';

/** The last picture, as large as the canvas it was for. @type {{canvas: HTMLCanvasElement, box: Readonly<import('./window-sea.js').Box>} | null} */
let kept = null;

/** @param {CanvasRenderingContext2D} ctx One that shows the game's view. @param {Readonly<import('./window-sea.js').Box>} box How far the sea goes. */
function drawPicture(ctx, box) {
  const { height, width } = ctx.canvas;
  if (!kept || kept.box !== box || kept.canvas.width !== width || kept.canvas.height !== height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const picture = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', { alpha: false }));
    picture.scale(width / VIEW.width, height / VIEW.height);
    paintSea(picture, box);
    kept = { box, canvas };
  }
  ctx.drawImage(kept.canvas, 0, 0, VIEW.width, VIEW.height);
}

/** The sea of the whole window; the game's canvas shows its middle. @param {CanvasRenderingContext2D} ctx */
export function drawStillSea(ctx) {
  const box = seaBox();
  drawPicture(ctx, box);
  showSea({ paint: (around) => paintSea(around, box), still: true });
}

/** The sea of a picture of its own with the size of the view, like the tutorial's video. @param {CanvasRenderingContext2D} ctx */
export const drawSmallStillSea = (ctx) => drawPicture(ctx, VIEW_BOX);
