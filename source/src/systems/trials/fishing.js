// Fishing trial (Phase B): golden krill swim fast around a circle in the pond; the first player to
// click one catches it (a knife of their color sticks into it) and a new krill comes a moment
// later. Clicks have a cooldown. Everyone fishes the same krill, so only the host decides catches;
// players see each other's knives where their pointers are. Pure logic.
// Each krill slot deals its krill from the trial seed: every machine sees them swim the same way.

import { TRIALS } from '../../config.js';
import { createRng, mixSeed } from '../../core/rng.js';

const FISH = TRIALS.fishing;
const TAU = Math.PI * 2;

/** @typedef {{gen: number, from: number, takenBy: number, takenAt: number}} Slot  One place for a krill: its gen-th krill swims from `from` until taken. */
/**
 * @typedef {object} Fisher
 * @property {number} caught
 * @property {number} coolUntil No click before this time.
 * @property {{x: number, y: number, t: number}[]} clicks The last clicks (ripples).
 * @property {number | null} botNext Bots: when they click next.
 * @property {number} botTarget Bots: the slot they aim at.
 */

/** @param {number} seed @param {number} index @param {number} gen */
function swim(seed, index, gen) {
  const rng = createRng(mixSeed(seed, index, gen));
  return { start: rng.range(0, TAU), speed: rng.range(FISH.speedMin, FISH.speedMax) * (rng.chance(0.5) ? 1 : -1) };
}

/**
 * Where a slot's krill is at time t.
 * @param {number} seed
 * @param {number} index
 * @param {Slot} slot
 * @param {number} t
 */
export function krillAt(seed, index, slot, t) {
  const { start, speed } = swim(seed, index, slot.gen);
  const a = start + speed * (Math.max(t, slot.from) - slot.from);
  return { x: FISH.pond.x + Math.cos(a) * FISH.pond.lane, y: FISH.pond.y + Math.sin(a) * FISH.pond.lane };
}

/** A krill swims in this slot at time t (not caught). @param {Slot} slot @param {number} t */
export const isSwimming = (slot, t) => slot.takenBy < 0 && t >= slot.from;

/**
 * The slots whose krill swim at time t, with their position.
 * @param {import('../trial.js').Trial} trial
 * @param {number} t
 */
export function swimmingKrill(trial, t) {
  /** @type {Slot[]} */
  const slots = trial.shared.slots;
  return slots.flatMap((slot, index) => (isSwimming(slot, t) ? [{ index, ...krillAt(trial.seed, index, slot, t) }] : []));
}

/**
 * A click at (x, y) at time t. Only the host (authority) catches; guests only show the ripple.
 * @param {import('../trial.js').Trial} trial
 * @param {import('../trial.js').TrialPlayer} p
 * @param {{t: number, x: number, y: number}} a
 * @param {boolean} authority
 * @returns {import('../trial.js').TrialResult}
 */
export function castAt(trial, p, a, authority) {
  /** @type {Fisher} */
  const s = p.state;
  if (a.t < 0 || a.t < s.coolUntil) return null;
  s.coolUntil = a.t + FISH.cooldown;
  s.clicks = [...s.clicks.slice(-2), { x: a.x, y: a.y, t: a.t }];
  if (!authority) return null;
  let best = null;
  let bestD = FISH.catchRadius;
  for (const k of swimmingKrill(trial, a.t)) {
    const d = Math.hypot(k.x - a.x, k.y - a.y);
    if (d <= bestD) {
      bestD = d;
      best = k;
    }
  }
  if (!best) return 'miss';
  const slot = trial.shared.slots[best.index];
  slot.takenBy = p.id;
  slot.takenAt = a.t;
  s.caught++;
  return 'hit';
}

/** @type {import('../trial.js').TrialRules} */
export const fishingRules = {
  goal: FISH.goal,
  predict: false,
  cursors: true,
  createShared: () => ({ slots: Array.from({ length: FISH.krill }, () => ({ gen: 0, from: 0, takenBy: -1, takenAt: 0 })) }),
  createPlayer: () => /** @type {Fisher} */ ({ caught: 0, coolUntil: 0, clicks: [], botNext: null, botTarget: 0 }),
  control(trial, p, input) {
    p.cursor = { x: input.x, y: input.y };
    return input.pressed ? [{ t: trial.time, x: input.x, y: input.y }] : [];
  },
  act: (trial, p, a, authority) => castAt(trial, p, /** @type {{t: number, x: number, y: number}} */ (a), authority),
  update(trial) {
    // A caught krill is replaced by a new one (the slot's next krill) after FISH.respawn.
    for (const slot of trial.shared.slots) {
      if (slot.takenBy >= 0 && trial.time >= slot.takenAt + FISH.respawn) Object.assign(slot, { gen: slot.gen + 1, from: slot.takenAt + FISH.respawn, takenBy: -1, takenAt: 0 });
    }
  },
  bot(trial, p, level, rng) {
    /** @type {Fisher} */
    const s = p.state;
    const t = trial.time;
    const pick = () => {
      const swimming = swimmingKrill(trial, t);
      s.botTarget = swimming.length ? rng.pick(swimming).index : 0;
    };
    if (s.botNext === null) {
      s.botNext = t + rng.range(FISH.botWaitMin, FISH.botWaitMax);
      pick();
    }
    const slot = trial.shared.slots[s.botTarget];
    if (!isSwimming(slot, t)) pick();
    // The bot's pointer trails its krill a little.
    const target = trial.shared.slots[s.botTarget];
    if (isSwimming(target, t)) p.cursor = krillAt(trial.seed, s.botTarget, target, t - 0.12);
    if (t < s.botNext || t < s.coolUntil) return [];
    s.botNext = null;
    if (!isSwimming(target, t)) return [];
    const at = krillAt(trial.seed, s.botTarget, target, t);
    if (rng.chance(FISH.botMiss[level] ?? FISH.botMiss.normal)) {
      const a = rng.range(0, TAU);
      return [{ t, x: at.x + Math.cos(a) * FISH.catchRadius * 2.5, y: at.y + Math.sin(a) * FISH.catchRadius * 2.5 }];
    }
    return [{ t, x: at.x, y: at.y }];
  },
  clean(raw) {
    const x = Number(raw?.x);
    const y = Number(raw?.y);
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
  },
  score: (state) => state.caught,
  sharedOut: (trial) => trial.shared.slots.map((/** @type {Slot} */ s) => [s.gen, s.from, s.takenBy, s.takenAt]),
  sharedIn(trial, data) {
    if (!Array.isArray(data)) return;
    data.forEach((entry, i) => {
      const slot = trial.shared.slots[i];
      if (!slot || !Array.isArray(entry)) return;
      const [gen, from, takenBy, takenAt] = entry.map(Number);
      if ([gen, from, takenBy, takenAt].every(Number.isFinite) && gen >= slot.gen) Object.assign(slot, { gen, from, takenBy, takenAt });
    });
  },
  peek: (trial, p) => ({ krill: swimmingKrill(trial, trial.time).map((k) => ({ x: Math.round(k.x), y: Math.round(k.y) })), ready: trial.time >= p.state.coolUntil })
};
