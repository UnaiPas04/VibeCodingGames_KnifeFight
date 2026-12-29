// Phase C, the card pick: one or more cards per player are dealt, players pick one at a time in the
// last trial's ranking order (one round per card each) and the last pick is the card nobody took. Cards change the
// crabs' stats (CARDS in config.js). Pure logic: the machine that runs the match deals, times the
// turns and picks for bots; online guests only follow the host's picks.

import { CARDS, CRAB } from '../config.js';
import { healCrab } from '../entities/crab.js';
import { CARD_PILES, fullPile } from './card-piles.js';

/** @typedef {keyof typeof CARDS.kinds} CardKind */
/** @typedef {keyof typeof CARDS.groups} CardGroup */
/** @typedef {{kind: CardKind, count: number}} Card  count: items on the card (3 red knives: +30% damage). */
/** @typedef {{type: 'card-pick', crab: number, card: number, group: CardGroup}} CardEvent */

/** Every card kind, in the config order. */
export const CARD_KINDS = /** @type {CardKind[]} */ (Object.keys(CARDS.kinds));

/** @param {CardKind} kind */
export const cardGroup = (kind) => /** @type {CardGroup} */ (CARDS.kinds[kind].group);

/**
 * What a card does, as one number for its text: a percentage (+30% damage) or, for the chains,
 * seconds.
 * @param {Card} card
 */
export function cardValue(card) {
  const per = CARDS.kinds[card.kind].per;
  return card.kind === 'chains' ? per : Math.round(per * card.count * 100);
}

/**
 * Is this a card that exists (a known kind, with an allowed number of items)? For network input.
 * @param {any} card
 * @returns {card is Card}
 */
export function isCard(card) {
  if (typeof card?.kind !== 'string' || !Object.hasOwn(CARDS.kinds, card.kind)) return false;
  const { min, max } = CARDS.kinds[/** @type {CardKind} */ (card.kind)];
  return Number.isInteger(card.count) && card.count >= min && card.count <= max;
}

/**
 * The piles of a match, one per group. They start empty: each one is filled and shuffled when a
 * card is needed from it.
 * @param {import('./card-piles.js').PileSetup} [setup]
 */
export function createPiles(setup = CARD_PILES) {
  /** @type {Record<string, Card[]>} Cards left in each pile; the top one is the last. */
  const left = Object.fromEntries(Object.keys(setup.groups).map((group) => [group, []]));
  return { setup, left };
}

/** @typedef {ReturnType<typeof createPiles>} Piles */

/** The group whose pile gives the next card. @param {Record<string, number>} chances They add up to 100. @param {import('../core/rng.js').Rng} rng */
function pickGroup(chances, rng) {
  const groups = Object.keys(chances).filter((g) => chances[g] > 0);
  let roll = rng.next() * 100;
  return groups.find((g) => (roll -= chances[g]) < 0) ?? groups[groups.length - 1];
}

/**
 * Deal n cards. Each one comes from the top of a pile, chosen at random by its chance, and is gone
 * from it (the piles last the whole match); a pile that runs out is filled and shuffled again.
 * @param {number} n
 * @param {import('../core/rng.js').Rng} rng
 * @param {Piles} [piles] Changed: they lose the cards dealt. Without them, new ones.
 * @returns {Card[]}
 */
export function dealCards(n, rng, piles = createPiles()) {
  return Array.from({ length: n }, () => {
    const group = pickGroup(piles.setup.groups, rng);
    if (!piles.left[group].length) piles.left[group] = rng.shuffle(/** @type {Card[]} */ (fullPile(piles.setup, group)));
    return /** @type {Card} */ (piles.left[group].pop());
  });
}

/**
 * Cards per player from the network or storage: one of CARDS.perPlayerOptions, else the default.
 * @param {unknown} value
 */
export const cleanCardsPerPlayer = (value) => (CARDS.perPlayerOptions.includes(Number(value)) ? Number(value) : CARDS.perPlayer);

/**
 * Who picks each card: everyone in ranking order, once per card each.
 * @param {number[]} ranking Crab ids.
 * @param {number} perPlayer
 */
