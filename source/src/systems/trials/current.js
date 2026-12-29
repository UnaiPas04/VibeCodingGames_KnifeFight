// Current trial (Phase B): cross a strip of sea floor with the movement keys and touch the golden
// krill on the other side, while a stream pushes you sideways; touching a sea urchin sends you back to
// the start of that crossing. Each crossing goes the other way. Pure logic.
// Each player moves their own crab on their own machine and reports the crossings; the host
// checks that a crossing did not come impossibly fast. Urchins come from the trial seed: one
// field for the whole trial, the same for everyone and every crossing. Everyone sees the other
// crabs (the trial's cursors: each crab's position); bots move their crab with the same rules.

import { TRIALS } from '../../config.js';
import { clamp } from '../../core/math.js';
import { createRng, mixSeed } from '../../core/rng.js';

const CUR = TRIALS.current;
const STRIP = CUR.strip;
const TOP = STRIP.y - STRIP.h / 2;
const BOTTOM = STRIP.y + STRIP.h / 2;
const LEFT = STRIP.x - STRIP.w / 2;
const RIGHT = STRIP.x + STRIP.w / 2;
/** Urchins stay away from both ends of the strip (the start and the krill). */
const URCHIN_MARGIN = 40;
/** The krill sits this far inside the far edge (all of it on the strip). */
const KRILL_INSET = CUR.krillRadius + 2;
/** Crab and krill touch when their centers are this close. */
const GRAB = CUR.crabRadius + CUR.krillRadius;
/** Fastest possible crossing, with some room: a reported crossing sooner than this is ignored. */
const MIN_CROSS = ((STRIP.h - CUR.crabRadius - KRILL_INSET - GRAB) / CUR.speed) * 0.8;

/**
 * @typedef {object} CurrentPlayer
 * @property {number} x
 * @property {number} y
 * @property {number} crossings
 * @property {number} lastCross Time of the last crossing.
 * @property {number | null} urchinAt Time of the last urchin touch (drawn).
 * @property {number | null} botNext Bots: when their current attempt is planned to end (null: none yet).
 * @property {number} botWay Bots: the distance they have walked along their route.
 * @property {number} botPauseEnd Bots: they press nothing (and drift) until this time.
 * @property {number} botStartX Bots: where on the start line their current attempt began.
 * @property {number | null} botT Bots: the time of their last step (null: none yet).
 * @property {boolean} botFails Bots: the current attempt ends on an urchin.
 */

/** A failing bot attempt runs into an urchin next to its path, picked within this part of the crossing. */
const BOT_FAIL_FROM = 0.25;
const BOT_FAIL_TO = 0.85;

/** The krill is at the top on even crossings, at the bottom on odd ones. @param {number} crossings */
export const goalAtTop = (crossings) => crossings % 2 === 0;

/** Where each crossing starts (the side away from the krill). @param {number} crossings */
export const startY = (crossings) => (goalAtTop(crossings) ? BOTTOM - CUR.crabRadius : TOP + CUR.crabRadius);

/** Height of the krill of this crossing. @param {number} crossings */
export const krillY = (crossings) => (goalAtTop(crossings) ? TOP + KRILL_INSET : BOTTOM - KRILL_INSET);

/** Where the krill of this crossing is: the middle of the far side. @param {number} crossings */
export const krillSpot = (crossings) => ({ x: STRIP.x, y: krillY(crossings) });

/**
 * Sideways push of the stream at height y and time t (units per second).
 * @param {number} y
 * @param {number} t
 */
export const streamAt = (y, t) => CUR.stream * Math.sin(Math.PI * 2 * CUR.streamHz * Math.max(0, t) - ((y - TOP) / STRIP.h) * Math.PI);

/**
 * How far the stream has carried something loose at height y by time t, to one side or the other
 * (units; its speed is streamAt): what floats in the drawing moves just like the stream pushes.
 * @param {number} y
 * @param {number} t
 */
export function driftAt(y, t) {
  const turn = Math.PI * 2 * CUR.streamHz;
  return (-CUR.stream / turn) * Math.cos(turn * Math.max(0, t) - ((y - TOP) / STRIP.h) * Math.PI);
}

