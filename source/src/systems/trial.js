// Phase B trial, the part every trial shares: who plays, their scores, the finish order (the
// ranking), the bots and the end. The rules of each trial live in systems/trials/<kind>.js and
// follow the TrialRules shape below. Pure logic: the scenes pass the input and draw the result.
//
// Online, every action carries its trial time `t`. Trials whose rules are deterministic
// (predict: true) run the local player's actions at once on every machine and the host replays
// them; shared trials (fishing) are decided by the host only.

import { TRIALS } from '../config.js';
import { aimRules } from './trials/aim.js';
import { currentRules } from './trials/current.js';
import { fishingRules } from './trials/fishing.js';
import { pairsRules } from './trials/pairs.js';
import { reflexRules } from './trials/reflex.js';
import { simonRules } from './trials/simon.js';

/** @typedef {import('./bot.js').BotLevel} BotLevel */
/** @typedef {import('../core/rng.js').Rng} Rng */
/** @typedef {{t: number, [key: string]: any}} TrialAction  One action of a player, at trial time t. */
/** @typedef {'hit' | 'good' | 'miss' | null} TrialResult  hit: a point; good: progress without a point; miss: a mistake. */

/**
 * What the local player does this step, read by the scene from the input.
 * @typedef {object} TrialInput
 * @property {number} x Pointer, in game units.
 * @property {number} y
 * @property {boolean} pressed Primary button pressed this step.
 * @property {number} moveX Movement keys, each axis in [-1, 1].
 * @property {number} moveY
 * @property {number} dt
 */

/**
 * @typedef {object} TrialRules
 * @property {number} goal Points to finish.
 * @property {boolean} predict Guests apply their own actions at once (the host gets the same result).
 *   False: only the host decides (shared state); guests only show their clicks.
 * @property {boolean} cursors Players see each other's pointers.
 * @property {(seed: number, ids: number[]) => any} [createShared] State shared by every player.
 * @property {(trial: Trial, id: number) => any} createPlayer One player's own state.
 * @property {(trial: Trial, p: TrialPlayer, input: TrialInput) => TrialAction[]} control The local player's input -> actions.
 * @property {(trial: Trial, p: TrialPlayer, action: TrialAction, authority: boolean) => TrialResult} act
 *   Apply an action. authority: false on guests for trials that do not predict.
 * @property {(trial: Trial, p: TrialPlayer, level: BotLevel, rng: Rng) => TrialAction[]} bot A bot's actions this step.
 * @property {(trial: Trial) => void} [update] Every step, on every machine (shared clocks).
 * @property {(raw: any) => Record<string, any> | null} clean A guest's action from the network, checked (without t).
 * @property {(state: any) => number} score
 * @property {(trial: Trial) => any} [sharedOut] Shared state for guests (host).
 * @property {(trial: Trial, data: any) => void} [sharedIn] Take the host's shared state (guests).
 * @property {(trial: Trial, p: TrialPlayer) => object} [peek] What the local player sees, for automated checks.
 */

/** @type {Record<string, TrialRules>} */
const RULES = {
  aim: aimRules,
  current: currentRules,
  fishing: fishingRules,
  pairs: pairsRules,
  reflex: reflexRules,
  simon: simonRules
};

/** Every trial, in menu order. */
export const TRIAL_KINDS = [...TRIALS.kinds];

for (const kind of TRIAL_KINDS) if (!RULES[kind]) throw new Error(`TRIALS.kinds: no rules for trial "${kind}"`);

/**
 * Known trials only, once each, in menu order (from the room admin's choice or a message).
 * @param {unknown} list
 * @returns {string[]}
 */
export const cleanTrialKinds = (list) => (Array.isArray(list) ? TRIAL_KINDS.filter((k) => list.includes(k)) : []);

/**
 * Turn one trial on or off in a choice (the room admin's toggles).
 * @param {string[]} kinds
 * @param {string} kind
 */
export const toggleTrialKind = (kinds, kind) => cleanTrialKinds(kinds.includes(kind) ? kinds.filter((k) => k !== kind) : [...kinds, kind]);

/** @param {string} kind */
export const trialRules = (kind) => RULES[kind];

