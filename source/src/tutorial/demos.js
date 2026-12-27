// Tutorial videos: short scripted scenes played with the real game rules (world, controls, bots,
// trials). Each one shows a single thing the player does. Pure logic: the scripts say which keys
// and mouse buttons are held over time, and the real controls turn them into the crab's intent.

import urchinFight from '../../assets/data/urchin-fight.json' with { type: 'json' };
import { ARENA, BOT_LEVELS, CRAB, CRAB_COLORS, PICKUPS, TRIALS, TUTORIAL } from '../config.js';
import { constantCurve } from '../core/curve.js';
import { createRng } from '../core/rng.js';
import { botIntent, createBrain } from '../systems/bot.js';
import { createHumanControls, readHumanIntent } from '../systems/controls.js';
import { createMatch, startTrial } from '../systems/match.js';
import { TRIAL_KINDS, stepTrial, trialAct, trialPlayer } from '../systems/trial.js';
import { createAimPlayer, knifeAt, throwKnife } from '../systems/trials/aim.js';
import { GOLD_PAIR, cardRect as pairsCardRect } from '../systems/trials/pairs.js';
import { nextKrill, snap } from '../systems/trials/reflex.js';
import { clickShell, sequence, shellCenter, showTime } from '../systems/trials/simon.js';
import { createUrchin, urchinAtWall } from '../systems/urchins.js';
import { createWorld, stepWorld } from '../systems/world.js';
import { normalizeTake, takeInput, takeTime } from './take.js';

/** Step id of a trial's video. @param {string} kind */
export const trialStep = (kind) => `trial-${kind}`;

/** The videos, in the order the tutorial shows them: the basics, what every trial is about (a race), one per trial, the card pick. */
export const DEMO_STEPS = ['goal', 'move', 'water', 'stab', 'slash', 'spin', 'items', 'urchins', 'race', ...TRIAL_KINDS.map(trialStep), 'cards'];

/** The trial a step shows, or null. @param {string} id */
export const stepTrialKind = (id) => TRIAL_KINDS.find((kind) => trialStep(kind) === id) ?? null;

/** Which part of the tutorial a step belongs to (the progress dots leave a gap between parts). @param {string} id */
export const stepGroup = (id) => (stepTrialKind(id) || id === 'race' ? 'trials' : id === 'cards' ? 'cards' : 'basics');

/** Crab id of the player's crab in every video. */
export const HERO_ID = 0;

/**
 * What the player does at one moment of a video: held keys (letters of "wasd"), the pointer (in
 * world units) and the mouse buttons and wheel.
 * @typedef {{keys: string, cursor: {x: number, y: number}, left: boolean, right: boolean, wheel: boolean}} DemoInput
 */

/** @typedef {{t: number, x: number, y: number}} Key  A point the pointer passes through at time t. */
/** @typedef {{x: number, y: number, zoom: number}} Camera  World point at the middle of the video, and its zoom. */

/** Movement keys of each control axis direction (core/input.js action names). */
const KEY_OF = /** @type {Record<string, string>} */ ({ up: 'w', left: 'a', down: 's', right: 'd' });

/** Where the pointer is at time t, along straight lines between keys. @param {Key[]} keys @param {number} t */
export function pathAt(keys, t) {
  if (t <= keys[0].t) return { x: keys[0].x, y: keys[0].y };
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1];
    const b = keys[i];
    if (t <= b.t) {
      const k = (t - a.t) / (b.t - a.t);
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    }
  }
  const last = keys[keys.length - 1];
  return { x: last.x, y: last.y };
}

/** Which of the timed spans [from, to) holds time t. @template T @param {{from: number, to: number, value: T}[]} spans @param {number} t @param {T} fallback */
function spanAt(spans, t, fallback) {
  return spans.find((s) => t >= s.from && t < s.to)?.value ?? fallback;
}

/** Is t inside one of the [from, to) ranges? @param {[number, number][]} ranges @param {number} t */
const within = (ranges, t) => ranges.some(([from, to]) => t >= from && t < to);

/**
 * Quick clicks: the ranges the button is down.
 * @param {number} from First click.
 * @param {number} every Seconds between clicks.
 * @param {number} count
 * @returns {[number, number][]}
 */
const taps = (from, every, count) => Array.from({ length: count }, (_, i) => [from + i * every, from + i * every + TUTORIAL.tapTime]);

/** Slash video: when it steps after the crab its quick clicks push away. @type {[number, number][]} */
const chase = [[4.75, 4.95], [5.35, 5.55], [5.95, 6.15]];

const CX = ARENA.x;
const CY = ARENA.y;

/**
 * A combat video: the crabs to place (the hero first), its script and camera.
 * @typedef {object} CombatScript
 * @property {number} duration Seconds.
 * @property {Camera} camera
 * @property {number} [shore] The scripted videos have no tide, whatever the match's is: the island stays
 *   this big, as a fraction of the arena (TUTORIAL.shore when missing).
 * @property {{x: number, y: number, aim?: number, level?: import('../systems/bot.js').BotLevel, hp?: number, ammo?: number}[]} crabs
 *   Level: a bot (static: a practice dummy). The hero (first) is scripted unless it has a level.
 * @property {{kind: 'heal' | 'fury', x: number, y: number}[]} [pickups] Placed items (none fall by themselves when given).
 * @property {{at: number, angle: number}[]} [urchins] Sea urchins that come out of the wall, when and where around it (none come by themselves in any video).
 * @property {{x: number, y: number}[]} [placed] Sea urchins already in the arena when the clip starts.
 * @property {number} [seed] The luck of the clip's bots, always the same (when missing, the video's).
 * @property {number} [start] Seconds already played, unseen, when the clip comes up.
 * @property {CombatScript} [then] Another clip of the same video, after this one.
 * @property {(t: number) => DemoInput} [input] The hero's script.
 * @property {'hits' | 'stings'} [notes] Tell in words, on the video, what the hero's hits or the urchins' stings do.
 * @property {{keys: boolean, mouse: boolean}} show Which controls the video draws.
 * @property {boolean} [quiet] No words over the drawn controls ("Hold", "Click!"...): for videos that do not teach them.
 */