/**
 * The sea urchins of the trial: one field for every crossing and every player, so the race is
 * fair and the other crabs dodge the same urchins you see. They stay still, each looking its own
 * way (facing, in radians).
 * @param {number} seed
 */
export function urchins(seed) {
  const rng = createRng(mixSeed(seed, 0));
  /** @type {{x: number, y: number}[]} */
  const list = [];
  for (let tries = 0; list.length < CUR.urchins && tries < 200; tries++) {
    const u = { x: rng.range(LEFT + CUR.urchinRadius, RIGHT - CUR.urchinRadius), y: rng.range(TOP + URCHIN_MARGIN, BOTTOM - URCHIN_MARGIN) };
    if (list.every((o) => Math.hypot(o.x - u.x, o.y - u.y) > CUR.urchinRadius * 2 + CUR.crabRadius * 2.5)) list.push(u);
  }
  return list.map((u) => ({ ...u, facing: rng.range(0, Math.PI * 2) }));
}

/**
 * Move the local player's crab one step and report what happened.
 * @param {import('../trial.js').Trial} trial
 * @param {CurrentPlayer} s
 * @param {number} moveX
 * @param {number} moveY
 * @param {number} dt
 * @returns {'cross' | 'urchin' | null}
 */
export function moveCrab(trial, s, moveX, moveY, dt) {
  if (trial.time < 0) return null;
  const len = Math.hypot(moveX, moveY);
  const k = len > 1 ? 1 / len : 1;
  s.x = clamp(s.x + (moveX * k * CUR.speed + streamAt(s.y, trial.time)) * dt, LEFT + CUR.crabRadius, RIGHT - CUR.crabRadius);
  s.y = clamp(s.y + moveY * k * CUR.speed * dt, TOP + CUR.crabRadius, BOTTOM - CUR.crabRadius);
  if (urchins(trial.seed).some((u) => Math.hypot(u.x - s.x, u.y - s.y) < CUR.urchinRadius + CUR.crabRadius)) {
    s.x = STRIP.x;
    s.y = startY(s.crossings);
    return 'urchin';
  }
  const krill = krillSpot(s.crossings);
  return Math.hypot(krill.x - s.x, krill.y - s.y) < GRAB ? 'cross' : null;
}

// ---- Bot paths ----
// Bots move like players: the same speed, stream and urchins (moveCrab), following a path that
// weaves between the urchins (a failing attempt runs into one) while the stream drags them off it,
// pausing now and then when they are ahead of their planned time.

/** @typedef {{x: number, y: number}} Point */

/** Closest a bot's path gets to an urchin's center. */
const BOT_GAP = CUR.urchinRadius + CUR.crabRadius + CUR.botClearance;

/** @param {Point} p @param {readonly Point[]} field */
const clearOf = (p, field) => field.every((u) => Math.hypot(u.x - p.x, u.y - p.y) >= BOT_GAP);

/** @param {Point} a @param {Point} b @param {readonly Point[]} field Whether the straight walk from a to b stays clear. */
function clearLine(a, b, field) {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2);
  for (let i = 0; i <= steps; i++) {
    const k = steps ? i / steps : 0;
    if (!clearOf({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }, field)) return false;
  }
  return true;
}

/**
 * The shortest path on a grid from the start of a crossing to the krill, around the urchins (A*), then straightened: each point links to the farthest later one in clear view.
 * @param {readonly Point[]} field
 * @param {boolean} top The krill is at the top.
 * @param {number} fromX Where on the start line the crab is.
 * @returns {Point[]}
 */
