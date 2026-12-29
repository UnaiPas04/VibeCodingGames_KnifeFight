// Phase C: dealing, pick order, timeouts, what each card does, one-round cards and the network sync.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CARDS, CRAB, CRAB_COLORS, MATCH } from '../source/src/config.js';
import { createRng } from '../source/src/core/rng.js';
import { createCrab, damageCrab, idleIntent, knifeLength, pushCrab, stunCrab, updateCrab } from '../source/src/entities/crab.js';
import { applyPhaseMessage, phaseMessage } from '../source/src/net/match-sync.js';
import { decodeSnapshot, encodeSnapshot } from '../source/src/net/snapshot.js';
import {
  CARD_KINDS,
  applyCard,
  cardFlip,
  cardGroup,
  cardsOf,
  cardTurn,
  cardValue,
  cleanCardsPerPlayer,
  createDeal,
  createPiles,
  dealCards,
  endRoundCards,
  freeCards,
  hasPicksLeft,
  isCard,
  isDealDone,
  isPickOrder,
  isRevealed,
  pickCard,
  pickOrder,
  revealTime,
  stepDeal,
  turnCountdown,
  turnShare,
  turnTimeLeft
} from '../source/src/systems/cards.js';
import { CARD_PILES, countsOf, formatPiles, fullPile, normalizePiles } from '../source/src/systems/card-piles.js';
import { createMatch, endTrial, followMatch, pickMatchCard, startCards, startTrial, stepMatch } from '../source/src/systems/match.js';

const DT = 1 / 60;
/** Piles of these tests: every card is there. The game's own are data that changes with every retune (npm run cards). @param {number} [copies] Of each card. */
const somePiles = (copies = 1) =>
  normalizePiles({
    groups: { food: 50, punishment: 20, upgrade: 30 },
    copies: Object.fromEntries(CARD_KINDS.map((k) => [k, Object.fromEntries(countsOf(k).map((n) => [n, copies]))]))
  });
const key = (/** @type {{kind: string, count: number}} */ c) => `${c.kind}:${c.count}`;
const crab = () => createCrab({ id: 0, color: '#fff', x: 0, y: 0 });
/** @param {number} humans @param {number} bots */
const lineup = (humans, bots) => [
  ...Array.from({ length: humans }, (_, i) => ({ id: `p${i}`, name: `P${i}`, color: CRAB_COLORS[i], bot: false })),
  ...Array.from({ length: bots }, (_, i) => ({ id: `bot-${i}`, name: `Bot ${i}`, color: '#888888', bot: true, level: /** @type {const} */ ('normal') }))
];

test('cards: a deal has one card per player, with any number of items', () => {
  const rng = createRng(3);
  const counts = new Set();
  const piles = createPiles(somePiles());
  for (let i = 0; i < 100; i++) {
    const cards = dealCards(MATCH.maxCrabs, rng, piles);
    assert.equal(cards.length, MATCH.maxCrabs, 'a full room');
    assert.ok(cards.every(isCard));
    for (const c of cards) counts.add(key(c));
  }
  const all = CARD_KINDS.reduce((n, k) => n + CARDS.kinds[k].max - CARDS.kinds[k].min + 1, 0);
  assert.equal(counts.size, all, 'every number of items shows up');
});

test('cards: each card comes from a pile chosen by its chance', () => {
  const rng = createRng(9);
  const piles = createPiles(somePiles());
  /** @type {Record<string, number>} */
  const seen = { food: 0, punishment: 0, upgrade: 0 };
  const N = 20000;
  for (const c of dealCards(N, rng, piles)) seen[cardGroup(c.kind)]++;
  for (const [group, chance] of Object.entries(piles.setup.groups)) assert.ok(Math.abs(seen[group] / N - chance / 100) < 0.015, `${group}: ${seen[group] / N}`);
});

