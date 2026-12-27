// Compact binary messages: numbers go in as few bytes as their use needs. Pure: tested in tests/net.test.js.

/** Positions and distances: 1/32 of a unit, up to +-1023 units. */
const PLACE = 32;
/** Angles: a whole turn in 16 bits. */
const ANGLE = 32768 / Math.PI;

/** @param {number} v @param {number} min @param {number} max */
const whole = (v, min, max) => Math.min(Math.max(Math.round(v), min), max) || 0; // NaN: 0

export function createByteWriter() {
  let view = new DataView(new ArrayBuffer(256));
  let at = 0;
  /** Where the next `size` bytes go (the buffer grows if they do not fit). @param {number} size */
  const next = (size) => {
    if (at + size > view.byteLength) {
      const bigger = new Uint8Array(view.byteLength * 2);
      bigger.set(new Uint8Array(view.buffer));
      view = new DataView(bigger.buffer);
    }
    at += size;
    return at - size;
  };
  const u8 = (/** @type {number} */ v) => view.setUint8(next(1), whole(v, 0, 255));
  const i16 = (/** @type {number} */ v) => view.setInt16(next(2), whole(v, -32768, 32767));
  return {
    u8,
    u16: (/** @type {number} */ v) => view.setUint16(next(2), whole(v, 0, 65535)),
    f32: (/** @type {number} */ v) => view.setFloat32(next(4), v),
    /** A number from 0 to `max`, in one byte. */
    share: (/** @type {number} */ v, /** @type {number} */ max) => u8((v / max) * 255),
    /** A number from -1 to 1, in one byte (-1, 0 and 1 are exact). */
    axis: (/** @type {number} */ v) => u8(whole(v * 127, -127, 127) + 127),
    place: (/** @type {number} */ v) => i16(v * PLACE),
    angle: (/** @type {number} */ v) => i16(whole(Math.atan2(Math.sin(v), Math.cos(v)) * ANGLE, -32768, 32767)),
    /** @returns {Uint8Array} */
    done: () => new Uint8Array(view.buffer.slice(0, at))
  };
}

/** @typedef {ReturnType<typeof createByteWriter>} ByteWriter */

/**
 * Reads what a byte writer wrote, in the same order. Reading past the end throws a RangeError.
 * @param {Uint8Array} bytes
 */
export function createByteReader(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  const next = (/** @type {number} */ size) => (at += size) - size;
  const u8 = () => view.getUint8(next(1));
  const i16 = () => view.getInt16(next(2));
  return {
    u8,
    u16: () => view.getUint16(next(2)),
    f32: () => view.getFloat32(next(4)),
    share: (/** @type {number} */ max) => (u8() / 255) * max,
    axis: () => Math.max(-1, Math.min((u8() - 127) / 127, 1)),
    place: () => i16() / PLACE,
    angle: () => i16() / ANGLE
  };
}

/** @typedef {ReturnType<typeof createByteReader>} ByteReader */

/** @param {Uint8Array | null} a @param {Uint8Array | null} b */
export const sameBytes = (a, b) => a === b || (!!a && !!b && a.length === b.length && a.every((v, i) => v === b[i]));
