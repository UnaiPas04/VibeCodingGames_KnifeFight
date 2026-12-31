// The sea outside the game's canvas: the canvas keeps its 16:9 shape, so in most
// windows there are bars beside it (or over and under it). Its own canvas, under the game's, goes on
// with the same sea (window-sea.js) to the edges of the window. A still one is painted only once.

import { MENU_SEA, VIEW } from '../config.js';
import { pixelDensity } from '../core/canvas.js';
import { onRestored } from '../core/picture.js';
import { setSeaExtent, takeSea } from './window-sea.js';

/** Bars thinner than this are not worth a second sea, in pixels. */
const MIN_BAR = 2;

/** @param {HTMLCanvasElement} canvas Fills the window (style.css). */
export function createSurround(canvas) {
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', { alpha: false }));
  let bars = false;
  let area = { h: VIEW.height, w: VIEW.width };
  /** The still sea on the canvas now: 'clear' or 'veiled'; null if it has another one. @type {string | null} */
  let painted = null;

  function resize() {
    painted = null;
    const { innerHeight: h, innerWidth: w } = window;
    const unit = Math.min(w / VIEW.width, h / VIEW.height); // pixels per game unit, as in core/canvas.js
    bars = w - VIEW.width * unit > MIN_BAR || h - VIEW.height * unit > MIN_BAR;
    area = { h: h / unit, w: w / unit };
    setSeaExtent(area.w, area.h);
    const scale = pixelDensity(w, h, MENU_SEA.maxPixels);
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const s = unit * scale;
    ctx.setTransform(s, 0, 0, s, canvas.width / 2 - (VIEW.width / 2) * s, canvas.height / 2 - (VIEW.height / 2) * s);
  }

  window.addEventListener('resize', resize);
  onRestored(canvas, resize);
  resize();

  return {
    /** After the game is drawn: go on with its sea, if it showed one. @param {boolean} veiled A menu is open over the match. */
    render(veiled) {
      const sea = takeSea();
      const on = bars && sea !== null;
      if (canvas.hidden === on) canvas.hidden = !on;
      if (!on) return;
      const look = sea.still ? (veiled ? 'veiled' : 'clear') : null;
      if (look !== null && look === painted) return;
      painted = look;
      sea.paint(ctx);
      if (!veiled) return;
      ctx.fillStyle = MENU_SEA.veil;
      ctx.fillRect((VIEW.width - area.w) / 2, (VIEW.height - area.h) / 2, area.w, area.h);
    }
  };
}
