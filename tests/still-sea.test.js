// The sea around the arena in combat: painted once and copied in each frame; around the game's canvas
// it is painted again only when it would look different.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { VIEW } from '../source/src/config.js';

/** A canvas that counts what is painted on it. @param {number} width @param {number} height */
function fakeCanvas(width = 0, height = 0) {
  const seen = { copies: 0, fills: 0 };
  const canvas = /** @type {any} */ ({ addEventListener() {}, height, hidden: true, seen, width });
  const known = { canvas, isContextLost: () => false, drawImage: () => void seen.copies++, fill: () => void seen.fills++ };
  const ctx = new Proxy(known, { get: (target, key) => (key in target ? /** @type {any} */ (target)[key] : () => ({ addColorStop() {} })), set: () => true });
  canvas.getContext = () => ctx;
  return canvas;
}

/** @type {any[]} */
const made = [];
const page = /** @type {any} */ (globalThis);
page.document = { createElement: () => (made.push(fakeCanvas()), made[made.length - 1]) };
page.window = { addEventListener() {}, devicePixelRatio: 1, innerHeight: 720, innerWidth: 1600 };

const { drawStillSea } = await import('../source/src/scenes/still-sea.js');
const { openSea } = await import('../source/src/scenes/deep-sea.js');
const { createSurround } = await import('../source/src/scenes/surround.js');

test('combat sea: one picture for all the frames, another one for another canvas size', () => {
  const game = fakeCanvas(VIEW.width * 2, VIEW.height * 2);
  for (let i = 0; i < 50; i++) drawStillSea(game.getContext());
  const pictures = () => made.filter((c) => c.width === game.width).length;
  assert.equal(pictures(), 1);
  assert.deepEqual(game.seen, { copies: 50, fills: 0 }, 'a frame is only a copy');
  game.width = VIEW.width;
  game.height = VIEW.height;
  drawStillSea(game.getContext());
  assert.equal(pictures(), 1);
});

test('around the canvas: a still sea is painted once, and again after a pause or another sea', () => {
  const game = fakeCanvas(VIEW.width, VIEW.height).getContext();
  const canvas = fakeCanvas();
  const surround = createSurround(canvas);
  /** Was it painted in this frame? @param {() => void} draw @param {boolean} [veiled] */
  const frame = (draw, veiled = false) => {
    const before = canvas.seen.fills;
    draw();
    surround.render(veiled);
    return canvas.seen.fills > before;
  };
  const still = () => drawStillSea(game);
  assert.deepEqual([frame(still), frame(still), frame(still)], [true, false, false]);
  assert.equal(canvas.hidden, false);
  assert.deepEqual([frame(still, true), frame(still, true), frame(still)], [true, false, true]);
  assert.deepEqual([frame(() => openSea(game, 1)), frame(() => openSea(game, 2)), frame(still), frame(still)], [true, true, true, false]);
  frame(() => {});
  assert.equal(canvas.hidden, true, 'no sea, nothing around');
  assert.ok(!frame(still) && !canvas.hidden, 'it was still there');
});