test('cards: players pick in order; the last one gets the card left; invalid picks do nothing', () => {
  const deal = createDeal(dealCards(3, createRng(2)), [5, 2, 7]);
  assert.equal(cardTurn(deal), 5);
  assert.deepEqual(pickCard(deal, 2, 0), [], 'not its turn');
  assert.deepEqual(pickCard(deal, 5, 9), [], 'no such card');
  assert.equal(pickCard(deal, 5, 1).length, 1);
  assert.deepEqual(pickCard(deal, 2, 1), [], 'already taken');
  const events = pickCard(deal, 2, 2);
  assert.deepEqual(
    events.map((e) => [e.crab, e.card]),
    [
      [2, 2],
      [7, 0]
    ],
    'the last crab gets the card nobody took'
  );
  assert.ok(isDealDone(deal));
  assert.deepEqual(freeCards(deal), []);
  assert.deepEqual(cardsOf(deal, 7), [deal.cards[0]]);
  assert.deepEqual(pickCard(deal, 7, 0), []);
});

test('cards: bots take a punishment only when nothing else is left', () => {
  /** @type {import('../source/src/systems/cards.js').CardKind[]} */
  const kinds = ['chains', 'target', 'green-krill', 'rotten-krill', 'red-knife'];
  for (let seed = 0; seed < 40; seed++) {
    const deal = createDeal(kinds.map((kind) => ({ kind, count: 1 })), [0, 1, 2, 3, 4]);
    const rng = createRng(seed);
    while (!isDealDone(deal)) stepDeal(deal, DT, rng, () => true);
    assert.deepEqual(deal.taken.slice(0, 2).sort(), [2, 4], `seed ${seed}`);
  }
});

test('cards: bots pick after a short wait; people get a random card after CARDS.pickTime', () => {
  const deal = createDeal(dealCards(3, createRng(4)), [0, 1, 2]);
  const rng = createRng(5);
  const isBot = (/** @type {number} */ id) => id === 1;
  let t = 0;
  while (cardTurn(deal) === 0) {
    stepDeal(deal, DT, rng, isBot);
    t += DT;
  }
  assert.ok(Math.abs(t - CARDS.pickTime) < DT * 1.5, 'the person timed out');
  t = 0;
  while (cardTurn(deal) === 1) {
    stepDeal(deal, DT, rng, isBot);
    t += DT;
  }
  assert.ok(t >= CARDS.botWaitMin - DT && t <= CARDS.botWaitMax + DT, `bot waited ${t}`);
  assert.ok(isDealDone(deal), 'the last one got the card left');
  assert.equal(turnTimeLeft(deal), 0);
  // Guests (no rng) never pick for anyone.
  const guest = createDeal(dealCards(2, createRng(4)), [0, 1]);
  for (let i = 0; i < 2000; i++) stepDeal(guest, DT, null, () => true);
  assert.equal(cardTurn(guest), 0);
});

test('cards: they start face down and turn over one after another; the first turn starts after that, with its full time', () => {
  const n = 4;
  for (let i = 0; i < n; i++) {
    assert.equal(cardFlip(i, 0).up, false);
    assert.deepEqual(cardFlip(i, revealTime(n)), { up: true, width: 1 });
  }
  const upAt = (/** @type {number} */ i) => {
    let t = 0;
    while (!cardFlip(i, t).up) t += DT / 4;
    return t;
  };
  for (let i = 1; i < n; i++) assert.ok(upAt(i) > upAt(i - 1), 'in order');

  const match = createMatch(lineup(1, 3), ['aim']);
  startCards(match, dealCards(n, createRng(1)), [1, 0, 2, 3]); // a bot picks first
  const deal = /** @type {import('../source/src/systems/cards.js').Deal} */ (match.deal);
  const rng = createRng(1);
  let t = 0;
  while (!isRevealed(deal)) {
    assert.equal(turnTimeLeft(deal), CARDS.pickTime, 'the time to pick waits');
    stepMatch(match, new Map(), DT, rng);
    t += DT;
  }
  assert.ok(Math.abs(t - revealTime(n)) < DT * 1.5);
  assert.equal(cardTurn(deal), 1, 'nobody picked a hidden card');
});

