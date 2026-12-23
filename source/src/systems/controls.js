// Human controls: turn the input state into an Intent for the player's crab. Pure logic
// (it only reads the input object it is given), so every control rule can be unit tested.

import { CONTROLS } from '../config.js';
import { idleIntent } from '../entities/crab.js';

/**
 * The part of core/input.js the controls read.
 * @typedef {object} ControlInput
 * @property {(negative: string, positive: string, stick?: 'x' | 'y') => number} axis
 * @property {(action: string) => boolean} down
 * @property {{x: number, y: number, down: boolean, released: boolean, altDown: boolean, altReleased: boolean, wheel: number}} pointer
 */

export function createHumanControls() {
  return {
    intent: idleIntent(),
    wheelSpin: 0, // seconds of spin left from the last mouse wheel movement
    wheelDir: 1 // 1 clockwise (wheel down), -1 counterclockwise (wheel up)
  };
}

/** @typedef {ReturnType<typeof createHumanControls>} HumanControls */

/**
 * @param {HumanControls} controls
 * @param {ControlInput} input
 * @param {{x: number, y: number}} crab The player's crab (aim origin).
 * @param {number} dt
 * @returns {import('../entities/crab.js').Intent}
 */
export function readHumanIntent(controls, input, crab, dt) {
  const { intent } = controls;
  const p = input.pointer;
  intent.moveX = input.axis('left', 'right', 'x');
  intent.moveY = input.axis('up', 'down', 'y');
  intent.aim = Math.atan2(p.y - crab.y, p.x - crab.x);
  // Hold a button to aim (preview), release it to attack.
  intent.stab = p.released;
  intent.slash = p.altReleased;
  intent.preview = p.down ? 'stab' : p.altDown ? 'slash' : null;

  // Spin: held with a key, or kept alive by turning the mouse wheel (its direction sets the turn).
  if (p.wheel !== 0) {
    controls.wheelSpin = CONTROLS.wheelSpinHold;
    controls.wheelDir = Math.sign(p.wheel);
  } else {
    controls.wheelSpin = Math.max(0, controls.wheelSpin - dt);
  }
  const keySpin = input.down('spin');
  const wheelSpin = controls.wheelSpin > 0;
  intent.spin = keySpin || wheelSpin;
  intent.spinDir = !keySpin && wheelSpin ? controls.wheelDir : 1;
  return intent;
}