/** Urchins in the water all around the arena, some closer than others. @param {number} count */
const ringOf = (count) =>
  Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    const d = ARENA.radius * (0.64 + 0.07 * ((i * 3) % 5));
    return { x: CX + Math.cos(angle) * d, y: CY + Math.sin(angle) * d };
  });

/**
 * The clip of a fight in the middle of the island, with urchins all around.
 * @param {import('./take.js').Take} take
 * @returns {CombatScript}
 */
export function takeClip(take) {
  return {
    duration: takeTime(take),
    camera: { x: CX, y: CY, zoom: 1.25 },
    shore: 0.42,
    crabs: [{ x: CX - 30, y: CY }, { x: CX + 30, y: CY, aim: Math.PI, level: take.level }],
    placed: ringOf(20),
    seed: take.seed,
    start: take.start,
    input: takeInput(take),
    quiet: true,
    show: { keys: true, mouse: true }
  };
}

/** @type {Record<string, CombatScript>} */
const COMBAT = {
  goal: {
    duration: 8,
    camera: { x: CX, y: CY, zoom: 1.25 },
    crabs: [
      { x: CX - 70, y: CY, level: 'hard' },
      { x: CX + 70, y: CY, level: 'normal' },
      { x: CX, y: CY - 70, level: 'normal' },
      { x: CX, y: CY + 70, level: 'normal' }
    ],
    show: { keys: false, mouse: false }
  },
  move: {
    duration: 4,
    camera: { x: CX, y: CY, zoom: 2 },
    crabs: [{ x: CX - 26, y: CY - 26 }],
    input: (t) => ({
      keys: spanAt([{ from: 0.2, to: 1.1, value: 'd' }, { from: 1.1, to: 2, value: 's' }, { from: 2, to: 2.9, value: 'a' }, { from: 2.9, to: 3.8, value: 'w' }], t, ''),
      cursor: { x: CX + Math.cos(t * 1.6) * 62, y: CY + Math.sin(t * 1.6) * 52 },
      left: false,
      right: false,
      wheel: false
    }),
    show: { keys: true, mouse: false }
  },
  // Walks up the sand into the water, then runs along the shore: faster.
  water: {
    duration: 3.4,
    camera: { x: CX + 10, y: CY - 95, zoom: 1.8 },
    shore: 0.74, // enough water to run in
    crabs: [{ x: CX - 50, y: CY - 75 }],
    input: (t) => ({
      keys: spanAt([{ from: 0.2, to: 1.5, value: 'w' }, { from: 1.5, to: 3.1, value: 'd' }], t, ''),
      cursor: pathAt([{ t: 1.2, x: CX - 50, y: CY - 230 }, { t: 1.7, x: CX + 200, y: CY - 130 }], t),
      left: false,
      right: false,
      wheel: false
    }),
    show: { keys: true, mouse: false }
  },
  // Both attacks: first a short hold, close; then a long one, which reaches further; then quick
  // clicks, one after another. The crab keeps walking while it aims.
  stab: {
    duration: 8.2,
    camera: { x: CX, y: CY, zoom: 1.9 },
    crabs: [{ x: CX - 50, y: CY }, { x: CX + 55, y: CY, aim: Math.PI, level: 'static' }],
    notes: 'hits',
    input: (t) => ({
      keys: spanAt([{ from: 0.3, to: 1, value: 'd' }, { from: 1.9, to: 2.8, value: 'a' }, { from: 2.8, to: 3.3, value: 'w' }, { from: 3.3, to: 3.8, value: 's' }, { from: 4.4, to: 5.5, value: 'd' }], t, ''),
      cursor: pathAt([{ t: 0, x: CX + 10, y: CY + 40 }, { t: 0.4, x: CX + 55, y: CY }], t),
      left: within([[0.6, 1], [1.9, 3.8], ...taps(5.5, 0.9, 3)], t),
      right: false,
      wheel: false
    }),
    show: { keys: true, mouse: true }
  },
  slash: {
    duration: 7.2,
    camera: { x: CX + 28, y: CY + 22, zoom: 2 },
    crabs: [{ x: CX - 50, y: CY }, { x: CX + 20, y: CY - 14, aim: Math.PI, level: 'static' }, { x: CX + 20, y: CY + 16, aim: Math.PI, level: 'static' }],
    notes: 'hits',
    input: (t) => ({
      keys: spanAt([{ from: 0.2, to: 0.85, value: 'd' }, { from: 1.8, to: 2.4, value: 'w' }, { from: 2.4, to: 3, value: 's' }, { from: 3.4, to: 4, value: 'ds' }, { from: 4, to: 4.2, value: 's' }, ...chase.map(([from, to]) => ({ from, to, value: 'd' }))], t, ''),
      cursor: pathAt([{ t: 0, x: CX - 20, y: CY + 45 }, { t: 0.4, x: CX + 35, y: CY }, { t: 3.4, x: CX + 35, y: CY }, { t: 3.9, x: CX + 110, y: CY + 43 }], t),
      left: false,
      right: within([[0.55, 0.85], [1.8, 3.1], ...taps(4.5, 0.6, 4)], t),
      wheel: false
    }),
    show: { keys: true, mouse: true }
  },
  spin: {
    duration: 3.8,
    camera: { x: CX, y: CY, zoom: 2 },
    crabs: [
      { x: CX - 55, y: CY },
      { x: CX - 12, y: CY - 18, level: 'static' },
      { x: CX - 8, y: CY + 20, level: 'static' },
      { x: CX + 30, y: CY - 4, level: 'static' }
    ],
    input: (t) => ({
      keys: within([[0.5, 1.4]], t) ? 'd' : '',
      cursor: { x: CX + 55, y: CY - 55 },
      left: false,
      right: false,
      wheel: within([[0.4, 3]], t)
    }),
    show: { keys: true, mouse: true }
  },
  items: {
    duration: 3.6,
    camera: { x: CX, y: CY, zoom: 2 },
    crabs: [{ x: CX - 60, y: CY, hp: 0.45, ammo: 0.15 }],
    pickups: [
      { kind: 'heal', x: CX - 15, y: CY },
      { kind: 'fury', x: CX + 30, y: CY }
    ],
    input: (t) => ({
      keys: within([[0.3, 2.4]], t) ? 'd' : '',
      cursor: { x: CX + 120, y: CY - 45 },
      left: false,
      right: false,
      wheel: false
    }),
    show: { keys: true, mouse: false }
  },
  // Two clips. First: a crab alone in the water; an urchin comes out, follows it and stings it.
  urchins: {
    duration: 3.4,
    camera: { x: CX, y: CY - 92, zoom: 1.9 },
    shore: 0.3,
    crabs: [{ x: CX - 45, y: CY - 95 }],
    urchins: [{ at: 0.1, angle: -2.6 }],
    notes: 'stings',
    input: (t) => ({
      keys: spanAt([{ from: 0.9, to: 1.5, value: 'd' }, { from: 1.5, to: 1.9, value: 'sd' }], t, ''),
      cursor: { x: CX + 140, y: CY - 80 },
      left: false,
      right: false,
      wheel: false
    }),
    show: { keys: true, mouse: false },
    // Second: a person's fight against a bot, with urchins closing in all around up to the shore.
    then: takeClip(normalizeTake(urchinFight))
  }
};