/**
 * @typedef {object} TrialPlayer
 * @property {number} id Crab id.
 * @property {BotLevel | null} bot Difficulty of a bot, null for a person.
 * @property {number} score
 * @property {number} scoredAt Time of the last point (breaks ties between players who did not finish).
 * @property {number | null} doneAt Time the goal was reached.
 * @property {{x: number, y: number} | null} cursor Pointer, for trials that show it to others.
 * @property {any} state The trial's own state for this player.
 */

/**
 * A trial for the given players. Its clock starts at -TRIALS.intro: play begins at 0.
 * @param {string} kind A key of TRIAL_KINDS.
 * @param {{id: number, bot: BotLevel | null}[]} entrants
 * @param {number} seed The same on every machine: boards, sequences and swimming krill.
 */
export function createTrial(kind, entrants, seed) {
  const rules = RULES[kind];
  if (!rules) throw new Error(`createTrial: unknown trial "${kind}"`);
  if (!entrants.length) throw new Error('createTrial: no players');
  const trial = {
    kind,
    seed: seed >>> 0,
    goal: rules.goal,
    time: -TRIALS.intro,
    shared: rules.createShared?.(seed >>> 0, entrants.map((e) => e.id)) ?? null,
    /** @type {TrialPlayer[]} */
    players: []
  };
  for (const e of entrants) trial.players.push({ id: e.id, bot: e.bot, score: 0, scoredAt: 0, doneAt: null, cursor: null, state: rules.createPlayer(trial, e.id) });
  return trial;
}

/** @typedef {ReturnType<typeof createTrial>} Trial */
/** @typedef {{type: 'trial-hit' | 'trial-good' | 'trial-miss' | 'trial-done', crab: number}} TrialEvent */

/** @param {Trial} trial @param {number} id */
export const trialPlayer = (trial, id) => trial.players.find((p) => p.id === id) ?? null;

/**
 * The local person's input this step. Returns the events (sounds) and the actions to send to the
 * host (guests). authority: false on guests (for trials that do not predict, nothing is decided).
 * @param {Trial} trial
 * @param {number} id
 * @param {TrialInput} input
 * @param {boolean} authority
 * @returns {{events: TrialEvent[], actions: TrialAction[]}}
 */
export function trialControl(trial, id, input, authority) {
  const p = trialPlayer(trial, id);
  if (!p || p.bot || p.doneAt !== null || isTrialOver(trial)) return { events: [], actions: [] };
  const rules = RULES[trial.kind];
  const actions = rules.control(trial, p, input);
  const events = actions.flatMap((a) => record(trial, p, rules.act(trial, p, a, authority || rules.predict), a.t));
  return { events, actions };
}

/**
 * Host: a guest's action from the network, checked. Its time is pulled back to the host's clock
 * plus `slack` at most (a guest's clock runs a little behind: it started when the trial message arrived).
 * @param {Trial} trial
 * @param {number} id
 * @param {any} raw
 * @param {number} slack
 * @returns {TrialEvent[]}
 */
export function trialAct(trial, id, raw, slack) {
  const p = trialPlayer(trial, id);
  const t = Number(raw?.t);
  if (!p || p.bot || p.doneAt !== null || isTrialOver(trial) || !Number.isFinite(t)) return [];
  const rules = RULES[trial.kind];
  const clean = rules.clean(raw);
  if (!clean) return [];
  const action = { ...clean, t: t > trial.time + slack ? trial.time : t };
  return record(trial, p, rules.act(trial, p, action, true), action.t);
}

/**
 * Advance the trial clock; bots play their turn (only on the machine that runs the match).
 * @param {Trial} trial
 * @param {number} dt
 * @param {Rng | null} rng Null: no bots (guests only follow the host).
 * @returns {TrialEvent[]}
 */
export function stepTrial(trial, dt, rng) {
  trial.time += dt;
  const rules = RULES[trial.kind];
  rules.update?.(trial);
  /** @type {TrialEvent[]} */
  const events = [];
  if (!rng || trial.time < 0) return events;
  for (const p of trial.players) {
    if (!p.bot || p.doneAt !== null) continue;
    for (const a of rules.bot(trial, p, p.bot, rng)) events.push(...record(trial, p, rules.act(trial, p, a, true), a.t));
  }
  return events;
}

/**
 * Score a player's action and report it.
 * @param {Trial} trial
 * @param {TrialPlayer} p
 * @param {TrialResult} result
 * @param {number} t
 * @returns {TrialEvent[]}
 */
