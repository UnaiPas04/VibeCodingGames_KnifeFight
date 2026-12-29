// The pieces of the trials' scenery (scenery.js), in flat colors with a dark outline like the crabs: jellyfish,
// the clam with a krill inside, weeds, what the stream carries and the tray. Sand and water: scenes/island-art.js.

import { SCENERY, TRIALS } from '../../config.js';
import { mixHex } from '../../core/color.js';
import { driftAt, streamAt } from '../../systems/trials/current.js';
import { drawKrillArt } from '../prop-art.js';
import { TAU, box, disc, line, radial, scatter, snapOpen, still } from './shapes.js';

/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {'idle' | 'wait' | 'go' | 'early' | 'caught'} ReflexPhase */

const C = SCENERY.colors;
const { current: CUR, reflex: REFLEX, simon: SIMON } = TRIALS;

/** Behind the krill row: its room around the krill, and its thin edge. */
const TRAY = { edge: 1.5, h: 12.5, w: 13 };

/** Dark water with a thin golden edge, apart from the krill. @param {Ctx} ctx @param {number} x @param {number} y Its middle. @param {number} width Of the row. */
export function tray(ctx, x, y, width) {
  const r = { x: x - width / 2 - TRAY.w, y: y - TRAY.h, w: width + TRAY.w * 2, h: TRAY.h * 2 };
  box(ctx, r, TRAY.h);
  ctx.fillStyle = mixHex(C.waterDeep, C.deep, 0.4);
  ctx.fill();
  line(ctx, C.gold, TRAY.edge);
}

/** Three blades of weed from a root. @param {Ctx} ctx @param {number} x @param {number} y @param {number} tall @param {number} bend Sideways, at the tips. @param {string} [color] */
function tuft(ctx, x, y, tall, bend, color = C.kelp) {
  ctx.lineCap = 'round';
  for (const pass of [mixHex(color, C.deep, 0.55), color]) {
    for (const [k, lean] of [[0.72, -5], [1, 0], [0.6, 6]]) {
      ctx.beginPath();
      ctx.moveTo(x + lean * 0.4, y);
      ctx.quadraticCurveTo(x + lean, y - tall * k * 0.5, x + lean + bend * k, y - tall * k);
      line(ctx, pass, pass === color ? 3.6 : 5.6);
    }
  }
  ctx.lineCap = 'butt';
}

/** Weeds beside the water to cross, bent by the stream at their height. @param {Ctx} ctx @param {number} t @param {[side: -1 | 1, at: number, tall?: number][]} places Side, height (-0.5 top, 0.5 bottom) and length of each. @param {number} [out] How far from the water. */
export function streamWeeds(ctx, t, places, out = 11) {
  const { h, w, x, y } = CUR.strip;
  for (const [side, at, tall = 30] of places) tuft(ctx, x + side * (w / 2 + out), y + at * h + tall / 2, tall, (streamAt(y + at * h, t) / CUR.stream) * 15);
}

/** What floats in the stream: fixed places, the stream carries them. */
const FOAM = (() => {
  /** @type {{x: number, y: number, size: number}[]} */
  const list = [];
  scatter(31, 30, (rng, i) => list.push({ x: rng.range(-0.5, 0.5) * CUR.strip.w, y: ((Math.floor(i / 3) + rng.range(0.25, 0.75)) / 10 - 0.5) * CUR.strip.h, size: rng.range(0.8, 1.25) }));
  return list;
})();

/**
 * The foam the stream carries over the water to cross, in lines that ripple: longer and brighter the
 * more it pushes.
 * @param {Ctx} ctx @param {number} t @param {string} color
 */
