// Tests for core/input.js: key and pointer sequences, simultaneous and successive presses.
// A fake window (EventTarget) receives synthetic events, so no browser is needed.

import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createInput, syncPointerButtons } from '../source/src/core/input.js';

// Minimal browser globals used by input.js.
globalThis.Element ??= /** @type {any} */ (class {});
globalThis.HTMLElement ??= /** @type {any} */ (class {});

const KEYS = { left: ['KeyA', 'ArrowLeft'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'], spin: ['Space'] };

/** @type {ReturnType<typeof createInput>} */
let input;
/** @type {EventTarget} */
let win;

beforeEach(() => {
  win = new EventTarget();
  /** @type {any} */ (globalThis).window = win;
  input = createInput({ keys: KEYS, target: /** @type {any} */ ({}), toGame: (x, y) => ({ x, y }) });
});

/** @param {string} type @param {object} props */
function fire(type, props) {
  win.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), props));
}
const keydown = (/** @type {string} */ code, repeat = false) => fire('keydown', { code, repeat });
const keyup = (/** @type {string} */ code) => fire('keyup', { code });
const pointer = (/** @type {string} */ type, /** @type {number} */ buttons) => fire(type, { buttons, clientX: 10, clientY: 20 });
/** One fixed update: read inside fn, then consume the edge flags like main.js does. */
function step(fn = () => {}) {
  input.beginStep();
  const result = fn();
  input.endStep();
  return result;
}

test('opposite keys: the one pressed last wins, releasing it goes back to the other', () => {
  keydown('KeyA');
  assert.equal(input.axis('left', 'right'), -1);
  keydown('KeyD'); // rolling from A to D before releasing A
  assert.equal(input.axis('left', 'right'), 1);
  keyup('KeyD');
  assert.equal(input.axis('left', 'right'), -1);
  keyup('KeyA');
  assert.equal(input.axis('left', 'right'), 0);
});

test('two keys bound to the same action: releasing one keeps the action held', () => {
  keydown('KeyA');
  keydown('ArrowLeft');
  keyup('KeyA');
  assert.equal(input.down('left'), true);
  keyup('ArrowLeft');
  assert.equal(input.down('left'), false);
});

test('a key held through a focus loss comes back with the auto-repeat', () => {
  keydown('KeyW');
  fire('blur', {});
  assert.equal(input.down('up'), false);
  keydown('KeyW', true); // the key is still physically held: only repeats arrive
  assert.equal(input.down('up'), true);
});

test('auto-repeat does not fire extra presses', () => {
  keydown('Space');
  const first = step(() => input.pressed('spin'));
  keydown('Space', true);
  keydown('Space', true);
  const again = step(() => input.pressed('spin'));
  assert.deepEqual([first, again, input.down('spin')], [true, false, true]);
});

test('movement keys, Space and mouse buttons all work at the same time', () => {
  keydown('KeyW');
  keydown('KeyD');
  keydown('Space');
  pointer('pointerdown', 1);
  pointer('pointermove', 3); // right button added while left is held
  step(() => {
    assert.equal(input.axis('up', 'down', 'y'), -1);
    assert.equal(input.axis('left', 'right'), 1);
    assert.equal(input.down('spin'), true);
    assert.equal(input.pointer.down && input.pointer.altDown, true);
  });
  pointer('pointermove', 2); // left released first: only pointermove is sent
  assert.equal(step(() => input.pointer.released), true);
  pointer('pointerup', 0);
  assert.equal(step(() => input.pointer.altReleased), true);
  assert.equal(input.down('up'), true, 'keys are untouched by the mouse');
});

test('a click faster than one update step still counts as a release', () => {
  pointer('pointerdown', 1);
  pointer('pointerup', 0);
  assert.equal(step(() => input.pointer.released), true);
  assert.equal(step(() => input.pointer.released), false, 'consumed once');
});

test('pointercancel drops the hold without firing an attack', () => {
  pointer('pointerdown', 1);
  fire('pointercancel', {});
  assert.equal(step(() => input.pointer.released || input.pointer.down), false);
});

test('syncPointerButtons: presses on UI controls are ignored, releases are not', () => {
  const p = { down: false, pressed: false, released: false, altDown: false, altPressed: false, altReleased: false };
  syncPointerButtons(p, 1, false);
  assert.equal(p.pressed, false);
  syncPointerButtons(p, 1, true);
  syncPointerButtons(p, 0, false);
  assert.deepEqual([p.down, p.released], [false, true]);
});

test('heldCodes lists the raw keys the browser reports', () => {
  keydown('KeyW');
  keydown('Space');
  assert.deepEqual(input.heldCodes().sort(), ['KeyW', 'Space']);
  keyup('Space');
  assert.deepEqual(input.heldCodes(), ['KeyW']);
});

test('Space and Shift both hold the spin; releasing one keeps it while the other is held', () => {
  const spinInput = createInput({ keys: { spin: ['Space', 'ShiftLeft', 'ShiftRight'] }, target: /** @type {any} */ ({}) });
  win.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code: 'ShiftLeft', repeat: false }));
  assert.equal(spinInput.down('spin'), true);
  win.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code: 'Space', repeat: false }));
  win.dispatchEvent(Object.assign(new Event('keyup'), { code: 'ShiftLeft' }));
  assert.equal(spinInput.down('spin'), true);
  win.dispatchEvent(Object.assign(new Event('keyup'), { code: 'Space' }));
  assert.equal(spinInput.down('spin'), false);
});

test('the mouse wheel is summed per step and blocks page scroll', () => {
  const e1 = Object.assign(new Event('wheel', { cancelable: true }), { deltaY: 100 });
  const e2 = Object.assign(new Event('wheel', { cancelable: true }), { deltaY: 40 });
  win.dispatchEvent(e1);
  win.dispatchEvent(e2);
  assert.equal(e1.defaultPrevented, true);
  assert.equal(step(() => input.pointer.wheel), 140);
  assert.equal(step(() => input.pointer.wheel), 0);
});

test('the wheel scrolls a menu that does not fit instead of turning the crab', () => {
  /** @type {any} */ (globalThis).getComputedStyle = (/** @type {any} */ el) => ({ overflowY: el.overflowY });
  /** An element inside a panel. @param {string} overflowY @param {number} scrollHeight */
  const inPanel = (overflowY, scrollHeight) => {
    const panel = Object.assign(new /** @type {any} */ (Element)(), { overflowY, scrollHeight, clientHeight: 400, parentElement: null });
    return Object.assign(new /** @type {any} */ (Element)(), { overflowY: 'visible', scrollHeight: 20, clientHeight: 20, parentElement: panel });
  };
  /** @param {any} target @param {boolean} [ctrlKey] */
  const wheelOver = (target, ctrlKey = false) => {
    const e = Object.assign(new Event('wheel', { cancelable: true }), { deltaY: 100, ctrlKey });
    Object.defineProperty(e, 'target', { value: target });
    win.dispatchEvent(e);
    return { blocked: e.defaultPrevented, wheel: step(() => input.pointer.wheel) };
  };
  assert.deepEqual(wheelOver(inPanel('auto', 900)), { blocked: false, wheel: 0 });
  assert.deepEqual(wheelOver(inPanel('auto', 400)), { blocked: true, wheel: 100 }, 'everything fits: nothing to scroll');
  assert.deepEqual(wheelOver(inPanel('hidden', 900)), { blocked: true, wheel: 100 }, 'clipped, not scrollable');
  assert.equal(wheelOver(inPanel('auto', 900), true).blocked, true, 'Ctrl+wheel never zooms the page');
});