/**
 * The card pick video: the last trial's ranking (the player first, two bots after) and one card of
 * each group, laid out on the screen (world units). Everyone picks in ranking order: the player
 * clicks a card, then each bot takes one; the last one gets what is left.
 */
export const CARD_DEMO = {
  duration: 4.4,
  camera: { x: CX, y: CY, zoom: 1.75 },
  cards: [
    { card: { kind: 'red-knife', count: 2 }, x: CX - 30, y: CY - 5, w: 62, h: 100 },
    { card: { kind: 'green-krill', count: 3 }, x: CX + 40, y: CY - 5, w: 62, h: 100 },
    { card: { kind: 'rotten-krill', count: 2 }, x: CX + 110, y: CY - 5, w: 62, h: 100 }
  ],
  ranking: { x: CX - 120, y: CY - 30, gap: 30 }, // the trial ranking, one row per place: who picks first
  /** @type {Key[]} */
  path: [
    { t: 0, x: CX + 40, y: CY + 80 },
    { t: 0.6, x: CX + 40, y: CY + 80 },
    { t: 1.3, x: CX - 30, y: CY - 30 }
  ],
  click: 1.5, // the player's button goes down here and picks the card under the pointer
  botPicks: [
    { at: 2.5, card: 1 }, // 2nd place
    { at: 3.3, card: 2 } // 3rd place: the card nobody wanted
  ],
  show: { keys: false, mouse: true }
};

/** Places in the card pick video (the player, then the bots). */
export const CARD_PLACES = 1 + CARD_DEMO.botPicks.length;

/** Krill to win in a trial (every trial has the same goal). */
export const TRIAL_GOAL = TRIALS[TRIAL_KINDS[0]].goal;

/**
 * The race video, before the trials: what they all have in common. Three crabs win krill, each at its
 * own pace; whoever gets them all takes the next place, and it ends when only one is left (as in a
 * real trial). Then the rows slide into ranking order. No trial is shown: the next videos do that.
 */
export const RACE_DEMO = {
  duration: 5.4,
  camera: { x: CX, y: CY, zoom: 1.75 },
  /** The player first: seconds of the first krill and between krill, and the row it starts in. */
  racers: [
    { first: 0.6, gap: 0.6, row: 1 },
    { first: 0.8, gap: 0.8, row: 0 },
    { first: 1, gap: 1, row: 2 }
  ],
  rows: { x: CX, y: CY - 34, gap: 44 }, // the first row, and the distance between rows
  sortDelay: 0.4, // seconds from the end of the race until the rows start to move
  sortTime: 0.5, // seconds they take to reach their place
  show: { keys: false, mouse: false }
};

/** @typedef {{score: number, wonAt: number, place: number | null, row: number}} Racer  Krill won, when the last one was, place (0 = first; null: still racing) and row (a fraction while it slides). */

/**
 * The race at a moment of its video.
 * @param {number} t
 * @returns {{racers: Racer[], sorted: number}} Sorted: 0 while racing, up to 1 when the rows are in ranking order.
 */
