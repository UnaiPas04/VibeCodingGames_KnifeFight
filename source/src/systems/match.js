// The match cycle: Phase A combat for the room's combat time (ROUNDS), then a Phase B trial (the combat
// is paused), the trial ranking on screen, the Phase C card pick in ranking order, then combat
// again with the new effects, until one crab is left.
// Pure logic: the machine that runs the match calls stepMatch; online guests only follow it.

import { CARDS, MATCH, ROUNDS, URCHINS } from '../config.js';
import { applyCard, cardTurn, cleanCardsPerPlayer, createDeal, createPiles, dealCards, endRoundCards, isDealDone, pickCard, pickOrder, revealTime, stepDeal } from './cards.js';
import { TRIAL_KINDS, cleanTrialKinds, createTrial, isTrialOver, stepTrial, trialPlayer, trialRanking, trialRules } from './trial.js';
import { createStats, recordStats, startStatsRound } from './stats.js';
import { cleanUrchinRound, cleanUrchinsOn } from './urchins.js';
import { createWorld, isOver, stepWorld } from './world.js';

/** @typedef {'combat' | 'trial' | 'ranking' | 'cards'} Phase */
/** @typedef {{type: 'phase', phase: Phase}} PhaseEvent */

/**
 * A combat length from the network or storage: one of ROUNDS.combatTimes, else the default.
 * @param {unknown} value
 */
export const cleanCombatTime = (value) => (ROUNDS.combatTimes.includes(Number(value)) ? Number(value) : ROUNDS.combatTime);

/**
 * World seconds the sea urchins start coming at. The world's clock only runs in combat, so a round
 * starts every combatTime (also in a match without trials, which is one long combat).
 * @param {boolean} on @param {number} round @param {number} combatTime
 */
const urchinsFrom = (on, round, combatTime) => (on ? (round - 1) * combatTime : Infinity);

/**
 * @param {import('./lineup.js').Entry[]} lineup
 * @param {string[]} [kinds] Trials this match plays (the room admin's choice); none: combat only.
 * @param {unknown} [combatTime] Seconds of combat before each trial (the room admin's choice).
 * @param {unknown} [cardsPerPlayer] Cards each player picks after a trial (the room admin's choice).
 * @param {unknown} [urchinsOn] Whether sea urchins come in the combat (the room admin's choice).
 * @param {unknown} [urchinRound] Combat round they start coming in (the room admin's choice).
 */
export function createMatch(lineup, kinds = TRIAL_KINDS, combatTime = ROUNDS.combatTime, cardsPerPlayer = CARDS.perPlayer, urchinsOn = true, urchinRound = URCHINS.fromRound) {
  return {
    world: createWorld(lineup, urchinsFrom(cleanUrchinsOn(urchinsOn), cleanUrchinRound(urchinRound), cleanCombatTime(combatTime))),
    kinds: cleanTrialKinds(kinds),
    combatTime: cleanCombatTime(combatTime),
    cardsPerPlayer: cleanCardsPerPlayer(cardsPerPlayer),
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
    ranking: [],
    /** @type {import('./cards.js').Deal | null} The card pick in progress (Phase C). */
    deal: null,
    /** The piles the cards come from, on the machine that runs the match (guests get the cards dealt). */
    piles: createPiles(),
    /** What each crab did in each round, on the machine that runs the match (guests get it with the results). */
    stats: createStats(lineup.length)
  };
}

/** @typedef {ReturnType<typeof createMatch>} Match */

/**
 * One step of the match on the machine that runs it. Intents only count during combat.
 * @param {Match} match
 * @param {Map<number, import('../entities/crab.js').Intent>} intents
 * @param {number} dt
 * @param {import('../core/rng.js').Rng} rng
 * @returns {MatchEvent[]}
 */
export function stepMatch(match, intents, dt, rng) {
  /** @type {MatchEvent[]} */
  const events = [];
  match.clock += dt;
  if (match.phase === 'combat') {
    // Without trials the combat never stops: its rounds go by the clock.
    if (!match.kinds.length && match.clock >= match.stats.rounds.length * match.combatTime) startStatsRound(match.stats);
    const happened = stepWorld(match.world, intents, dt, rng);
    recordStats(match.stats, happened);
    events.push(...happened);
    if (match.kinds.length && match.clock >= match.combatTime && !isOver(match.world)) {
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
    const order = pickOrder(match.ranking, match.cardsPerPlayer);
    startCards(match, dealCards(order.length, rng, match.piles), order);
    events.push({ type: 'phase', phase: 'cards' });
  } else if (match.phase === 'cards' && match.deal) {
    events.push(...takeCards(match, stepDeal(match.deal, dt, rng, (id) => match.levels[id] != null)));
    if (isDealDone(match.deal) && match.deal.clock >= CARDS.doneTime) {
      resumeCombat(match);
      events.push({ type: 'phase', phase: 'combat' });
    }
  }
  return events;
}

/** @typedef {import('../entities/crab.js').GameEvent | import('./trial.js').TrialEvent | import('./cards.js').CardEvent | PhaseEvent} MatchEvent */

/**
 * Apply the cards just taken to their crabs.
 * @param {Match} match
 * @param {import('./cards.js').CardEvent[]} events
 */
function takeCards(match, events) {
  for (const e of events) {
    const crab = match.world.crabs[e.crab];
    if (crab && match.deal) applyCard(crab, match.deal.cards[e.card]);
  }
  return events;
}

/**
 * A crab picks a card (its own click, or the host's pick on a guest). Invalid picks do nothing.
 * @param {Match} match
 * @param {number} crab
 * @param {number} card Index in the deal.
 */
export const pickMatchCard = (match, crab, card) => (match.phase === 'cards' && match.deal ? takeCards(match, pickCard(match.deal, crab, card)) : []);

/**
 * Guests: the clocks move on between the host's messages (combat time left, the trial's swing).
 * @param {Match} match
 * @param {number} dt
 */
export function followMatch(match, dt) {
  match.clock += dt;
  if (match.phase === 'trial' && match.trial) stepTrial(match.trial, dt, null);
  if (match.phase === 'cards' && match.deal) stepDeal(match.deal, dt, null, () => false);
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
  for (const c of match.world.crabs) endRoundCards(c); // the round is over: one-round cards wear off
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

/**
 * Deal the cards, face down: they turn over, then players pick in this order.
 * @param {Match} match
 * @param {import('./cards.js').Card[]} cards
 * @param {number[]} order Crab ids, one per card (see pickOrder in systems/cards.js).
 */
export function startCards(match, cards, order) {
  match.deal = createDeal(cards, order);
  match.deal.clock = -revealTime(cards.length); // the first turn starts once every card is face up
  match.trial = null;
  match.phase = 'cards';
  match.clock = 0;
}

/** @param {Match} match */
export function resumeCombat(match) {
  match.trial = null;
  match.deal = null;
  match.phase = 'combat';
  match.clock = 0;
  startStatsRound(match.stats);
}

/**
 * Seconds of combat left before the next trial (Infinity when the match has no trials).
 * @param {Match} match
 */
export const combatTimeLeft = (match) => (!match.kinds.length ? Infinity : match.phase === 'combat' ? Math.max(0, match.combatTime - match.clock) : 0);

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
    },
    deal: match.deal && { cards: match.deal.cards, takenBy: match.deal.takenBy, turn: cardTurn(match.deal) }
  };
}
