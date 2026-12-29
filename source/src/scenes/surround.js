// The sea of the trials outside the game's canvas: the canvas keeps its 16:9 shape, so in most
// windows there are bars beside it (or over and under it). Its own canvas, under the game's, goes on
// with the same sea (deep-sea.js) to the edges of the window.

import { MENU_SEA, VIEW } from '../config.js';
import { openSea, setSeaExtent, takeOpenSea } from './deep-sea.js';

/** Bars thinner than this are not worth a second sea, in pixels. */
const MIN_BAR = 2;

/** @param {HTMLCanvasElement} canvas Fills the window (style.css). */
export function createSurround(canvas) {
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', { alpha: false }));
  let bars = false;
  let area = { h: VIEW.height, w: VIEW.width };

  function resize() {
    const { innerHeight: h, innerWidth: w } = window;
    const unit = Math.min(w / VIEW.width, h / VIEW.height); // pixels per game unit, as in core/canvas.js
    bars = w - VIEW.width * unit > MIN_BAR || h - VIEW.height * unit > MIN_BAR;
    area = { h: h / unit, w: w / unit };
    setSeaExtent(area.w, area.h);
    const scale = Math.min(window.devicePixelRatio || 1, MENU_SEA.maxPixels / Math.max(w, h));
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const s = unit * scale;
    ctx.setTransform(s, 0, 0, s, canvas.width / 2 - (VIEW.width / 2) * s, canvas.height / 2 - (VIEW.height / 2) * s);
  }

  window.addEventListener('resize', resize);
  resize();

  return {
    /** After the game is drawn: go on with its sea, if it showed one. @param {boolean} veiled A menu is open over the match. */
    render(veiled) {
      const t = takeOpenSea();
      const on = bars && t !== null;
      if (canvas.hidden === on) canvas.hidden = !on;
      if (!on) return;
      openSea(ctx, t);
      takeOpenSea(); // that one was mine
      if (!veiled) return;
      ctx.fillStyle = MENU_SEA.veil;
      ctx.fillRect((VIEW.width - area.w) / 2, (VIEW.height - area.h) / 2, area.w, area.h);
    }
  };
}