export function raceAt(t) {
  const { racers, sortDelay, sortTime } = RACE_DEMO;
  const finish = racers.map((r) => r.first + r.gap * (TRIAL_GOAL - 1));
  const order = racers.map((_, i) => i).sort((a, b) => finish[a] - finish[b]);
  const end = finish[order[order.length - 2]]; // all but one finished
  const now = Math.min(t, end);
  const k = Math.min(Math.max((t - end - sortDelay) / sortTime, 0), 1);
  const sorted = k * k * (3 - 2 * k);
  return {
    sorted,
    racers: racers.map((r, i) => {
      const score = now < r.first ? 0 : Math.min(Math.floor((now - r.first) / r.gap + 1e-9) + 1, TRIAL_GOAL);
      const place = order.indexOf(i);
      return {
        score,
        wonAt: score ? r.first + r.gap * (score - 1) : -Infinity,
        place: score === TRIAL_GOAL || t >= end ? place : null,
        row: r.row + (place - r.row) * sorted
      };
    })
  };
}

/**
 * The trials video plays each trial for a while, with a bot playing it. The drawn controls show
 * what the bot does: its clicks, or the keys it moves with in the trials played with the keys.
 */
export const TRIAL_DEMO = {
  camera: { x: TRIALS.layout.x, y: CY, zoom: 1 },
  level: /** @type {const} */ ('hard'),
  keyTrials: ['current'], // played with WASD (the others with clicks)
  pointerTrials: ['fishing', 'pairs', 'simon', 'reflex'] // the pointer is shown where the player aims
};

/**
 * The pairs video's flips, from its first board (krill colors 0-3: red, blue, green, purple, see
 * TRIALS.pairs.colors). A bot's lucky first pair looks like magic, so the video plays a script that
 * teaches the trial: a wrong pair (red, blue), another one (the other blue, a green), the two blues
 * it now knows, then like a player with a good memory: it flips cards it has not seen, and when one
 * matches a card it saw, it flips that one too, until the board is clear. One card at a time. The
 * golden pair is the next to last found (the last one would hide it behind the board change).
 * @param {number[]} board
 * @param {import('../core/rng.js').Rng} rng Order of the unseen cards it tries.
 * @returns {{at: number, i: number}[]} Flips: time and card.
 */
export function pairsTimeline(board, rng) {
  const find = (/** @type {number} */ color, /** @type {number[]} */ skip = []) => board.findIndex((c, i) => c === color && !skip.includes(i));
  const red = find(0);
  const blue = find(1);
  const blue2 = find(1, [blue]);
  const green = find(2);
  /** @type {[number, number][]} */
  const turns = [
    [red, blue],
    [blue2, green],
    [blue, blue2]
  ];
  const gone = new Set([blue, blue2]);
  const seen = new Set([red, blue, blue2, green]);
  const unseen = board.map((_, i) => i).filter((i) => !seen.has(i));
  for (let i = unseen.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [unseen[i], unseen[j]] = [unseen[j], unseen[i]];
  }
  // Unseen now: the other red, the other green and the two golden cards. One plain card first (it
  // pairs with the one seen before), then the golden pair, then the last plain card.
  const plain = unseen.filter((i) => board[i] !== GOLD_PAIR);
  unseen.splice(0, unseen.length, plain[0], ...unseen.filter((i) => board[i] === GOLD_PAIR), ...plain.slice(1));
  const take = (/** @type {number} */ a, /** @type {number} */ b) => {
    turns.push([a, b]);
    if (board[a] === board[b]) gone.add(a).add(b);
  };
  while (gone.size < board.length) {
    const known = [...seen].filter((i) => !gone.has(i));
    const pair = known.find((a) => known.some((b) => b !== a && board[b] === board[a]));
    if (pair !== undefined) {
      take(pair, /** @type {number} */ (known.find((b) => b !== pair && board[b] === board[pair])));
      continue;
    }
    const a = /** @type {number} */ (unseen.shift());
    seen.add(a);
    const mate = known.find((i) => board[i] === board[a]);
    if (mate !== undefined) {
      take(a, mate);
      continue;
    }
    const b = /** @type {number} */ (unseen.shift()); // a's mate is unseen too, so one is left
    seen.add(b);
    take(a, b);
  }
  const { afterGood, afterMiss, flipGap, start } = TUTORIAL.pairs;
  /** @type {{at: number, i: number}[]} */
  const flips = [];
  let t = start;
  for (const [a, b] of turns) {
    flips.push({ at: t, i: a }, { at: t + flipGap, i: b });
    t += flipGap + (board[a] === board[b] ? afterGood : afterMiss);
  }
  return flips;
}

/**
 * The aim video's throws. A bot's knife would do, but a newcomer learns more from a miss: the first
 * knife lands clearly off the krill, then four go in. Each throw waits a moment once the knife
 * swings, then goes when the knife is there (well inside the krill, or far from it); thrown by
 * the real rules on a copy of the player, so the times are exact.
 * @param {import('../systems/trials/aim.js').AimPlayer} player The player's state at the start.
 * @returns {{at: number, hit: boolean}[]}
 */
