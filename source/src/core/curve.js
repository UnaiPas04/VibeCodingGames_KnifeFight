// A looping curve through points on a timeline, each stretch between two points straight or bezier.
// Pure data and math: a curve is a plain object that a tool can save as JSON.

import { clamp } from './math.js';

/** How the curve goes from a point to the next one. @typedef {'linear' | 'bezier'} Ease */
/** @typedef {{t: number, value: number}} Handle  Offset from its point: seconds and value. */
/**
 * @typedef {object} CurvePoint
 * @property {number} t Seconds from the start of the loop.
 * @property {number} value
 * @property {Ease} ease Of the stretch that starts here.
 * @property {Handle} in Bezier handle towards the point before (t is 0 or less).
 * @property {Handle} out Bezier handle towards the next point (t is 0 or more).
 */
/** @typedef {{length: number, points: CurvePoint[]}} Curve  The first point is at 0; the last stretch goes back to it. */

export const EASES = /** @type {Ease[]} */ (['linear', 'bezier']);

/** Steps to find the bezier's position at a time: the error is far below a thousandth. */
const SOLVE_STEPS = 24;
/** Decimals kept in saved curves. */
const DECIMALS = 3;

/** @param {number} n */
const round = (n) => Number(n.toFixed(DECIMALS)) + 0; // + 0: no "-0"

/**
 * Check a curve from a file or a tool, and round its numbers.
 * @param {any} data
 * @param {{min: number, max: number, maxLength: number}} limits Of the point values, and of the loop (seconds).
 * @returns {Curve}
 */
export function normalizeCurve(data, { min, max, maxLength }) {
  const number = (/** @type {unknown} */ n, /** @type {string} */ what) => {
    if (typeof n !== 'number' || !Number.isFinite(n)) throw new Error(`${what}: expected a number`);
    return round(n);
  };
  const length = number(data?.length, 'length');
  if (length <= 0 || length > maxLength) throw new Error(`length: expected more than 0 and up to ${maxLength} seconds`);
  if (!Array.isArray(data.points) || !data.points.length) throw new Error('points: expected at least one');
  let last = -Infinity;
  const points = data.points.map((/** @type {any} */ p, /** @type {number} */ i) => {
    const at = `points[${i}]`;
    const t = number(p?.t, `${at}.t`);
    const value = number(p.value, `${at}.value`);
    if (i === 0 && t !== 0) throw new Error(`${at}.t: the first point must be at 0`);
    if (t <= last || t >= length) throw new Error(`${at}.t: expected points in order, before the end of the loop`);
    if (value < min || value > max) throw new Error(`${at}.value: expected ${min} to ${max}`);
    if (!EASES.includes(p.ease)) throw new Error(`${at}.ease: expected ${EASES.join(' or ')}`);
    last = t;
    const handle = (/** @type {'in' | 'out'} */ side) => ({ t: number(p[side]?.t ?? 0, `${at}.${side}.t`), value: number(p[side]?.value ?? 0, `${at}.${side}.value`) });
    const point = { t, value, ease: /** @type {Ease} */ (p.ease), in: handle('in'), out: handle('out') };
    if (point.in.t > 0 || point.out.t < 0) throw new Error(`${at}: a handle points the wrong way`);
    return point;
  });
  return { length, points };
}

/** A curve that never changes. @param {number} value @returns {Curve} */
export const constantCurve = (value) => ({ length: 1, points: [{ t: 0, value, ease: 'linear', in: { t: 0, value: 0 }, out: { t: 0, value: 0 } }] });

/** A handle shortened, if needed, to end inside its stretch: time never goes back along the curve. @param {Handle} h @param {number} span */
function fit(h, span) {
  const k = Math.abs(h.t) > span ? span / Math.abs(h.t) : 1;
  return { t: h.t * k, value: h.value * k };
}

/** @param {number} a @param {number} b @param {number} c @param {number} d @param {number} u */
const cubic = (a, b, c, d, u) => a * (1 - u) ** 3 + 3 * b * u * (1 - u) ** 2 + 3 * c * u * u * (1 - u) + d * u ** 3;

/**
 * Value of the curve at a time (it loops).
 * @param {Curve} curve
 * @param {number} time
 */
export function curveAt({ length, points }, time) {
  const t = ((time % length) + length) % length;
  let i = points.length - 1;
  while (i > 0 && points[i].t > t) i--;
  const a = points[i];
  const b = points[(i + 1) % points.length];
  const span = (i + 1 < points.length ? b.t : length) - a.t;
  const x = t - a.t;
  if (a.ease === 'linear') return a.value + (b.value - a.value) * (x / span);
  const out = fit(a.out, span);
  const into = fit(b.in, span);
  // Which point of the bezier is at time x: time only grows along it, so halving finds it.
  let lo = 0;
  let hi = 1;
  for (let n = 0; n < SOLVE_STEPS; n++) {
    const mid = (lo + hi) / 2;
    if (cubic(0, out.t, span + into.t, span, mid) < x) lo = mid;
    else hi = mid;
  }
  return cubic(a.value, a.value + out.value, b.value + into.value, b.value, clamp((lo + hi) / 2, 0, 1));
}

/** The highest value of a curve (looked up at even times and at its points). @param {Curve} curve */
export function curveMax(curve) {
  const samples = 400;
  const even = Array.from({ length: samples }, (_, i) => curveAt(curve, (i / samples) * curve.length));
  return Math.max(...even, ...curve.points.map((p) => p.value));
}

/** The curve as JSON text, one point per line, so diffs and hand edits stay readable. @param {Curve} curve */
export const formatCurve = ({ length, points }) => `{\n  "length": ${length},\n  "points": [\n${points.map((p) => `    ${JSON.stringify(p)}`).join(',\n')}\n  ]\n}\n`;
