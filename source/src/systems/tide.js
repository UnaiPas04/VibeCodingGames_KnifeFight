// The tide: how much of the arena is sand over time, a looping curve made with the tide editor
// (npm run tide) and saved in assets/data/tide.json. Pure functions.

import tideData from '../../assets/data/tide.json' with { type: 'json' };
import { ARENA } from '../config.js';
import { clamp } from '../core/math.js';
import { curveAt, normalizeCurve } from '../core/curve.js';

/** @typedef {import('../core/curve.js').Curve} Tide  Values: radius of the island, as a fraction of the arena's. */

/** Check a tide from a file or the editor; throws a clear message if it is not valid. @param {unknown} data @returns {Tide} */
export const normalizeTide = (data) => normalizeCurve(data, ARENA.tide);

/** The tide of every match (checked at load: a broken file fails right away, clearly). */
export const TIDE = normalizeTide(tideData);

/** Radius of the island at a time, as a fraction of the arena's (a bezier may swing past its points: never past the limits). @param {Tide} tide @param {number} time */
export const shoreShare = (tide, time) => clamp(curveAt(tide, time), ARENA.tide.min, ARENA.tide.max);
