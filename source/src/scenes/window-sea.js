// The sea behind the game fills the window, but the game's canvas keeps its 16:9 shape. Whatever sea
// a scene draws there says it here (showSea), and scenes/surround.js goes on with it around the canvas.

import { VIEW } from '../config.js';

/** @typedef {{x: number, y: number, w: number, h: number}} Box Its middle, and half its width and height. */
/** @typedef {{paint: (ctx: CanvasRenderingContext2D) => void, still: boolean}} Sea Still: every frame is the same. */

/** The game's own view. @type {Readonly<Box>} */
export const VIEW_BOX = { h: VIEW.height / 2, w: VIEW.width / 2, x: VIEW.width / 2, y: VIEW.height / 2 };

/** The window, in the game's units around the middle of its view: at least the view itself. @type {Readonly<Box>} */
let box = VIEW_BOX;
/** The sea drawn since the last takeSea. @type {Sea | null} */
let shown = null;

/** How much of the sea the window shows. @param {number} width @param {number} height In the game's units. */
export function setSeaExtent(width, height) {
  box = { ...VIEW_BOX, h: Math.max(VIEW.height, Math.round(height)) / 2, w: Math.max(VIEW.width, Math.round(width)) / 2 };
}

export const seaBox = () => box;

/** Tell what is behind the game in this frame. @param {Sea} sea */
export function showSea(sea) {
  shown = sea;
}

/** The sea shown since this was last asked, or null. */
export function takeSea() {
  const last = shown;
  shown = null;
  return last;
}