test('cards: what each card does', () => {
  const per = (/** @type {keyof typeof CARDS.kinds} */ k) => CARDS.kinds[k].per;
  let c = crab();
  c.hp = 50;
  applyCard(c, { kind: 'green-krill', count: 3 });
  assert.equal(c.hp, 50 + c.maxHp * per('green-krill') * 3);
  applyCard(c, { kind: 'rotten-krill', count: 3 });
  assert.ok(Math.abs(c.hp - (50 + c.maxHp * 3 * (per('green-krill') - per('rotten-krill')))) < 1e-9);
  c.hp = 5;
  applyCard(c, { kind: 'rotten-krill', count: 3 });
  assert.equal(c.hp, 1, 'rotten krill never kill');
  assert.ok(c.alive);

  c = crab();
  c.hp = 100;
  applyCard(c, { kind: 'golden-krill', count: 1 });
  assert.equal(c.maxHp, CRAB.maxHp * (1 + per('golden-krill')));
  assert.equal(c.hp, 100 + CRAB.maxHp * per('golden-krill'), 'the new health comes filled');

  c = crab();
  applyCard(c, { kind: 'red-knife', count: 2 });
  applyCard(c, { kind: 'red-knife', count: 1 });
  assert.ok(Math.abs(c.stats.damageMul - (1 + per('red-knife') * 3)) < 1e-9, 'upgrades add up');
  const base = knifeLength(c);
  applyCard(c, { kind: 'cyan-knife', count: 2 });
  assert.ok(Math.abs(knifeLength(c) - base * (1 + per('cyan-knife') * 2)) < 1e-9);
  applyCard(c, { kind: 'red-claw', count: 1 });
  applyCard(c, { kind: 'golden-claw', count: 3 });
  applyCard(c, { kind: 'green-knife', count: 2 });
  assert.ok(Math.abs(c.stats.reloadMul - (1 + per('red-claw'))) < 1e-9);
  assert.ok(Math.abs(c.stats.speedMul - (1 + per('golden-claw') * 3)) < 1e-9);
  assert.ok(Math.abs(c.stats.lifesteal - per('green-knife') * 2) < 1e-9);

  c = crab();
  applyCard(c, { kind: 'bubble', count: 1 });
  assert.equal(damageCrab(c, 40), 40 * (1 - per('bubble')));
  endRoundCards(c);
  assert.equal(damageCrab(c, 40), 40, 'the bubble lasts one round');
});

test('cards: an anchored crab is neither pushed nor stunned for one round, but still takes the damage', () => {
  const c = crab();
  applyCard(c, { kind: 'anchor', count: 1 });
  updateCrab(c, { ...idleIntent(), spin: true }, DT, []);
  stunCrab(c, 0.3);
  pushCrab(c, { x: -10, y: 0 }, 40);
  assert.deepEqual([c.stun, c.push], [0, null]);
  assert.ok(c.spinning, 'a stab does not stop its spin');
  assert.equal(damageCrab(c, 40), 40);
  endRoundCards(c);
  stunCrab(c, 0.3);
  pushCrab(c, { x: -10, y: 0 }, 40);
  assert.equal(c.stun, 0.3);
  assert.ok(c.push, 'the anchor lasts one round');
});

test('cards: a crab with the target takes 25% more damage for one round, 62.5% in all with a bubble (0.5 x 1.25)', () => {
  const c = crab();
  applyCard(c, { kind: 'target', count: 1 });
  assert.equal(damageCrab(c, 40), 50);
  applyCard(c, { kind: 'bubble', count: 1 });
  assert.equal(damageCrab(c, 40), 25);
  endRoundCards(c);
  assert.equal(damageCrab(c, 40), 40);
});

test('cards: chained crabs cannot move for the first seconds of combat, but still aim, attack and spin', () => {
  const c = crab();
  applyCard(c, { kind: 'chains', count: 1 });
  const move = { ...idleIntent(), moveX: 1, aim: 1 };
  /** @type {any[]} */
  const events = [];
  updateCrab(c, { ...move, stab: true }, DT, events);
  assert.equal(c.aim, 1, 'still aims');
  assert.deepEqual(events.map((e) => e.kind), ['stab'], 'still attacks');
  while (c.attack) updateCrab(c, move, DT, events);
  updateCrab(c, { ...move, spin: true }, DT, events);
  assert.ok(c.spinning, 'still spins');
  while (c.chains > DT) updateCrab(c, move, DT, events);
  assert.equal(c.x, 0, 'no moving while chained');
  updateCrab(c, move, DT, events);
  updateCrab(c, move, DT, events);
  assert.ok(c.x > 0, 'free again');
  assert.equal(c.chains, 0);
});