export const pickOrder = (ranking, perPlayer) => Array.from({ length: perPlayer }, () => ranking).flat();

/**
 * Is this a pick order that pickOrder can give? For network input.
 * @param {number[]} order
 */
export function isPickOrder(order) {
  const ranking = [...new Set(order)];
  const perPlayer = order.length / ranking.length;
  return CARDS.perPlayerOptions.includes(perPlayer) && pickOrder(ranking, perPlayer).every((id, i) => id === order[i]);
}

/**
 * A card pick in progress.
 * @param {Card[]} cards
 * @param {number[]} order Crab ids, in pick order (see pickOrder): one per card.
 */
export function createDeal(cards, order) {
  return {
    cards,
    order,
    /** @type {(number | null)[]} Who took each card (a crab id), null while free. */
    takenBy: cards.map(() => null),
    /** @type {number[]} Indexes of the taken cards, first taken first. */
    taken: [],
    turn: 0, // index in order of the crab picking now (order.length: every card is taken)
    clock: 0, // seconds since the current turn started (once done: since the last pick; below 0: the cards are still turning over)
    /** @type {number | null} Host: how long the bot picking now waits (drawn when its turn starts). */
    wait: null
  };
}

/** @typedef {ReturnType<typeof createDeal>} Deal */

/**
 * Seconds from the start of the pick until its n cards have turned face up (CARDS.flip).
 * @param {number} n
 */
export const revealTime = (n) => CARDS.flip.start + CARDS.flip.gap * Math.max(0, n - 1) + CARDS.flip.time;

/** Seconds from the start of the pick until card i starts to turn. @param {number} i */
export const flipStart = (i) => CARDS.flip.start + CARDS.flip.gap * i;

/**
 * How card i looks while the cards turn over.
 * @param {number} i
 * @param {number} t Seconds since the pick started.
 * @returns {{up: boolean, width: number}} Face up?, and its width now (1: flat, 0: seen from the side).
 */
export function cardFlip(i, t) {
  const k = Math.min(Math.max((t - flipStart(i)) / CARDS.flip.time, 0), 1);
  return { up: k >= 0.5, width: Math.abs(Math.cos(k * Math.PI)) };
}

/** Are all the cards face up? Until then the first turn's clock is below 0 and people cannot pick. @param {Deal} deal */
export const isRevealed = (deal) => deal.turn > 0 || deal.clock >= 0;

/** The crab picking now, or null when every card is taken. @param {Deal} deal */
export const cardTurn = (deal) => (deal.turn < deal.order.length ? deal.order[deal.turn] : null);

/** @param {Deal} deal */
export const isDealDone = (deal) => cardTurn(deal) === null;

/** Indexes of the cards nobody took yet. @param {Deal} deal */
export const freeCards = (deal) => deal.takenBy.flatMap((by, i) => (by === null ? [i] : []));

/** The free cards a bot picks from: no punishments while there is anything else. @param {Deal} deal */
export function botChoices(deal) {
  const free = freeCards(deal);
  const good = free.filter((i) => cardGroup(deal.cards[i].kind) !== 'punishment');
  return good.length > 0 ? good : free;
}

/** The players, first to last in the ranking. @param {Deal} deal */
export const dealPlayers = (deal) => [...new Set(deal.order)];

/** The cards this crab took so far, first to last. @param {Deal} deal @param {number} crab */
export const cardsOf = (deal, crab) => deal.taken.filter((i) => deal.takenBy[i] === crab).map((i) => deal.cards[i]);

/** Does this crab have picks left? @param {Deal} deal @param {number} crab */
export const hasPicksLeft = (deal, crab) => deal.order.includes(crab, deal.turn);

/**
 * A crab takes a card, if it is its turn and the card is free; when one card is left, the last
 * crab in the order gets it at once. Invalid picks do nothing (a late click, or a guest's pick already taken).
 * @param {Deal} deal
 * @param {number} crab
 * @param {number} card Index in deal.cards.
 * @returns {CardEvent[]} One per card taken (two when the last one is given out).
 */
