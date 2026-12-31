// Stamps: drawings that are costly to draw and do not change, kept as small pictures and copied
// every frame. Each is made at a few sizes only (a bit larger than shown), so it stays sharp when
// turned or scaled; the least recently used ones are dropped.

import { isLost, keepPainted } from './picture.js';

/** Stamps are drawn this many times larger than shown at least, so turning them does not blur them. */
const OVERSAMPLE = 1.5;
/** Largest stamp side, in pixels, unless asked otherwise: larger ones (the shape editor zoomed in) are drawn directly. */
const MAX_SIDE = 1024;

/** Pixels per unit a stamp is made at: steps of half a power of two, never below what is needed. @param {number} scale Pixels per unit on screen. */
export const stampScale = (scale) => 2 ** (Math.ceil(Math.log2(scale * OVERSAMPLE) * 2) / 2);

/** A new picture, or null where there is no page (unit tests): everything is drawn directly there. @param {number} side */
function pageCanvas(side) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  return canvas;
}

/** @param {{max?: number, maxSide?: number, makeCanvas?: (side: number) => HTMLCanvasElement | null}} [options] Max: stamps kept; maxSide: their largest side, in pixels. */
export function createStamps({ max = 96, maxSide = MAX_SIDE, makeCanvas = pageCanvas } = {}) {
  /** @type {Map<string, HTMLCanvasElement>} Least recently used first. */
  const kept = new Map();
  return {
    /**
     * Draw a stamp centered on the canvas origin, making it the first time.
     * @param {CanvasRenderingContext2D} ctx
     * @param {string} key What it shows: the same key is always the same drawing.
     * @param {number} reach How far the drawing goes from its center, in the canvas's units.
     * @param {(ctx: CanvasRenderingContext2D) => void} paint Draws it around the origin.
     */
    draw(ctx, key, reach, paint) {
      const m = ctx.getTransform?.();
      const shown = m ? Math.hypot(m.a, m.b) : 0;
      if (!(shown > 0) || !(reach > 0)) return paint(ctx);
      const scale = stampScale(shown);
      const side = Math.ceil(2 * reach * scale) + 2;
      if (side > maxSide) return paint(ctx);
      const id = `${scale}|${key}`;
      let stamp = kept.get(id);
      kept.delete(id); // back in as the most recent
      if (!stamp || isLost(stamp)) {
        const canvas = makeCanvas(side);
        if (!canvas) return paint(ctx);
        keepPainted(canvas, (into) => {
          into.setTransform(scale, 0, 0, scale, side / 2, side / 2);
          paint(into);
        });
        stamp = canvas;
      }
      kept.set(id, stamp);
      if (kept.size > max) kept.delete(/** @type {string} */ (kept.keys().next().value));
      const size = stamp.width / scale;
      ctx.drawImage(stamp, -size / 2, -size / 2, size, size);
    }
  };
}