export function aimTimeline(player) {
  const { hitShare, missAt, step, wait } = TUTORIAL.aim;
  const p = { ...createAimPlayer(), ...structuredClone(player) };
  const plan = [false, ...Array.from({ length: TRIALS.aim.goal }, () => true)];
  /** @type {{at: number, hit: boolean}[]} */
  const throws = [];
  let t = 0;
  for (const hit of plan) {
    t = Math.max(t, p.knifeFrom) + wait;
    for (;;) {
      const x = knifeAt(p, t);
      if (x !== null && (hit ? Math.abs(x) <= TRIALS.aim.hitZone * hitShare : Math.abs(x) >= missAt)) break;
      t += step;
    }
    if (throwKnife(p, t) !== (hit ? 'hit' : 'miss')) throw new Error('aimTimeline: a throw went wrong');
    throws.push({ at: t, hit });
  }
  return throws;
}

/**
 * The simon video's clicks: each sequence repeated right, a moment after it was shown, one shell
 * after another; between sequences the pointer goes back to the middle, off the shells, so it
 * hides none while they light. Clicked by the real rules on a copy of the player.
 * @param {import('../systems/trial.js').Trial} trial
 * @param {import('../systems/trials/simon.js').SimonPlayer} player The player's state at the start.
 * @returns {ScriptedAction[]}
 */
export function simonTimeline(trial, player) {
  const { clickGap, firstWait } = TUTORIAL.simon;
  const me = { state: structuredClone(player) };
  const rest = { x: TRIALS.simon.shell.x, y: TRIALS.simon.shell.y };
  /** @type {ScriptedAction[]} */
  const clicks = [];
  while (me.state.level < TRIALS.simon.goal) {
    const seq = sequence(trial.seed, me.state.level);
    let t = me.state.showFrom + showTime(seq.length) + firstWait;
    seq.forEach((shell, k) => {
      if (!clickShell(trial, /** @type {any} */ (me), shell, t)) throw new Error('simonTimeline: a click went wrong');
      clicks.push({ at: t, act: { shell }, point: shellCenter(shell), ...(k === seq.length - 1 ? { rest } : {}) });
      t += clickGap;
    });
  }
  return clicks;
}

/**
 * The reflex video's clicks: each a short reaction after "Click!" shows. The pointer stays on the
 * button, under its text. Clicked by the real rules on a copy of the player.
 * @param {import('../systems/trial.js').Trial} trial
 * @param {import('../systems/trials/reflex.js').ReflexPlayer} player The player's state at the start.
 * @param {import('../core/rng.js').Rng} rng Reaction times.
 * @returns {ScriptedAction[]}
 */
export function reflexTimeline(trial, player, rng) {
  const { pointer, reactMax, reactMin } = TUTORIAL.reflex;
  const me = { state: structuredClone(player) };
  const point = { x: TRIALS.reflex.spot.x + pointer.x, y: TRIALS.reflex.spot.y + pointer.y };
  /** @type {ScriptedAction[]} */
  const clicks = [];
  while (me.state.caught < TRIALS.reflex.goal) {
    const t = nextKrill(trial.seed, me.state).at + rng.range(reactMin, reactMax);
    if (snap(trial, /** @type {any} */ (me), t) !== 'hit') throw new Error('reflexTimeline: a click went wrong');
    clicks.push({ at: t, act: {}, point });
  }
  return clicks;
}

/**
 * @typedef {object} ScriptedAction One action of a scripted trial video.
 * @property {number} at Trial time it happens.
 * @property {object} act The action, as a player's control gives it (without its time).
 * @property {{x: number, y: number}} [point] Where the drawn pointer clicks, in the trials that show it.
 * @property {{x: number, y: number}} [rest] Where the pointer goes right after (else it stays at point).
 */

/**
 * Trials the player's crab plays from a script instead of a bot: their actions, from the trial and
 * the player's state at the start.
 * @type {Record<string, (trial: import('../systems/trial.js').Trial, state: any, rng: import('../core/rng.js').Rng) => ScriptedAction[]>}
 */
const TRIAL_SCRIPTS = {
  aim: (trial, state) => aimTimeline(state).map((a) => ({ at: a.at, act: {} })),
  pairs: (trial, state, rng) => pairsTimeline(state.board, rng).map((f) => ({ at: f.at, act: { i: f.i }, point: pairsCardCenter(f.i) })),
  reflex: reflexTimeline,
  simon: simonTimeline
};