test('cards: card values for the texts', () => {
  assert.equal(cardValue({ kind: 'red-knife', count: 3 }), Math.round(CARDS.kinds['red-knife'].per * 300));
  assert.equal(cardValue({ kind: 'chains', count: 1 }), CARDS.kinds.chains.per);
  assert.equal(cardValue({ kind: 'target', count: 1 }), 25);
  assert.ok(!isCard({ kind: 'red-knife', count: 9 }));
  assert.ok(!isCard({ kind: 'constructor', count: 1 }));
  assert.ok(!isCard(null));
});

test('cards: every card kind has its texts in every language', () => {
  for (const code of ['en', 'es']) {
    const dict = JSON.parse(readFileSync(new URL(`../source/src/i18n/locales/${code}.json`, import.meta.url), 'utf8'));
    for (const kind of CARD_KINDS) {
      assert.ok(dict[`card.${kind}.name`], `${code}: card.${kind}.name`);
      assert.ok(dict[`card.${kind}.effect`], `${code}: card.${kind}.effect`);
    }
    for (const group of Object.keys(CARDS.groups)) assert.ok(dict[`card.group.${group}`], `${code}: card.group.${group}`);
  }
});

test('match: the cards take effect; one-round cards wear off when the next trial starts', () => {
  const match = createMatch(lineup(2, 0), ['aim']);
  startCards(
    match,
    [
      { kind: 'bubble', count: 1 },
      { kind: 'red-knife', count: 2 }
    ],
    [1, 0]
  );
  assert.equal(pickMatchCard(match, 0, 0).length, 0, 'not its turn');
  assert.equal(pickMatchCard(match, 1, 0).length, 2, 'the pick and the card left');
  const [a, b] = match.world.crabs;
  assert.ok(Math.abs(a.stats.damageMul - (1 + CARDS.kinds['red-knife'].per * 2)) < 1e-9);
  assert.ok(b.stats.bubble);
  const rng = createRng(1);
  for (let t = 0; t < CARDS.doneTime + DT; t += DT) stepMatch(match, new Map(), DT, rng);
  assert.equal(match.phase, 'combat');
  startTrial(match, 'aim', 1);
  assert.ok(!b.stats.bubble, 'the bubble is gone');
  assert.ok(a.stats.damageMul > 1, 'permanent upgrades stay');
});

test('net: guests follow the host into the card pick and apply the same picks', () => {
  const host = createMatch(lineup(3, 0), ['aim']);
  const guest = createMatch(lineup(3, 0), ['aim']);
  startCards(host, dealCards(3, createRng(7)), [2, 0, 1]);
  assert.equal(applyPhaseMessage(guest, JSON.parse(JSON.stringify(phaseMessage(host)))), true);
  assert.equal(guest.phase, 'cards');
  assert.deepEqual(guest.deal?.cards, host.deal?.cards);
  for (const e of pickMatchCard(host, 2, 1)) pickMatchCard(guest, e.crab, e.card);
  for (const e of pickMatchCard(host, 0, 2)) pickMatchCard(guest, e.crab, e.card); // also forwards the automatic last pick
  assert.deepEqual(guest.deal?.takenBy, host.deal?.takenBy);
  assert.deepEqual(
    guest.world.crabs.map((c) => [c.maxHp, c.stats]),
    host.world.crabs.map((c) => [c.maxHp, c.stats])
  );
  followMatch(guest, 1);
  assert.equal(guest.deal?.clock, 1);

  // Junk is ignored.
  for (const junk of [
    { phase: 'cards', cards: [{ kind: 'nope', count: 1 }], order: [0] },
    { phase: 'cards', cards: [{ kind: 'bubble', count: 1 }], order: [9] },
    { phase: 'cards', cards: [{ kind: 'bubble', count: 1 }], order: [0, 1] },
    { phase: 'cards', cards: Array(3).fill({ kind: 'bubble', count: 1 }), order: [0, 0, 1] }
  ]) {
    assert.equal(applyPhaseMessage(guest, junk), false);
  }
});