function findPath(field, top, fromX) {
  const step = CUR.botPathStep;
  const x0 = LEFT + CUR.crabRadius;
  const y0 = TOP + CUR.crabRadius;
  const cols = Math.floor((RIGHT - CUR.crabRadius - x0) / step) + 1;
  const rows = Math.floor((BOTTOM - CUR.crabRadius - y0) / step) + 1;
  const at = (/** @type {number} */ i) => ({ x: x0 + (i % cols) * step, y: y0 + Math.floor(i / cols) * step });
  const startRow = top ? rows - 1 : 0;
  const krill = krillSpot(top ? 0 : 1);
  const goal = clamp(Math.round((krill.y - y0) / step), 0, rows - 1) * cols + clamp(Math.round((krill.x - x0) / step), 0, cols - 1);
  const start = startRow * cols + clamp(Math.round((fromX - x0) / step), 0, cols - 1);
  const straight = [{ x: fromX, y: startY(top ? 0 : 1) }, krill];
  const cost = new Float64Array(cols * rows).fill(Infinity);
  const from = new Int32Array(cols * rows).fill(-1);
  const open = [start];
  cost[start] = 0;
  const target = at(goal);
  const guess = (/** @type {number} */ i) => cost[i] + Math.hypot(at(i).x - target.x, at(i).y - target.y);
  while (open.length) {
    let best = 0;
    for (let j = 1; j < open.length; j++) if (guess(open[j]) < guess(open[best])) best = j;
    const i = open.splice(best, 1)[0];
    if (i === goal) {
      /** @type {Point[]} */
      const cells = [];
      for (let c = i; c >= 0; c = from[c]) cells.unshift(at(c));
      cells[0] = straight[0];
      cells[cells.length - 1] = krill; // exactly on the krill
      // Straighten: keep only the turns needed to stay clear.
      const path = [cells[0]];
      for (let a = 0; a < cells.length - 1; ) {
        let b = cells.length - 1;
        while (b > a + 1 && !clearLine(cells[a], cells[b], field)) b--;
        path.push(cells[b]);
        a = b;
      }
      return path;
    }
    const col = i % cols;
    const row = Math.floor(i / cols);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const c = col + dx;
        const r = row + dy;
        if ((!dx && !dy) || c < 0 || c >= cols || r < 0 || r >= rows) continue;
        const n = r * cols + c;
        const next = cost[i] + Math.hypot(dx, dy) * step;
        if (next >= cost[n] || !clearOf(at(n), field)) continue;
        if (cost[n] === Infinity) open.push(n);
        cost[n] = next;
        from[n] = i;
      }
    }
  }
  return straight; // no way through (never with the usual spacing): walk straight
}