export function streamFoam(ctx, t, color) {
  const { h, w, x, y } = CUR.strip;
  ctx.save();
  box(ctx, { x: x - w / 2, y: y - h / 2, w, h }, 8);
  ctx.clip();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const f of FOAM) {
    const fy = y + f.y;
    const push = streamAt(fy, t) / CUR.stream;
    const fx = x + f.x + driftAt(fy, t);
    const long = push * 31 * f.size;
    ctx.globalAlpha = 0.3 + 0.6 * Math.abs(push);
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) ctx.lineTo(fx + (i / 8 - 0.5) * long, fy + 1.9 * Math.sin(i * 1.5 + f.x + t * 5) * Math.abs(push));
    line(ctx, color, 2);
  }
  ctx.restore();
}

/**
 * The hop of a jellyfish that just lit up: how high it is and its shape, wide as it pushes and
 * lands, tall as it goes up.
 * @param {number} since Seconds since it lit up.
 * @returns {{lift: number, wide: number, tall: number}}
 */
export function hopAt(since) {
  const { height, squash, time } = SIMON.hop;
  const k = since / time;
  if (!(k >= 0 && k < 1)) return { lift: 0, wide: 1, tall: 1 };
  const stretch = squash * Math.sin(k * TAU) * (1 - k * 0.4);
  return { lift: height * Math.sin(k * Math.PI), wide: 1 - stretch, tall: 1 + stretch };
}

/**
 * A jellyfish of the simon trial: it glows and hops when it lights up; its tentacles always wave. 
 * @param {Ctx} ctx @param {number} i Which one: 0 up, then clockwise. @param {number} x @param {number} y Its middle.
 * @param {boolean} lit @param {number} since Seconds since it last lit up. @param {number} t Trial seconds.
 */
export function jellyfish(ctx, i, x, y, lit, since, t) {
  const color = SIMON.colors[i];
  const { lift, tall, wide } = hopAt(since);
  const top = -8 + Math.sin(t * 2 + i * 1.6) * 1.2;
  const dull = (/** @type {number} */ k) => mixHex(color, C.deep, k);
  ctx.save();
  ctx.translate(x, y - lift);
  ctx.scale(wide, tall);
  ctx.lineCap = 'round';
  for (let k = -2; k <= 2; k++) {
    ctx.beginPath();
    ctx.moveTo(k * 7.5, top + 9);
    // They trail behind the hop, longer on the way up.
    for (let j = 1; j <= 5; j++) ctx.lineTo(k * 7.5 * (1 - lift * 0.012 * j) + Math.sin(t * 3 + i + k + j * 1.1) * j * 0.8, top + 9 + j * ((k % 2 ? 3.8 : 4.8) + lift * 0.09));
    line(ctx, lit ? mixHex(color, '#ffffff', 0.35) : dull(0.45), k % 2 ? 1.8 : 2.8);
  }
  ctx.lineCap = 'butt';
  still(ctx, `jellyfish ${i} ${lit}`, 0, top, 62, (c) => {
    if (lit) disc(c, 0, 0, 58, radial(c, 0, 0, 58, [`${color}bb`, `${color}44`, `${color}00`]));
    c.beginPath();
    c.moveTo(-24, 9);
    c.bezierCurveTo(-27, -28, 27, -28, 24, 9);
    for (let k = 0; k < 4; k++) c.quadraticCurveTo(18 - k * 12, 15, 12 - k * 12, 9);
    c.closePath();
    c.fillStyle = lit ? mixHex(color, '#ffffff', 0.4) : dull(0.5);
    c.fill();
    line(c, lit ? '#ffffff' : dull(0.12), 2);
    for (const k of [-1, 1]) {
      c.beginPath();
      c.ellipse(k * 7, -4, 4.5, 6, k * 0.3, 0, TAU);
      line(c, lit ? '#ffffff' : dull(0.2), 1.6);
    }
  });
  ctx.restore();
}

/** Seconds the clam takes to open. */
const OPENING = 0.26;