test('net: snapshots carry the chains', () => {
  const match = createMatch(lineup(2, 0));
  applyCard(match.world.crabs[1], { kind: 'chains', count: 1 });
  const snap = decodeSnapshot(encodeSnapshot(match.world));
  assert.deepEqual(
    snap.crabs.map((c) => c.chains),
    [0, 1]
  );
});

test('cards: each card lasts what it says: instant (only health), one round, or permanent', () => {
  for (const kind of CARD_KINDS) {
    const c = crab();
    c.hp = 50;
    const state = () => JSON.stringify([c.stats, c.maxHp, c.chains]);
    const before = state();
    applyCard(c, { kind, count: CARDS.kinds[kind].max });
    const during = state();
    endRoundCards(c);
    const after = state();
    const lasts = during === before ? 'instant' : after === before ? 'round' : 'permanent';
    assert.equal(CARDS.kinds[kind].lasts, lasts, kind);
  }
});

test('cards: a card with several items has 2 to 5 of them; the best one is worth what 3 items used to be', () => {
  const several = CARD_KINDS.filter((k) => CARDS.kinds[k].max > 1);
  assert.equal(several.length, 7);
  for (const k of several) assert.deepEqual([CARDS.kinds[k].min, CARDS.kinds[k].max], [2, 5], k);
  assert.deepEqual([2, 5].map((count) => cardValue({ kind: 'red-knife', count })), [12, 30]);
  assert.deepEqual([2, 5].map((count) => cardValue({ kind: 'golden-claw', count })), [8, 21]);
});

test('the end of a turn counts down 3, 2, 1 and the time bar empties', () => {
  const deal = createDeal(dealCards(2, createRng(1)), [0, 1]);
  deal.clock = -1; // still turning over
  assert.equal(turnShare(deal), 1);
  assert.equal(turnCountdown(deal), null);
  /** @param {number} left Seconds left. */
  const countAt = (left) => {
    deal.clock = CARDS.pickTime - left;
    return turnCountdown(deal);
  };
  assert.equal(countAt(CARDS.urgentTime + 0.5), null, 'not yet');
  assert.deepEqual([CARDS.urgentTime, 2.5, 2, 1.5, 0.5].map(countAt), [CARDS.urgentTime, 3, 2, 2, 1]);
  countAt(CARDS.pickTime / 2);
  assert.equal(turnShare(deal), 0.5);
  assert.equal(countAt(-1), 1, 'a guest waiting for the host');
  assert.equal(turnShare(deal), 0);
  pickCard(deal, 0, 0);
  assert.equal(turnCountdown(deal), null, 'every card is taken');
});

test('cards: a dealt card is gone from its pile until the pile runs out; then it is filled and shuffled again', () => {
  const setup = normalizePiles({ ...somePiles(2), groups: { food: 0, punishment: 100, upgrade: 0 } });
  const rng = createRng(1);
  const piles = createPiles(setup);
  const full = fullPile(setup, 'punishment').map((c) => key(c));
  assert.equal(full.length, 12, 'two of each: chains, target and the rotten krill with 2 to 5');
  // Several deals share the piles: the round does not matter, only the cards left.
  const rounds = Array.from({ length: 3 }, () => [5, 4, 3].flatMap((n) => dealCards(n, rng, piles).map(key)));
  for (const round of rounds) assert.deepEqual([...round].sort(), [...full].sort());
  assert.notDeepEqual(rounds[0], rounds[1], 'another order');
  dealCards(5, rng, piles);
  assert.equal(piles.left.punishment.length, 7);
  assert.equal(piles.left.food.length, 0, 'a pile with no chance is never touched');
});

test('cards: a card with no copies never comes', () => {
  const setup = somePiles();
  setup.copies['green-krill'] = { 2: 0, 3: 1, 4: 0, 5: 0 };
  const cards = dealCards(200, createRng(1), createPiles(normalizePiles(setup)));
  assert.deepEqual([...new Set(cards.filter((c) => c.kind === 'green-krill').map(key))], ['green-krill:3']);
});

