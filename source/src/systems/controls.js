// Human controls: turn the input state into an Intent for the player's crab. Pure logic
// (it only reads the input object it is given), so every control rule can be unit tested.

import { CONTROLS } from '../config.js';
import { idleIntent } from '../entities/crab.js';

/**
 * The part of core/input.js the controls read.
 * @typedef {object} ControlInput
 * @property {(negative: string, positive: string, stick?: 'x' | 'y') => number} axis
 * @property {(action: string) => boolean} down
 * @property {(action: string) => boolean} pressed Only in the step it goes down.
 * @property {{x: number, y: number, down: boolean, pressed?: boolean, released: boolean, altDown: boolean, altReleased: boolean, wheel: number}} pointer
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
 * @param {{x: number, y: number}} crab Where the player's crab is seen, in the pointer's coordinates (aim origin).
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

  intent.emote = input.pressed('emote');

  // Spin: only the mouse wheel, kept alive while it turns (its direction sets the turn). No key:
  // keyboards drop Space or Shift together with the movement keys (ghosting).
  if (p.wheel !== 0) {
    controls.wheelSpin = CONTROLS.wheelSpinHold;
    controls.wheelDir = Math.sign(p.wheel);
  } else {
    controls.wheelSpin = Math.max(0, controls.wheelSpin - dt);
  }
  intent.spin = controls.wheelSpin > 0;
  intent.spinDir = controls.wheelDir;
  return intent;
}

/**
 * The input of a Phase B trial: the pointer, its click this step and the movement keys.
 * @param {ControlInput} input
 * @param {number} dt
 * @returns {import('./trial.js').TrialInput}
 */
export function readTrialInput(input, dt) {
  const p = input.pointer;
  return { x: p.x, y: p.y, pressed: p.pressed === true, moveX: input.axis('left', 'right', 'x'), moveY: input.axis('up', 'down', 'y'), dt };
}
