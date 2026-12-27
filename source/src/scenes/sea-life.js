// What moves in the sea behind the menus: where everything is at a given time. Pure (no canvas);
// menu-sea.js draws it. Lengths are in units: the window is always MENU_SEA.height units tall and
// `width` units wide (it depends on the window's shape). x is kept as a share of that width, so
// the scene fills any window.

import { MENU_SEA } from '../config.js';
import { hsvToHex } from '../core/color.js';
import { createRng } from '../core/rng.js';

const TURN = Math.PI * 2;

/** @typedef {{x: number, wide: number, lean: number, phase: number, pulse: number}} Ray */
/** @typedef {{x: number, r: number, time: number, phase: number}} Bubble */
/** @typedef {{x: number, tall: number, wide: number, phase: number}} Weed */
/** @typedef {{y: number, time: number, start: number, way: 1 | -1, krill: {x: number, y: number, r: number, phase: number, time: number, nod: number, color: string}[]}} Shoal */
/** @typedef {{weeds: Weed[], phase: number}} Floor */

/** @param {{min: number, max: number}} span @param {number} k */
const within = ({ min, max }, k) => min + (max - min) * k;

/** The share of a loop done, from 0 to 1. @param {number} time @param {number} length @param {number} start Share it begins at. */
const loop = (time, length, start) => (((time / length + start) % 1) + 1) % 1;

/** Everything in the scene, always the same for a seed. @param {number} [seed] */
export function createSeaLife(seed = MENU_SEA.seed) {
  const rng = createRng(seed);
  const spread = (/** @type {number} */ i, /** @type {number} */ n) => (i + rng.next()) / n; // even, but not in line
  const list = (/** @type {number} */ n, /** @type {(i: number) => any} */ make) => Array.from({ length: n }, (_, i) => make(i));
  const { bubbles, floors, rays, shoals } = MENU_SEA;
  return {
    /** @type {Ray[]} */
    rays: list(rays.count, (i) => ({
      x: spread(i, rays.count),
      wide: within(rays.wide, rng.next()),
      lean: within(rays.lean, rng.next()),
      phase: rng.next() * TURN,
      pulse: within(rays.pulse, rng.next())
    })),
    /** @type {Bubble[]} */
    bubbles: list(bubbles.count, (i) => {
      const size = rng.next() ** 2; // most are small
      return { x: spread(i, bubbles.count), r: within(bubbles.r, size), time: bubbles.time.max - (bubbles.time.max - bubbles.time.min) * size, phase: rng.next() };
    }),
    /** @type {Floor[]} Back to front. */
    floors: floors.map((floor) => ({
      phase: rng.next() * TURN,
      weeds: list(floor.weeds, (i) => {
        const x = spread(i, floor.weeds);
        // Taller towards the sides: the panel covers the middle.
        return { x, tall: within(floor.tall, rng.next()) * (0.5 + Math.abs(x - 0.5)), wide: within(floor.wide, rng.next()), phase: rng.next() * TURN };
      })
    })),
    /** @type {Shoal[]} */
    shoals: list(shoals.count, (i) => ({
      y: within(shoals.y, spread(i, shoals.count)),
      time: within(shoals.time, rng.next()),
      start: spread(i, shoals.count),
      way: i % 2 ? -1 : 1,
      krill: list(shoals.krill, () => ({
        x: (rng.next() - 0.5) * shoals.long,
        y: (rng.next() - 0.5) * shoals.tall,
        r: within(shoals.r, rng.next()),
        phase: rng.next() * TURN,
        time: within(shoals.bob.time, rng.next()),
        nod: within(shoals.nod, rng.next()),
        color: hsvToHex({ h: within(shoals.color.h, rng.next()), s: within(shoals.color.s, rng.next()), v: within(shoals.color.v, rng.next()) })
      }))
    }))
  };
}

/** @typedef {ReturnType<typeof createSeaLife>} SeaLife */

/** How bright a ray of light is, from 0 to 1. @param {Ray} ray @param {number} time */
export const rayLight = (ray, time) => 0.5 + 0.5 * Math.sin((time / ray.pulse) * TURN + ray.phase);

/** A bubble goes up from under the window to over it, swaying, again and again. @param {Bubble} b @param {number} time @param {number} width */
export function bubbleAt(b, time, width) {
  const up = loop(time, b.time, b.phase);
  const { sway } = MENU_SEA.bubbles;
  return { x: b.x * width + Math.sin(up * TURN * sway.turns + b.phase * TURN) * sway.by, y: MENU_SEA.height + b.r - up * (MENU_SEA.height + 2 * b.r) };
}

/** Each krill of a shoal: it crosses the window from out of view to out of view, bobbing; `nod` (radians, < 0 nose up) follows it up and down. @param {Shoal} shoal @param {number} time @param {number} width */
export function shoalAt(shoal, time, width) {
  const { bob, long, r } = MENU_SEA.shoals;
  const margin = long / 2 + 2 * r.max;
  const gone = loop(time, shoal.time, shoal.start);
  const x = -margin + (shoal.way > 0 ? gone : 1 - gone) * (width + 2 * margin);
  return shoal.krill.map((k) => {
    const turn = (time / k.time) * TURN + k.phase;
    return { x: x + k.x, y: shoal.y + k.y + Math.sin(turn) * bob.by, r: k.r, nod: Math.cos(turn) * k.nod, color: k.color };
  });
}

/** Height of the sea floor over the window's bottom. @param {number} i Index in MENU_SEA.floors. @param {number} phase @param {number} x In units. */
export function floorHeight(i, phase, x) {
  const { hills, up } = MENU_SEA.floors[i];
  return up + hills * (0.65 * Math.sin(x / 90 + phase) + 0.35 * Math.sin(x / 37 + phase * 2));
}

/**
 * The middle line of a weed, from its root (0, 0) up (y < 0): the current bends the tip the most.
 * @param {Weed} weed @param {number} time @returns {{x: number, y: number}[]}
 */
export function weedLine(weed, time) {
  const { bend, joints, ripple, time: length } = MENU_SEA.sway;
  return Array.from({ length: joints + 1 }, (_, i) => {
    const k = i / joints;
    return { x: Math.sin((time / length) * TURN + weed.phase - k * ripple) * bend * weed.tall * k ** 1.5, y: -weed.tall * k };
  });
}