test('match: the piles last the whole match, and another match has its own', () => {
  const match = createMatch(lineup(4, 0), ['aim']);
  const sizes = () => Object.values(match.piles.left).reduce((sum, pile) => sum + pile.length, 0);
  const total = Object.keys(CARDS.groups).reduce((sum, g) => sum + fullPile(CARD_PILES, g).length, 0);
  const rng = createRng(1);
  endTrial(match, [0, 1, 2, 3]);
  while (match.phase === 'ranking') stepMatch(match, new Map(), DT, rng);
  assert.equal(match.deal?.cards.length, 4);
  assert.ok(sizes() > 0 && sizes() < total, 'they lost the cards dealt');
  assert.ok(Object.values(createMatch(lineup(4, 0), ['aim']).piles.left).every((pile) => !pile.length));
});

test('card piles: the ones of the game are valid and saved as the card preview saves them; wrong ones fail clearly', () => {
  const text = readFileSync(new URL('../source/assets/data/cards.json', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  assert.equal(text, formatPiles(CARD_PILES));
  /** @param {(setup: any) => void} change @param {RegExp} message */
  const bad = (change, message) => {
    const setup = somePiles();
    change(setup);
    assert.throws(() => normalizePiles(setup), message);
  };
  bad((s) => (s.groups.food = 60), /the groups add up to 110%/);
  bad((s) => (s.groups.food = -1), /food needs a percentage/);
  bad((s) => (s.copies.anchor[1] = 1.5), /copies of anchor with 1/);
  bad((s) => (s.copies.anchor[1] = CARDS.maxCopies + 1), /copies of anchor with 1/);
  bad((s) => (s.copies['red-knife'][6] = 1), /"6" is unknown in red-knife/);
  bad((s) => delete s.copies.anchor, /"anchor" is missing/);
  bad((s) => (s.copies['green-krill'] = { 2: 0, 3: 0, 4: 0, 5: 0 }), /the food pile has no cards/);
  assert.throws(() => normalizePiles(null), /"groups" is missing/);
});

test('cards: several per player: rounds in ranking order; taken cards go to the end as they are taken', () => {
  assert.deepEqual([3, '2', 7, null].map(cleanCardsPerPlayer), [3, 2, CARDS.perPlayer, CARDS.perPlayer]);
  assert.deepEqual(pickOrder([5, 2], 2), [5, 2, 5, 2]);
  assert.ok([[5, 2], [5, 2, 5, 2], [1, 1, 1]].every(isPickOrder));
  assert.ok(![[], [5, 2, 5], [5, 2, 2, 5], [1, 1, 1, 1]].some(isPickOrder));

  const deal = createDeal(dealCards(4, createRng(1)), pickOrder([5, 2], 2));
  pickCard(deal, 5, 2);
  pickCard(deal, 2, 0);
  assert.deepEqual(freeCards(deal), [1, 3]);
  assert.ok(hasPicksLeft(deal, 5));
  assert.equal(pickCard(deal, 5, 1).length, 2, 'the pick and the card left');
  assert.ok(isDealDone(deal) && !hasPicksLeft(deal, 2));
  assert.deepEqual(cardsOf(deal, 5), [deal.cards[2], deal.cards[1]]);
  assert.deepEqual(cardsOf(deal, 2), [deal.cards[0], deal.cards[3]]);
});

test('match: the room setting decides how many cards are dealt, and guests accept them', () => {
  const host = createMatch(lineup(3, 0), ['aim'], undefined, 3);
  endTrial(host, [2, 0, 1]);
  const rng = createRng(1);
  while (host.phase === 'ranking') stepMatch(host, new Map(), DT, rng);
  assert.deepEqual(host.deal?.order, [2, 0, 1, 2, 0, 1, 2, 0, 1]);
  assert.equal(host.deal?.cards.length, 9);
  const guest = createMatch(lineup(3, 0), ['aim'], undefined, 3);
  assert.equal(applyPhaseMessage(guest, JSON.parse(JSON.stringify(phaseMessage(host)))), true);
  assert.deepEqual(guest.deal?.order, host.deal?.order);
});