/** How open a shell is (0 to 1) and how much it shakes, shut: now and then while you wait, hard when you were too early. @param {ReflexPhase} phase @param {number} since @param {number} t */
function shellMotion(phase, since, t) {
  const open = phase === 'go' ? snapOpen(since / OPENING) : phase === 'caught' ? 1 - snapOpen((since - 0.1) / 0.2) : 0;
  const shake = phase === 'early' ? Math.sin(since * 60) * 3 * Math.max(0, 1 - since * 2.5) : phase === 'wait' ? Math.sin(t * 34) * 0.9 * Math.max(0, Math.sin(t * 3.1)) ** 8 : 0;
  return { open, shake };
}

/** The light of the krill inside a shell, and the krill until it is caught. @param {Ctx} ctx @param {ReflexPhase} phase @param {number} open */
function krillInside(ctx, phase, open) {
  disc(ctx, 0, 0, 42 * open, radial(ctx, 0, 0, 42, ['rgba(255,209,102,0.7)', 'rgba(255,209,102,0)']));
  if (phase === 'go') drawKrillArt(ctx, 0, 0, 20 * open, true);
}

/** The giant clam: half its width, height of its lips' waves and of each half, how far they open (up, down). */
const CLAM = { down: 20, lip: 9, tall: 56, up: 32, w: 84 };
/** The dark inside it. */
const CLAM_INSIDE = '#05202b';

/** Path of one half of the clam, closed at y = 0. @param {Ctx} ctx @param {1 | -1} side -1: the top one. @param {boolean} [lips] Only its wavy lips. */
function clamPath(ctx, side, lips = false) {
  const { lip, tall, w } = CLAM;
  ctx.beginPath();
  for (let i = 0; i <= 48; i++) {
    const k = i / 24 - 1;
    ctx.lineTo(k * w, Math.cos(k * Math.PI * 4) * lip * (1 - k ** 4));
  }
  if (lips) return;
  ctx.bezierCurveTo(w * 1.02, side * tall * 0.75, w * 0.5, side * tall * 1.12, 0, side * tall * 1.12);
  ctx.bezierCurveTo(-w * 0.5, side * tall * 1.12, -w * 1.02, side * tall * 0.75, -w, 0);
  ctx.closePath();
}

/** A giant clam that opens around the krill; its inside grows as the halves part. @param {Ctx} ctx @param {ReflexPhase} phase @param {number} since Seconds in this phase. @param {number} t Trial seconds. */
export function clam(ctx, phase, since, t) {
  const { tall, w } = CLAM;
  const { open, shake } = shellMotion(phase, since, t);
  ctx.save();
  ctx.translate(REFLEX.spot.x + shake, REFLEX.spot.y);
  if (open > 0) {
    ctx.beginPath();
    ctx.ellipse(0, (CLAM.down - CLAM.up) * 0.3 * open, w * (0.4 + 0.53 * open), 46 * open, 0, 0, TAU);
    ctx.fillStyle = CLAM_INSIDE;
    ctx.fill();
    line(ctx, mixHex(CLAM_INSIDE, C.ink, 0.6), 2.5);
    krillInside(ctx, phase, open);
  }
  for (const side of /** @type {const} */ ([1, -1])) {
    still(ctx, `clam ${side}`, 0, side < 0 ? -CLAM.up * open : CLAM.down * open, 88, (c) => {
      const shell = side < 0 ? '#f3b99a' : '#d98f74';
      c.lineJoin = 'round';
      clamPath(c, side);
      c.fillStyle = shell;
      c.fill();
      c.save();
      c.clip();
      for (let i = -3; i <= 3; i++) {
        c.beginPath(); // folds from the lips to the hinge
        c.moveTo((i / 4) * w, side < 0 ? 6 : -6);
        c.quadraticCurveTo((i / 4) * w * 0.86, side * tall * 0.65, (i / 4) * w * 0.3, side * tall * 1.15);
        line(c, mixHex(shell, C.ink, 0.28), 3);
      }
      c.restore();
      clamPath(c, side, true);
      line(c, C.cream, 7);
      clamPath(c, side);
      line(c, C.ink, 2.5);
    });
  }
  ctx.restore();
}
