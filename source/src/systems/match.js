// The match cycle: Phase A combat for ROUNDS.combatTime seconds, then a Phase B trial (the combat
// is paused), then the trial ranking on screen, then combat again, until one crab is left.
// Phase C (the card pick, in ranking order) will go between the ranking and the next combat.
// Pure logic: the machine that runs the match calls stepMatch; online guests only follow it.

import { MATCH, ROUNDS } from '../config.js';
import { TRIAL_KINDS, cleanTrialKinds, createTrial, isTrialOver, stepTrial, trialPlayer, trialRanking, trialRules } from './trial.js';
import { createWorld, isOver, stepWorld } from './world.js';

/** @typedef {'combat' | 'trial' | 'ranking'} Phase */
/** @typedef {{type: 'phase', phase: Phase}} PhaseEvent */

/**
 * @param {import('./lineup.js').Entry[]} lineup
 * @param {string[]} [kinds] Trials this match plays (the room admin's choice); none: combat only.
 */
export function createMatch(lineup, kinds = TRIAL_KINDS) {
  return {
    world: createWorld(lineup),
    kinds: cleanTrialKinds(kinds),
    /** @type {string | null} The last trial played (the next one is another, if there is a choice). */
    lastKind: null,
    /** @type {(import('./bot.js').BotLevel | null)[]} Bot difficulty of each crab id, null for people. */
    levels: lineup.map((e) => (e.bot ? e.level ?? /** @type {import('./bot.js').BotLevel} */ (MATCH.botLevel) : null)),
    /** @type {Phase} */
    phase: 'combat',
    clock: 0, // seconds in the current phase
    /** @type {import('./trial.js').Trial | null} The trial being played or ranked. */
    trial: null,
    /** @type {number[]} Crab ids of the last trial, first to last (Phase C pick order). */
    ranking: []
  };
}

/** @typedef {ReturnType<typeof createMatch>} Match */

/**
 * One step of the match on the machine that runs it. Intents only count during combat.
 * @param {Match} match
 * @param {Map<number, import('../entities/crab.js').Intent>} intents
 * @param {number} dt
 * @param {import('../core/rng.js').Rng} rng
 * @returns {(import('../entities/crab.js').GameEvent | import('./trial.js').TrialEvent | PhaseEvent)[]}
 */
export function stepMatch(match, intents, dt, rng) {
  /** @type {(import('../entities/crab.js').GameEvent | import('./trial.js').TrialEvent | PhaseEvent)[]} */
  const events = [];
  match.clock += dt;
  if (match.phase === 'combat') {
    events.push(...stepWorld(match.world, intents, dt, rng));
    if (match.kinds.length && match.clock >= ROUNDS.combatTime && !isOver(match.world)) {
      startTrial(match, nextTrialKind(match, rng), rng.int(0, 2 ** 31 - 1));
      events.push({ type: 'phase', phase: 'trial' });
    }
  } else if (match.phase === 'trial' && match.trial) {
    events.push(...stepTrial(match.trial, dt, rng));
    if (isTrialOver(match.trial)) {
      endTrial(match, trialRanking(match.trial));
      events.push({ type: 'phase', phase: 'ranking' });
    }
  } else if (match.phase === 'ranking' && match.clock >= ROUNDS.rankingTime) {
    resumeCombat(match);
    events.push({ type: 'phase', phase: 'combat' });
  }
  return events;
}

/**
 * Guests: the clocks move on between the host's messages (combat time left, the trial's swing).
 * @param {Match} match
 * @param {number} dt
 */
export function followMatch(match, dt) {
  match.clock += dt;
  if (match.phase === 'trial' && match.trial) stepTrial(match.trial, dt, null);
}

/**
 * The crabs that play the next trial: every living one.
 * @param {Match} match
 */
export const trialEntrants = (match) => match.world.crabs.filter((c) => c.alive).map((c) => ({ id: c.id, bot: match.levels[c.id] ?? null }));

/**
 * A random trial of the match, not the same as the last one when there is a choice.
 * @param {Match} match
 * @param {import('../core/rng.js').Rng} rng
 */
export function nextTrialKind(match, rng) {
  const choice = match.kinds.length > 1 ? match.kinds.filter((k) => k !== match.lastKind) : match.kinds;
  return rng.pick(choice);
}

/**
 * Pause the combat and start a trial.
 * @param {Match} match
 * @param {string} kind
 * @param {number} seed Shared by every machine (boards, sequences, swimming krill).
 * @param {{id: number, bot: import('./bot.js').BotLevel | null}[]} [entrants]
 */
export function startTrial(match, kind, seed, entrants = trialEntrants(match)) {
  match.trial = createTrial(kind, entrants, seed);
  match.lastKind = kind;
  match.phase = 'trial';
  match.clock = 0;
}

/**
 * The trial is over: show its ranking.
 * @param {Match} match
 * @param {number[]} ranking Crab ids, first to last.
 */
export function endTrial(match, ranking) {
  match.ranking = ranking;
  match.phase = 'ranking';
  match.clock = 0;
}

/** @param {Match} match */
export function resumeCombat(match) {
  match.trial = null;
  match.phase = 'combat';
  match.clock = 0;
}

/**
 * Seconds of combat left before the next trial (Infinity when the match has no trials).
 * @param {Match} match
 */
export const combatTimeLeft = (match) => (!match.kinds.length ? Infinity : match.phase === 'combat' ? Math.max(0, ROUNDS.combatTime - match.clock) : 0);

/**
 * Phase summary for automated checks (window.__game.state).
 * @param {Match} match
 * @param {number} selfId The local player: what they see of the trial (its rules' peek).
 */
export function matchSummary(match, selfId) {
  const trial = match.trial;
  const me = trial && trialPlayer(trial, selfId);
  return {
    phase: match.phase,
    kinds: match.kinds,
    nextTrial: match.kinds.length ? Number(combatTimeLeft(match).toFixed(2)) : null,
    ranking: match.ranking,
    trial: trial && {
      kind: trial.kind,
      time: Number(trial.time.toFixed(2)),
      players: trial.players.map((p) => ({ id: p.id, score: p.score, done: p.doneAt !== null })),
      seed: trial.seed,
      me: me ? (trialRules(trial.kind).peek?.(trial, me) ?? null) : null
    }
  };
}
