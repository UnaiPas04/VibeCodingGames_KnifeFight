// What to do when the browser loses its canvases: a driver restart, a computer that slept or a graphics
// card without memory empties them all, and gives them back blank, with a new context state (no
// scale). A canvas must then be set up again (onRestored), and a kept picture painted again (createPicture).

/**
 * Call fn every time the browser gives back a canvas it had lost: blank, and with its context as new.
 * @param {HTMLCanvasElement} canvas
 * @param {() => void} fn
 */
export function onRestored(canvas, fn) {
  canvas.addEventListener('contextrestored', fn);
}

/** Is it lost right now? Copying it would draw nothing: make another one. @param {HTMLCanvasElement} canvas */
export const isLost = (canvas) => canvas.getContext('2d')?.isContextLost?.() ?? false;

/**
 * Paint a canvas once, and again each time it was lost.
 * @param {HTMLCanvasElement} canvas A new one.
 * @param {(ctx: CanvasRenderingContext2D) => void} paint Gets the context as new: it sets the scale too.
 * @param {CanvasRenderingContext2DSettings} [settings]
 */
export function keepPainted(canvas, paint, settings) {
  const ctx = canvas.getContext('2d', settings);
  if (!ctx) throw new Error('keepPainted: the canvas has no 2D context');
  paint(ctx);
  onRestored(canvas, () => paint(ctx));
}

/**
 * A new canvas with a picture that stays on it.
 * @param {number} width In pixels. @param {number} height
 * @param {(ctx: CanvasRenderingContext2D) => void} paint See keepPainted.
 * @param {CanvasRenderingContext2DSettings} [settings]
 */
export function createPicture(width, height, paint, settings) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  keepPainted(canvas, paint, settings);
  return canvas;
}
