// A guest's combat intent as a binary message (5 bytes: buttons, move x, move y, aim).
// Pure: tested in tests/net.test.js.

import { createByteReader, createByteWriter } from './bytes.js';

const SPIN = 1;
const COUNTERCLOCKWISE = 2;
const STAB = 4;
const SLASH = 8;
const AIM_STAB = 16; // stab button held
const AIM_SLASH = 32; // slash button held
const EMOTE = 64;
const LENGTH = 5;

/** @param {import('../entities/crab.js').Intent} intent */
export function encodeInput(intent) {
  const out = createByteWriter();
  out.u8((intent.spin ? SPIN : 0) | (intent.spinDir < 0 ? COUNTERCLOCKWISE : 0) | (intent.stab ? STAB : 0) | (intent.slash ? SLASH : 0) | (intent.preview === 'stab' ? AIM_STAB : 0) | (intent.preview === 'slash' ? AIM_SLASH : 0) | (intent.emote ? EMOTE : 0));
  out.axis(intent.moveX);
  out.axis(intent.moveY);
  out.angle(intent.aim);
  return out.done();
}

/**
 * Host: take a guest's intent message (never trust guests: one of another size is ignored, and
 * every value that fits in the right size is a valid one).
 * @param {Uint8Array} bytes
 * @param {import('../entities/crab.js').Intent} into
 */
export function readGuestIntent(bytes, into) {
  if (bytes.length !== LENGTH) return into;
  const input = createByteReader(bytes);
  const buttons = input.u8();
  into.moveX = input.axis();
  into.moveY = input.axis();
  into.aim = input.angle();
  into.spin = (buttons & SPIN) !== 0;
  into.spinDir = buttons & COUNTERCLOCKWISE ? -1 : 1;
  into.preview = buttons & AIM_STAB ? 'stab' : buttons & AIM_SLASH ? 'slash' : null; // the host times the aiming (charge) from it
  // Attacks and emotes are latched until the host's next step uses them.
  into.stab = into.stab || (buttons & STAB) !== 0;
  into.slash = into.slash || (buttons & SLASH) !== 0;
  into.emote = into.emote || (buttons & EMOTE) !== 0;
  return into;
}
