// Canvases the browser loses and gives back (core/picture.js): blank, and with their context as new.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createView } from '../source/src/core/canvas.js';
import { createPicture } from '../source/src/core/picture.js';
import { createStamps } from '../source/src/core/stamps.js';
import { createMenuSea } from '../source/src/scenes/menu-sea.js';
import { createSurround } from '../source/src/scenes/surround.js';

/** A canvas that can be lost and restored. Its context remembers its scale, as the real one. */
function fakeCanvas() {
  /** @type {Record<string, () => void>} */
  const listeners = {};
  const known = {
    lost: false,
    scale: 1,
    isContextLost: () => known.lost,
    setTransform: (/** @type {number} */ a) => void (known.scale = a),
    getTransform: () => ({ a: known.scale, b: 0 })
  };
  const ctx = new Proxy(known, { get: (target, key) => (key in target ? /** @type {any} */ (target)[key] : () => ({ addColorStop() {} })) });
  return /** @type {any} */ ({
    addEventListener: (/** @type {string} */ name, /** @type {() => void} */ fn) => void (listeners[name] = fn),
    getContext: () => ctx,
    height: 0,
    lose: () => void Object.assign(known, { lost: true, scale: 1 }),
    parentElement: { clientHeight: 720, clientWidth: 1280 },
    restore() {
      known.lost = false;
      listeners.contextrestored?.();
    },
    style: {},
    width: 0
  });
}

const page = /** @type {any} */ (globalThis);
page.document = { createElement: fakeCanvas };
page.window = { addEventListener() {}, devicePixelRatio: 1, innerHeight: 720, innerWidth: 1280 };

for (const [name, create] of /** @type {[string, (canvas: any) => void][]} */ ([
  ['the game', (canvas) => void createView({ canvas, width: 640, height: 360 })],
  ['the sea behind the menus', createMenuSea],
  ['the sea around the game', createSurround]
])) {
  test(`lost canvas: ${name} gets its scale back (it was left in a corner of the window)`, () => {
    const canvas = fakeCanvas();
    create(canvas);
    const { scale } = canvas.getContext();
    assert.equal(scale, 2);
    canvas.lose();
    canvas.restore();
    assert.equal(canvas.getContext().scale, scale);
  });
}

test('lost canvas: a kept picture is painted again', () => {
  let painted = 0;
  const canvas = /** @type {any} */ (createPicture(10, 20, () => painted++));
  assert.deepEqual([canvas.width, canvas.height, painted], [10, 20, 1]);
  canvas.lose();
  canvas.restore();
  assert.equal(painted, 2);
});

test('lost canvas: a lost stamp is replaced, a restored one painted again', () => {
  /** @type {any[]} */
  const made = [];
  const stamps = createStamps({ makeCanvas: () => (made.push(fakeCanvas()), made[made.length - 1]) });
  let painted = 0;
  const draw = () => stamps.draw(fakeCanvas().getContext(), 'krill', 5, () => painted++);
  draw();
  made[0].lose();
  draw();
  assert.deepEqual([made.length, painted], [2, 2], 'not copied while lost');
  made[1].lose();
  made[1].restore();
  draw();
  assert.deepEqual([made.length, painted], [2, 3]);
});