/** @param {Point[]} path @returns {number[]} Distance walked at each point. */
function walked(path) {
  const d = [0];
  for (let i = 1; i < path.length; i++) d.push(d[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
  return d;
}

/** The point k (0 to 1) of the way along a path. @param {Point[]} path @param {number} k */
function along(path, k) {
  const d = walked(path);
  const goal = clamp(k, 0, 1) * d[d.length - 1];
  for (let i = 1; i < path.length; i++) {
    if (d[i] >= goal) {
      const f = d[i] > d[i - 1] ? (goal - d[i - 1]) / (d[i] - d[i - 1]) : 0;
      return { x: path[i - 1].x + (path[i].x - path[i - 1].x) * f, y: path[i - 1].y + (path[i].y - path[i - 1].y) * f };
    }
  }
  return path[path.length - 1];
}

/**
 * A failing attempt: along the path to the spot next to an urchin (the closest one to the path
 * in the middle part of the crossing), then into it.
 * @param {Point[]} path
 * @param {readonly Point[]} field
 * @returns {Point[]}
 */
function failingPath(path, field) {
  let best = { k: BOT_FAIL_FROM, d: Infinity, u: /** @type {Point | null} */ (null) };
  for (const u of field) {
    for (let k = BOT_FAIL_FROM; k <= BOT_FAIL_TO; k += 0.02) {
      const p = along(path, k);
      const d = Math.hypot(p.x - u.x, p.y - u.y);
      if (d < best.d) best = { k, d, u };
    }
  }
  const stop = along(path, best.k);
  if (!best.u) return [path[0], stop];
  const d = walked(path);
  const before = path.filter((_, i) => d[i] < best.k * d[d.length - 1]);
  // Touch the urchin: just inside the distance that counts as a hit.
  const reach = CUR.urchinRadius + CUR.crabRadius - 0.5;
  const away = Math.hypot(stop.x - best.u.x, stop.y - best.u.y) || 1;
  const touch = { x: best.u.x + ((stop.x - best.u.x) / away) * reach, y: best.u.y + ((stop.y - best.u.y) / away) * reach };
  return [...before, stop, touch];
}

/** @type {Map<string, {path: Point[], fail: Point[]}>} Routes per trial seed, direction and start. */
const routes = new Map();
const MAX_ROUTES = 64;

/**
 * The two routes a bot can be drawn along in a crossing (cached: the field never changes in a
 * trial): the clear path to the krill, and the failing one that ends on an urchin.
 * @param {number} seed
 * @param {number} crossings
 * @param {number} [fromX] Where on the start line the crab is (rounded to the path grid).
 */
export function botRoute(seed, crossings, fromX = STRIP.x) {
  const top = goalAtTop(crossings);
  const x = clamp(Math.round(fromX / CUR.botPathStep) * CUR.botPathStep, LEFT + CUR.crabRadius, RIGHT - CUR.crabRadius);
  const key = `${seed}:${top}:${x}`;
  let route = routes.get(key);
  if (!route) {
    const field = urchins(seed);
    const path = findPath(field, top, x);
    route = { path, fail: failingPath(path, field) };
    if (routes.size >= MAX_ROUTES) routes.clear();
    routes.set(key, route);
  }
  return route;
}

/** A bot still on its way this long after its planned time gives up the attempt (a safety net). */
const BOT_GIVE_UP = 3;
/**
 * How far along a path the closest point to p is, looking only a bit back and ahead of `from` (so
 * a path that comes back near itself is not cut short).
 * @param {Point[]} path
 * @param {Point} p
 * @param {number} from Distance walked so far.
 */
function progressOn(path, p, from) {
  const d = walked(path);
  const total = d[d.length - 1];
  let best = { at: from, d: Infinity };
  for (let at = Math.max(0, from - CUR.botLook); at <= Math.min(total, from + CUR.botLook); at += 1) {
    const q = along(path, total ? at / total : 1);
    const off = Math.hypot(q.x - p.x, q.y - p.y);
    if (off < best.d) best = { at, d: off };
  }
  return best.at;
}

/**
 * A bot's input this step, like a player's keys. The stream drags it off its route, sideways, and
 * it walks back towards the route a bit ahead; during a pause it presses nothing and drifts. Only
 * when the drift would take it into an urchin it leans fully into the stream.
 * Updates s.botWay, the distance walked along the route.
 * @param {CurrentPlayer} s
 * @param {Point[]} route
 * @param {number} t
 * @param {readonly Point[]} field The urchins to avoid.
 * @returns {{moveX: number, moveY: number}}
 */
export function botSteer(s, route, t, field) {
  const stream = streamAt(s.y, t);
  const d = walked(route);
  const total = d[d.length - 1];
  s.botWay = progressOn(route, s, s.botWay);
  const safe = (/** @type {number} */ vx, /** @type {number} */ vy) => {
    const next = { x: s.x + vx * CUR.botAhead, y: s.y + vy * CUR.botAhead };
    return field.every((u) => {
      const after = Math.hypot(u.x - next.x, u.y - next.y);
      return after >= BOT_GAP || after >= Math.hypot(u.x - s.x, u.y - s.y); // far enough, or going away
    });
  };
  if (t < s.botPauseEnd && safe(stream, 0)) return { moveX: 0, moveY: 0 };

  const towards = (/** @type {number} */ look) => {
    const goal = along(route, total ? (s.botWay + look) / total : 1);
    const dist = Math.hypot(goal.x - s.x, goal.y - s.y) || 1;
    return { x: (goal.x - s.x) / dist, y: (goal.y - s.y) / dist };
  };
  const free = towards(CUR.botLook);
  if (safe(free.x * CUR.speed + stream, free.y * CUR.speed)) return { moveX: free.x, moveY: free.y };
  // Danger: back to the route, with the stream fully countered: |v*dir - stream| = speed.
  const dir = towards(CUR.botLook / 4);
  const lean = dir.x * stream;
  const v = lean + Math.sqrt(lean * lean - stream * stream + CUR.speed * CUR.speed);
  return { moveX: (v * dir.x - stream) / CUR.speed, moveY: (v * dir.y) / CUR.speed };
}

/**
 * Seconds a bot has to spare before its planned time, at full speed along the rest of its route.
 * @param {CurrentPlayer} s
 * @param {Point[]} route
 * @param {number} t
 */
const botSlack = (s, route, t) => (s.botNext ?? t) - t - ((walked(route).at(-1) ?? 0) - s.botWay) / CUR.speed;

/** @type {import('../trial.js').TrialRules} */
export const currentRules = {
  goal: CUR.goal,
  predict: true,
  cursors: true,
  createPlayer: () => /** @type {CurrentPlayer} */ ({ x: STRIP.x, y: startY(0), crossings: 0, lastCross: 0, urchinAt: null, botNext: null, botFails: false, botWay: 0, botPauseEnd: 0, botStartX: STRIP.x, botT: null }),
  control(trial, p, input) {
    const what = moveCrab(trial, p.state, input.moveX, input.moveY, input.dt);
    p.cursor = { x: p.state.x, y: p.state.y }; // the others see the crab here
    return what ? [{ t: trial.time, k: what }] : [];
  },
  act(trial, p, a) {
    /** @type {CurrentPlayer} */
    const s = p.state;
    if (a.k === 'urchin') {
      s.urchinAt = a.t;
      return 'miss';
    }
    if (a.k !== 'cross' || a.t - s.lastCross < MIN_CROSS) return null;
    s.crossings++;
    s.lastCross = a.t;
    return 'hit';
  },
  bot(trial, p, level, rng) {
    /** @type {CurrentPlayer} */
    const s = p.state;
    const t = trial.time;
    const dt = s.botT === null ? 0 : Math.min(0.1, Math.max(0, t - s.botT)); // its first step only looks
    s.botT = t;
    if (s.botNext === null) {
      // A new attempt: planned time (a failing one is cut short), and whether it hits an urchin.
      s.botFails = rng.chance(CUR.botFail[level] ?? CUR.botFail.normal);
      s.botNext = t + rng.range(CUR.botTimeMin, CUR.botTimeMax) * (s.botFails ? 0.5 : 1);
      s.botWay = 0;
      s.botPauseEnd = 0;
      s.botStartX = s.x; // its route starts where it stands
    }
    const route = botRoute(trial.seed, s.crossings, s.botStartX);
    const way = s.botFails ? route.fail : route.path;
    // Ahead of plan: now and then it stops for a moment, as a person would.
    if (t >= s.botPauseEnd && botSlack(s, way, t) > CUR.botPauseMin && rng.chance(dt * CUR.botPauseRate)) {
      s.botPauseEnd = t + Math.min(botSlack(s, way, t), rng.range(CUR.botPauseMin, CUR.botPauseMax));
    }
    const end = way[way.length - 1];
    // A failing attempt does not avoid the urchin it ends on.
    const avoid = urchins(trial.seed).filter((u) => Math.hypot(u.x - end.x, u.y - end.y) >= CUR.urchinRadius + CUR.crabRadius);
    const { moveX, moveY } = botSteer(s, way, t, avoid);
    let what = moveCrab(trial, s, moveX, moveY, dt);
    if (!what && t > s.botNext + BOT_GIVE_UP) {
      what = s.botFails ? 'urchin' : 'cross';
      s.x = STRIP.x;
      if (what === 'urchin') s.y = startY(s.crossings);
      else ({ x: s.x, y: s.y } = krillSpot(s.crossings));
    }
    p.cursor = { x: s.x, y: s.y };
    if (what) s.botNext = null;
    return what ? [{ t, k: what }] : [];
  },
  clean: (raw) => (raw?.k === 'cross' || raw?.k === 'urchin' ? { k: raw.k } : null),
  score: (state) => state.crossings,
  peek: (trial, p) => ({ x: Math.round(p.state.x), y: Math.round(p.state.y), krillY: krillY(p.state.crossings) })
};
