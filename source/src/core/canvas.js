// Canvas with a fixed logical resolution, scaled to fit the window.

import { onRestored } from './picture.js';

/**
 * @typedef {object} CanvasOptions
 * @property {HTMLCanvasElement} canvas
 * @property {number} width Logical width in game units.
 * @property {number} height Logical height in game units.
 * @property {number} [maxPixels] Longest side of its picture, in pixels: larger screens stretch it (no limit by default).
 * @property {boolean} [pixelArt=false] Integer scaling and no smoothing (crisp pixels).
 */

/**
 * Pixels of a canvas per CSS pixel: as many as the screen has, unless its longest side would go over a limit.
 * @param {number} cssW @param {number} cssH @param {number} maxPixels
 */
export const pixelDensity = (cssW, cssH, maxPixels) => Math.min(window.devicePixelRatio || 1, maxPixels / Math.max(1, cssW, cssH));

/** @param {CanvasOptions} options */
export function createView({ canvas, width, height, maxPixels = Infinity, pixelArt = false }) {
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', { alpha: false }));
  const view = { canvas, ctx, width, height, scale: 1, pixelArt };

  function resize() {
    const parent = canvas.parentElement ?? document.body;
    const availW = parent.clientWidth;
    const availH = parent.clientHeight;
    let scale = Math.min(availW / width, availH / height);
    if (pixelArt) scale = Math.max(1, Math.floor(scale));
    view.scale = scale;

    // CSS size in CSS pixels; backing store in device pixels for sharp output, up to maxPixels.
    const cssW = Math.floor(width * scale);
    const cssH = Math.floor(height * scale);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    const density = pixelDensity(cssW, cssH, maxPixels);
    canvas.width = pixelArt ? width : Math.round(cssW * density);
    canvas.height = pixelArt ? height : Math.round(cssH * density);

    // Resizing resets the context state, so re-apply everything here.
    const s = canvas.width / width;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.imageSmoothingEnabled = !pixelArt;
    canvas.style.imageRendering = pixelArt ? 'pixelated' : 'auto';
  }

  /**
   * Convert a client (CSS pixel) position to game units.
   * @param {number} clientX
   * @param {number} clientY
   */
  function toGame(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * width,
      y: ((clientY - rect.top) / rect.height) * height
    };
  }

  window.addEventListener('resize', resize);
  onRestored(canvas, resize);
  resize();
  return Object.assign(view, { resize, toGame });
}