function record(trial, p, result, t) {
  if (!result) return [];
  const score = Math.min(trial.goal, RULES[trial.kind].score(p.state));
  if (score > p.score) {
    p.score = score;
    p.scoredAt = t;
  }
  /** @type {TrialEvent[]} */
  const events = [{ type: /** @type {TrialEvent["type"]} */ (`trial-${result}`), crab: p.id }];
  if (p.doneAt === null && p.score >= trial.goal) {
    p.doneAt = t;
    events.push({ type: 'trial-done', crab: p.id });
  }
  return events;
}

/**
 * Over when every player but one reached the goal (the last one is last anyway), or at maxTime.
 * @param {Trial} trial
 */
export function isTrialOver(trial) {
  const done = trial.players.filter((p) => p.doneAt !== null).length;
  return trial.time >= TRIALS.maxTime || done >= Math.max(1, trial.players.length - 1);
}

/**
 * Crab ids from first to last: those who finished, in finish order; then the rest by score
 * (higher first) and by who got there first.
 * @param {Trial} trial
 * @returns {number[]}
 */
export function trialRanking(trial) {
  const order = new Map(trial.players.map((p, i) => [p.id, i]));
  return [...trial.players]
    .sort((a, b) => {
      if (a.doneAt !== null || b.doneAt !== null) {
        if (a.doneAt === null) return 1;
        if (b.doneAt === null) return -1;
        if (a.doneAt !== b.doneAt) return a.doneAt - b.doneAt;
      }
      return b.score - a.score || a.scoredAt - b.scoredAt || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0);
    })
    .map((p) => p.id);
}

/** Trial times go with milliseconds: more digits only make messages longer. @param {number} t */
const toMs = (t) => Math.round(t * 1000) / 1000;

/**
 * Host: everyone's progress for guests: [id, score, scoredAt, doneAt or -1] per player, and the
 * trial's shared state if it has one.
 * @param {Trial} trial
 */
export function trialProgress(trial) {
  return {
    p: trial.players.map((p) => [p.id, p.score, toMs(p.scoredAt), p.doneAt === null ? -1 : toMs(p.doneAt)]),
    s: RULES[trial.kind].sharedOut?.(trial) ?? null
  };
}

/**
 * Guests: take the host's progress. Scores only grow, so a guest's own action that the host has
 * not counted yet is kept. Malformed entries are skipped. Returns a point event for each player
 * whose score grew (trials that do not predict: the guest hears its own catches this way).
 * @param {Trial} trial
 * @param {any} progress
 * @returns {TrialEvent[]}
 */
export function applyTrialProgress(trial, progress) {
  /** @type {TrialEvent[]} */
  const events = [];
  if (!Array.isArray(progress?.p)) return events;
  for (const entry of progress.p) {
    if (!Array.isArray(entry)) continue;
    const [id, score, scoredAt, doneAt] = entry.map(Number);
    const p = trialPlayer(trial, id);
    if (!p || !Number.isFinite(score) || !Number.isFinite(scoredAt)) continue;
    if (score > p.score) {
      p.score = Math.min(score, trial.goal);
      p.scoredAt = scoredAt;
      events.push({ type: 'trial-hit', crab: p.id });
    }
    if (Number.isFinite(doneAt) && doneAt >= 0 && p.doneAt === null) {
      p.doneAt = doneAt;
      events.push({ type: 'trial-done', crab: p.id });
    }
  }
  if (progress.s !== null && progress.s !== undefined) RULES[trial.kind].sharedIn?.(trial, progress.s);
  return events;
}

/**
 * Pointers of the players, for trials that show them: [id, x, y] each (host -> guests).
 * @param {Trial} trial
 * @returns {[number, number, number][]}
 */
export const trialCursors = (trial) => trial.players.flatMap((p) => (p.cursor ? [/** @type {[number, number, number]} */ ([p.id, Math.round(p.cursor.x), Math.round(p.cursor.y)])] : []));

/**
 * Take pointers from the network (malformed entries are skipped; `selfId` keeps its own).
 * @param {Trial} trial
 * @param {any} list
 * @param {number} selfId
 */
export function applyTrialCursors(trial, list, selfId) {
  if (!Array.isArray(list)) return;
  for (const entry of list) {
    if (!Array.isArray(entry)) continue;
    const [id, x, y] = entry.map(Number);
    const p = id === selfId ? null : trialPlayer(trial, id);
    if (p && Number.isFinite(x) && Number.isFinite(y)) p.cursor = { x, y };
  }
}
