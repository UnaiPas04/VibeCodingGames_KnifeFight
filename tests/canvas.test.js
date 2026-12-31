// The game's canvas (core/canvas.js): as sharp as the screen, up to a limit that saves graphics memory.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createView } from '../source/src/core/canvas.js';

/** Make a view in a window, in CSS pixels. @param {number} clientWidth @param {number} clientHeight @param {number} devicePixelRatio @param {number} [maxPixels] */
function viewIn(clientWidth, clientHeight, devicePixelRatio, maxPixels) {
  /** @type {any} */ (globalThis).window = { addEventListener() {}, devicePixelRatio };
  const seen = { scale: 0 };
  const canvas = /** @type {any} */ ({
    addEventListener() {},
    getBoundingClientRect: () => ({ height: parseFloat(canvas.style.height), left: 0, top: 0, width: parseFloat(canvas.style.width) }),
    getContext: () => ({ setTransform: (/** @type {number} */ a) => void (seen.scale = a) }),
    parentElement: { clientHeight, clientWidth },
    style: {}
  });
  const view = createView({ canvas, height: 360, maxPixels, width: 640 });
  return { css: canvas.style.width, scale: seen.scale, size: [canvas.width, canvas.height], view };
}

test('canvas: one pixel per screen pixel below the limit', () => {
  assert.deepEqual(viewIn(1280, 720, 1, 1920).size, [1280, 720]);
  assert.deepEqual(viewIn(1280, 720, 1.5, 1920).size, [1920, 1080]);
  assert.deepEqual(viewIn(1920, 1080, 2).size, [3840, 2160], 'no limit by default');
});

test('canvas: larger screens stretch a picture of the largest size, and the pointer still matches', () => {
  for (const [w, h, ratio] of [[1920, 1080, 2], [3840, 2160, 1], [2560, 1440, 1.25]]) {
    const { css, scale, size, view } = viewIn(w, h, ratio, 1920);
    assert.deepEqual([size, css, scale], [[1920, 1080], `${w}px`, 3]);
    assert.deepEqual(view.toGame(w / 2, h / 2), { x: 320, y: 180 });
  }
});