export function pickCard(deal, crab, card) {
  if (cardTurn(deal) !== crab || !Number.isInteger(card) || deal.takenBy[card] !== null) return [];
  /** @type {CardEvent[]} */
  const events = [take(deal, crab, card)];
  const free = freeCards(deal);
  const last = cardTurn(deal);
  if (free.length === 1 && last !== null) events.push(take(deal, last, free[0]));
  return events;
}

/** @param {Deal} deal @param {number} crab @param {number} card @returns {CardEvent} */
function take(deal, crab, card) {
  deal.takenBy[card] = crab;
  deal.taken.push(card);
  deal.turn++;
  deal.clock = 0;
  deal.wait = null;
  return { type: 'card-pick', crab, card, group: cardGroup(deal.cards[card].kind) };
}

/**
 * Time moves on. On the machine that runs the match (rng given), a bot picks one of its botChoices
 * at random after a short wait, and a person who takes longer than CARDS.pickTime gets a random one.
 * @param {Deal} deal
 * @param {number} dt
 * @param {import('../core/rng.js').Rng | null} rng Null on guests: they only follow the host.
 * @param {(crab: number) => boolean} isBot
 * @returns {CardEvent[]}
 */
export function stepDeal(deal, dt, rng, isBot) {
  deal.clock += dt;
  const crab = cardTurn(deal);
  if (!rng || crab === null) return [];
  const bot = isBot(crab);
  const limit = bot ? (deal.wait ??= rng.range(CARDS.botWaitMin, CARDS.botWaitMax)) : CARDS.pickTime;
  return deal.clock >= limit ? pickCard(deal, crab, rng.pick(bot ? botChoices(deal) : freeCards(deal))) : [];
}

/** Seconds the crab picking now has left (0 once every card is taken). @param {Deal} deal */
export const turnTimeLeft = (deal) => (isDealDone(deal) ? 0 : Math.min(CARDS.pickTime, Math.max(0, CARDS.pickTime - deal.clock)));

/** Share of the pick time the crab picking now has left, from 1 to 0 (the time bar). @param {Deal} deal */
export const turnShare = (deal) => turnTimeLeft(deal) / CARDS.pickTime;

/**
 * The number of the final countdown of a turn (3, 2, 1), or null before CARDS.urgentTime.
 * It stays at 1 when the time is over (online guests wait for the host's random pick).
 * @param {Deal} deal
 */
export function turnCountdown(deal) {
  const left = turnTimeLeft(deal);
  return isDealDone(deal) || left > CARDS.urgentTime ? null : Math.max(1, Math.ceil(left));
}

/**
 * What a card does to the crab that takes it.
 * @param {import('../entities/crab.js').Crab} c
 * @param {Card} card
 */
export function applyCard(c, card) {
  const per = CARDS.kinds[card.kind].per;
  const amount = per * card.count;
  c.cards++;
  switch (card.kind) {
    case 'anchor':
      c.stats.steady = true;
      break;
    case 'target':
      c.stats.weakness = per;
      break;
    case 'rotten-krill':
      if (c.alive) c.hp = Math.max(1, c.hp - c.maxHp * amount); // a punishment, never a death
      break;
    case 'chains':
      c.chains = per;
      break;
    case 'green-krill':
      healCrab(c, c.maxHp * amount);
      break;
    case 'golden-krill':
      c.maxHp += CRAB.maxHp * amount;
      healCrab(c, CRAB.maxHp * amount);
      break;
    case 'bubble':
      c.stats.bubble = true;
      break;
    case 'red-knife':
      c.stats.damageMul += amount;
      break;
    case 'red-claw':
      c.stats.reloadMul += amount;
      break;
    case 'cyan-knife':
      c.stats.knifeScale += amount;
      break;
    case 'golden-claw':
      c.stats.speedMul += amount;
      break;
    case 'green-knife':
      c.stats.lifesteal += amount;
      break;
  }
}

/**
 * The round is over (the next trial starts): one-round cards (anchor, bubble, chains, target) wear off.
 * @param {import('../entities/crab.js').Crab} c
 */
export function endRoundCards(c) {
  c.stats.bubble = false;
  c.stats.steady = false;
  c.stats.weakness = 0;
  c.chains = 0;
}