/** Center of a card of the pairs board. @param {number} i */
function pairsCardCenter(i) {
  const r = pairsCardRect(i);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

/** Words the videos show over the controls, at the moment they happen: keys of tutorial.cue.*. */
export const CUES = ['hold', 'hold-more', 'release', 'wheel', 'click'];

/** Words next to a crab when a hit or an urchin does something to it: keys of tutorial.note.*. */
export const NOTES = ['stunned', 'pushed', 'guarded', 'stung'];

/** Steps that tell what a hit does in an extra line (tutorial.step.<id>.effect). @param {string} id */
export const hasEffectText = (id) => Boolean(COMBAT[id]?.notes);

/**
 * A playing video. One shape for every kind, so the scene and the drawing can treat them alike.
 * @param {string} id A DEMO_STEPS id.
 * @param {number} seed
 * @param {string} [heroName] Shown over the player's crab, so a newcomer knows which one it is.
 */
export function createDemo(id, seed, heroName = '') {
  if (!DEMO_STEPS.includes(id)) throw new Error(`createDemo: unknown step "${id}"`);
  const demo = {
    id,
    /** @type {'combat' | 'race' | 'trials' | 'cards'} */
    kind: stepTrialKind(id) ? 'trials' : id === 'cards' || id === 'race' ? id : 'combat',
    time: 0,
    rng: createRng(seed),
    heroName,
    heldFrom: Infinity, // when the held mouse button went down (the "hold" cues)
    releasedAt: -Infinity, // last time a mouse button went up (the "release" cue)
    clickAt: -Infinity, // last click of the cards and trials videos (the "click" cue)
    /** @type {{x: number, y: number} | null} The trial bot's crab one step before (its keys come from how it moves). */
    lastCursor: null,
    /** @type {Map<number, {key: string, at: number}>} The last note (NOTES) of each crab and when it came up. */
    notes: new Map(),
    /** @type {ScriptedAction[]} A scripted trial's actions (empty: a bot plays it). */
    flips: /** @type {ScriptedAction[]} */ ([]),
    flipIndex: 0,
    /** @type {Key[]} Where the scripted trial's pointer goes. */
    flipPath: /** @type {Key[]} */ ([]),
    /** @type {DemoInput | null} What the player is doing now (drawn over the video). */
    input: null,
    prev: { left: false, right: false },
    /** @type {CombatScript | null} The clip a combat video is playing. */
    fight: /** @type {CombatScript | null} */ (null),
    /** @type {import('../systems/world.js').World | null} */
    world: null,
    /** @type {import('../systems/match.js').Match | null} The trials video's match. */
    match: null,
    /** @type {import('../systems/controls.js').HumanControls | null} */
    controls: null,
    /** @type {Map<number, import('../systems/bot.js').Brain>} */
    brains: new Map(),
    /** @type {string | null} The trial the trials video is playing. */
    trialKind: stepTrialKind(id),
    /** @type {(number | null)[]} Cards video: the place (0 = the player) that took each card, null while free. */
    picks: CARD_DEMO.cards.map(() => /** @type {number | null} */ (null))
  };
  load(demo);
  return demo;
}

/** @typedef {ReturnType<typeof createDemo>} Demo */

/** A video of just one clip (the recorder plays and previews its takes with it). @param {CombatScript} clip @param {string} heroName */
export function createClipDemo(clip, heroName) {
  const demo = createDemo('urchins', 1, heroName);
  load(demo, clip);
  return demo;
}

/** Build the video's scene from the start, or from one of its clips. @param {Demo} demo @param {CombatScript} [clip] */
function load(demo, clip = COMBAT[demo.id]) {
  demo.time = 0;
  demo.input = null;
  demo.prev = { left: false, right: false };
  demo.picks = CARD_DEMO.cards.map(() => null);
  demo.heldFrom = Infinity;
  demo.releasedAt = -Infinity;
  demo.clickAt = -Infinity;
  demo.lastCursor = null;
  demo.notes.clear();
  demo.flips = [];
  demo.flipIndex = 0;
  demo.flipPath = [];
  if (demo.kind === 'trials') loadTrial(demo);
  else if (demo.kind === 'combat') loadFight(demo, clip);
}

/** The clip a combat video is playing. @param {Demo} demo */
const fightOf = (demo) => /** @type {CombatScript} */ (demo.fight);

/** @param {Demo} demo @param {CombatScript} script */
function loadFight(demo, script) {
  demo.fight = script;
  if (script.seed !== undefined) demo.rng = createRng(script.seed);
  const lineup = script.crabs.map((c, i) => ({
    id: String(i),
    name: i === HERO_ID ? demo.heroName : '',
    color: i === HERO_ID ? CRAB_COLORS[0] : CRAB.botColor,
    bot: Boolean(c.level),
    level: c.level
  }));
  const world = createWorld(lineup);
  if (script.input) world.tide = constantCurve(script.shore ?? TUTORIAL.shore);
  world.urchins.due = Infinity; // only the scripted ones
  for (const { x, y } of script.placed ?? []) world.urchins.items.push({ ...createUrchin(world.urchins.nextId++, x, y), inside: true });
  world.crabs.forEach((crab, i) => {
    const c = script.crabs[i];
    crab.x = c.x;
    crab.y = c.y;
    crab.aim = c.aim ?? 0;
    if (c.hp !== undefined) crab.hp = crab.maxHp * c.hp;
    if (c.ammo !== undefined) crab.ammo *= c.ammo;
  });
  if (script.pickups) {
    world.pickups.timer = Infinity; // only the placed items
    for (const p of script.pickups) world.pickups.items.push({ id: world.pickups.nextId++, kind: p.kind, x: p.x, y: p.y, r: PICKUPS.radius });
  } else if (script.input) {
    world.pickups.timer = Infinity; // nothing falls in the videos about controls
  }
  demo.world = world;
  demo.controls = createHumanControls();
  // Moving bots think; static dummies have no brain (they stay put, unarmed).
  demo.brains = new Map(script.crabs.flatMap((c, i) => (c.level && BOT_LEVELS[c.level].moves ? [/** @type {[number, import('../systems/bot.js').Brain]} */ ([i, createBrain(c.level)])] : [])));
  const dt = 1 / TUTORIAL.take.stepHz;
  for (let n = Math.round((script.start ?? 0) / dt); n > 0; n--) {
    demo.time += dt;
    stepFight(demo, script, dt);
  }
}

/** @param {Demo} demo */
function loadTrial(demo) {
  const kind = demo.trialKind ?? TRIAL_KINDS[0];
  const script = TRIAL_SCRIPTS[kind];
  const match = createMatch([{ id: '0', name: '', color: CRAB_COLORS[0], bot: true, level: TRIAL_DEMO.level }], [kind]);
  // A scripted trial is played as a person would (no bot), through the same checks as an online player's actions.
  startTrial(match, kind, demo.rng.int(1, 1e9), [{ id: HERO_ID, bot: script ? null : TRIAL_DEMO.level }]);
  const trial = /** @type {import('../systems/trial.js').Trial} */ (match.trial);
  stepTrial(trial, -trial.time, null); // skip the 3-2-1: the video starts with the trial under way
  demo.match = match;
  demo.world = match.world;
  if (!script) return;
  demo.flips = script(trial, trialPlayer(trial, HERO_ID)?.state, demo.rng);
  // The pointer rests where it last clicked (or at its rest spot), then moves to the next point just before clicking it.
  let from = { x: TRIALS.layout.x, y: CY + 90 };
  demo.flipPath = [{ t: 0, ...from }];
  for (const f of demo.flips) {
    if (!f.point) continue;
    demo.flipPath.push({ t: f.at - TUTORIAL.cursorMove, ...from }, { t: f.at, ...f.point });
    from = f.point;
    if (f.rest) {
      demo.flipPath.push({ t: f.at + TUTORIAL.clickTime, ...from }, { t: f.at + TUTORIAL.clickTime + TUTORIAL.cursorMove, ...f.rest });
      from = f.rest;
    }
  }
}

/** Seconds a video lasts before it starts again. @param {Demo} demo */
export function demoDuration(demo) {
  if (demo.kind === 'trials') return demo.flips.length ? demo.flips[demo.flips.length - 1].at + TUTORIAL.scriptHold : TUTORIAL.trialClip;
  if (demo.kind === 'cards') return CARD_DEMO.duration;
  if (demo.kind === 'race') return RACE_DEMO.duration;
  return fightOf(demo).duration;
}

/**
 * Camera, the controls a video draws, and whether it draws the pointer.
 * @param {Demo} demo
 * @returns {{camera: Camera, show: {keys: boolean, mouse: boolean}, pointer: boolean}}
 */
export function demoFrame(demo) {
  if (demo.kind === 'trials') {
    const kind = demo.trialKind ?? '';
    const keys = TRIAL_DEMO.keyTrials.includes(kind);
    return { camera: TRIAL_DEMO.camera, show: { keys, mouse: !keys }, pointer: TRIAL_DEMO.pointerTrials.includes(kind) };
  }
  const frame = demo.kind === 'cards' ? CARD_DEMO : demo.kind === 'race' ? RACE_DEMO : fightOf(demo);
  return { camera: frame.camera, show: frame.show, pointer: true };
}

/**
 * The word the video shows now over its controls (a CUES entry), or null.
 * @param {Demo} demo
 * @returns {string | null}
 */
export function demoCue(demo) {
  const input = demo.input;
  if (!input || demo.fight?.quiet) return null;
  if (input.wheel) return 'wheel';
  if (demo.time - demo.clickAt < TUTORIAL.cueTime) return 'click';
  if (input.left || input.right) {
    const held = demo.time - demo.heldFrom;
    if (held <= TUTORIAL.tapMax) return null; // it may be just a click
    return held >= TUTORIAL.holdMore ? 'hold-more' : 'hold';
  }
  if (demo.time - demo.releasedAt < TUTORIAL.cueTime) return 'release';
  return null;
}

/**
 * Advance a video. When it ends it starts again.
 * @param {Demo} demo
 * @param {number} dt
 * @returns {{events: import('../entities/crab.js').GameEvent[], restarted: boolean, cut?: boolean}} Cut: the next clip of the video starts.
 */
export function stepDemo(demo, dt) {
  demo.time += dt;
  if (demo.time >= demoDuration(demo) + TUTORIAL.loopPause) {
    if (demo.fight?.then) {
      load(demo, demo.fight.then);
      return { events: [], restarted: false, cut: true };
    }
    restart(demo);
    return { events: [], restarted: true };
  }
  if (demo.time > demoDuration(demo)) return { events: [], restarted: false }; // the last frame holds a moment
  if (demo.kind === 'race') return { events: [], restarted: false }; // all of it follows from the time (raceAt)
  if (demo.kind === 'trials') {
    const trial = demo.match?.trial;
    if (trial) stepTrialVideo(demo, trial, dt);
    return { events: [], restarted: false };
  }
  if (demo.kind === 'cards') {
    const down = demo.time >= CARD_DEMO.click && demo.time < CARD_DEMO.click + TUTORIAL.clickTime;
    demo.input = { keys: '', cursor: pathAt(CARD_DEMO.path, demo.time), left: down, right: false, wheel: false };
    if (down && demo.clickAt < CARD_DEMO.click) demo.clickAt = demo.time;
    const mine = cardAt(demo.input.cursor);
    if (down && pickTurn(demo) === 0 && mine !== null) demo.picks[mine] = 0;
    CARD_DEMO.botPicks.forEach((b, i) => {
      if (demo.time >= b.at && pickTurn(demo) === i + 1 && demo.picks[b.card] === null) demo.picks[b.card] = i + 1;
    });
    return { events: [], restarted: false };
  }
  return { events: stepFight(demo, fightOf(demo), dt), restarted: false };
}

/** Whose turn it is in the cards video: a place (0 = the player), or CARD_PLACES when all picked. @param {Demo} demo */
export const pickTurn = (demo) => demo.picks.filter((p) => p !== null).length;

/** Index of the card under a point, or null. @param {{x: number, y: number}} p */
export function cardAt(p) {
  const i = CARD_DEMO.cards.findIndex((c) => Math.abs(p.x - c.x) <= c.w / 2 && Math.abs(p.y - c.y) <= c.h / 2);
  return i < 0 ? null : i;
}

/**
 * @param {Demo} demo
 * @param {CombatScript} script
 * @param {number} dt
 */
function stepFight(demo, script, dt) {
  const world = /** @type {import('../systems/world.js').World} */ (demo.world);
  /** @type {Map<number, import('../entities/crab.js').Intent>} */
  const intents = new Map();
  for (const [id, brain] of demo.brains) intents.set(id, botIntent(brain, world.crabs[id], world.crabs, world.pickups.items, dt, demo.rng, world.urchins.items));
  if (script.input && demo.controls) {
    const input = script.input(demo.time);
    intents.set(HERO_ID, readHumanIntent(demo.controls, scriptedControls(input, demo.prev), world.crabs[HERO_ID], dt));
    if ((demo.prev.left && !input.left) || (demo.prev.right && !input.right)) {
      if (demo.time - demo.heldFrom <= TUTORIAL.tapMax) demo.clickAt = demo.time;
      else demo.releasedAt = demo.time;
    }
    if ((input.left && !demo.prev.left) || (input.right && !demo.prev.right)) demo.heldFrom = demo.time;
    demo.prev = { left: input.left, right: input.right };
    demo.input = input;
  }
  for (const u of script.urchins ?? []) if (u.at > demo.time - dt && u.at <= demo.time) world.urchins.items.push(urchinAtWall(world.urchins.nextId++, u.angle));
  const events = stepWorld(world, intents, dt, demo.rng);
  if (script.notes) noteHits(demo, events, script.notes);
  return events;
}

/**
 * Note what the hero's hits do: a stab stuns; a slash pushes, and guards and speeds up the hero. And an urchin's sting.
 * @param {Demo} demo
 * @param {import('../entities/crab.js').GameEvent[]} events
 * @param {'hits' | 'stings'} what
 */
function noteHits(demo, events, what) {
  for (const e of events) {
    if (what === 'stings' && e.type === 'urchin') demo.notes.set(e.crab, { key: 'stung', at: demo.time });
    if (what !== 'hits' || e.type !== 'hit' || e.attacker !== HERO_ID) continue;
    if (e.mode === 'stab') demo.notes.set(e.victim, { key: 'stunned', at: demo.time });
    if (e.mode === 'slash') {
      demo.notes.set(e.victim, { key: 'pushed', at: demo.time });
      demo.notes.set(HERO_ID, { key: 'guarded', at: demo.time });
    }
  }
}

/** The notes on screen now: crab id and key. @param {Demo} demo */
export const demoNotes = (demo) => [...demo.notes].flatMap(([crab, n]) => (demo.time - n.at < TUTORIAL.note.time ? [{ crab, key: n.key }] : []));

/**
 * One step of the trial the bot plays, and what it does on the controls: a click when it scores
 * or misses; in the trials played with the keys, the keys its crab moves with.
 * @param {Demo} demo
 * @param {import('../systems/trial.js').Trial} trial
 * @param {number} dt
 */
function stepTrialVideo(demo, trial, dt) {
  if (demo.flips.length) {
    stepTrial(trial, dt, null);
    while (demo.flipIndex < demo.flips.length && demo.flips[demo.flipIndex].at <= trial.time) {
      const f = demo.flips[demo.flipIndex];
      trialAct(trial, HERO_ID, { ...f.act, t: f.at }, 0); // its exact time: a knife is judged where it was then
      demo.flipIndex++;
      demo.clickAt = demo.time;
    }
    demo.input = { keys: '', cursor: pathAt(demo.flipPath, demo.time), left: demo.time - demo.clickAt < TUTORIAL.clickTime, right: false, wheel: false };
    return;
  }
  const events = stepTrial(trial, dt, demo.rng);
  const byKeys = TRIAL_DEMO.keyTrials.includes(trial.kind);
  if (!byKeys && events.some((e) => e.crab === HERO_ID && e.type !== 'trial-done')) demo.clickAt = demo.time;
  const at = trialPlayer(trial, HERO_ID)?.cursor ?? null;
  const last = demo.lastCursor;
  demo.lastCursor = at ? { x: at.x, y: at.y } : null;
  let keys = '';
  if (byKeys && at && last && dt > 0) {
    const fast = TRIALS.current.speed * TUTORIAL.keyMoveShare * dt; // the stream also drifts the crab: only clear moves light a key
    if (at.y - last.y < -fast) keys += 'w';
    if (at.y - last.y > fast) keys += 's';
    if (at.x - last.x < -fast) keys += 'a';
    if (at.x - last.x > fast) keys += 'd';
  }
  demo.input = { keys, cursor: at ?? { x: -1000, y: -1000 }, left: demo.time - demo.clickAt < TUTORIAL.clickTime, right: false, wheel: false };
}

/**
 * The script's input in the shape the real controls read (systems/controls.js).
 * @param {DemoInput} input
 * @param {{left: boolean, right: boolean}} prev The buttons one step before (a release is down, then up).
 * @returns {import('../systems/controls.js').ControlInput}
 */
export function scriptedControls(input, prev) {
  const held = (/** @type {string} */ action) => (input.keys.includes(KEY_OF[action]) ? 1 : 0);
  return {
    axis: (negative, positive) => held(positive) - held(negative),
    down: () => false,
    pointer: {
      x: input.cursor.x,
      y: input.cursor.y,
      down: input.left,
      released: prev.left && !input.left,
      altDown: input.right,
      altReleased: prev.right && !input.right,
      wheel: input.wheel ? 1 : 0
    }
  };
}

/** @param {Demo} demo */
function restart(demo) {
  load(demo);
}
