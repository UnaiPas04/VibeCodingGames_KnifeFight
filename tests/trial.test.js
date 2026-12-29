// Phase B: the shared trial logic (scores, ranking, bots, end, network checks), the rules of every
// trial and the match cycle (combat -> trial -> ranking -> cards -> combat; cards: tests/cards.test.js).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CRAB_COLORS, ROUNDS, TRIALS } from '../source/src/config.js';
import { createRng, mixSeed } from '../source/src/core/rng.js';
import { readTrialInput } from '../source/src/systems/controls.js';
import { cleanCombatTime, createMatch, followMatch, nextTrialKind, startTrial, stepMatch, trialEntrants } from '../source/src/systems/match.js';
import {
  TRIAL_KINDS,
  applyTrialCursors,
  applyTrialProgress,
  cleanTrialKinds,
  createTrial,
  isTrialOver,
  stepTrial,
  toggleTrialKind,
  trialAct,
  trialControl,
  trialCursors,
  trialPlayer,
  trialProgress,
  trialRanking
} from '../source/src/systems/trial.js';
import { aimBot, createAimPlayer, knifeAt, swingAngle, swingPhase, targetPoint, throwKnife } from '../source/src/systems/trials/aim.js';
import { botRoute, botSteer, goalAtTop, krillSpot, krillY, moveCrab, startY, streamAt, urchins } from '../source/src/systems/trials/current.js';
import { krillAt, swimmingKrill } from '../source/src/systems/trials/fishing.js';
import { CARDS, cardAt, cardRect, dealBoard } from '../source/src/systems/trials/pairs.js';
import { isOut, nextKrill } from '../source/src/systems/trials/reflex.js';
import { canRepeat, litShell, sequence, shellAt, shellCenter, showTime } from '../source/src/systems/trials/simon.js';

const AIM = TRIALS.aim;
const DT = 1 / 60;

/** A click (or no input) for trialControl. */
const input = (/** @type {Partial<import('../source/src/systems/trial.js').TrialInput>} */ over = {}) => ({ x: 0, y: 0, pressed: false, moveX: 0, moveY: 0, dt: DT, ...over });
const click = (/** @type {number} */ x = 0, /** @type {number} */ y = 0) => input({ x, y, pressed: true });
/** Advance a trial to play time t (past the intro). @param {any} trial @param {number} t */
const playTo = (trial, t) => stepTrial(trial, t - trial.time, null);
const people = (/** @type {number[]} */ ...ids) => ids.map((id) => ({ id, bot: null }));

/** First time at or after `from` when the aim knife satisfies `want`. */
function findTime(/** @type {any} */ p, /** @type {number} */ from, /** @type {(x: number) => boolean} */ want) {
  for (let t = from; t < from + 10; t += 0.0005) {
    const x = knifeAt(p, t);
    if (x !== null && want(x)) return t;
  }
  throw new Error('no such time');
}

/** A match lineup: people first, then bots. */
function lineup(/** @type {number} */ humans, /** @type {number} */ bots, level = 'normal') {
  return [
    ...Array.from({ length: humans }, (_, i) => ({ id: `p${i}`, name: `P${i}`, color: CRAB_COLORS[i], bot: false })),
    ...Array.from({ length: bots }, (_, i) => ({ id: `bot-${i + 1}`, name: `Bot ${i + 1}`, color: '#888888', bot: true, level }))
  ];
}

test('mixSeed: the same parts give the same seed, different parts another', () => {
  assert.equal(mixSeed(5, 1, 2), mixSeed(5, 1, 2));
  assert.notEqual(mixSeed(5, 1, 2), mixSeed(5, 2, 1));
  assert.notEqual(mixSeed(5, 1), mixSeed(6, 1));
});

test('trial kinds: every trial has rules; the admin choice keeps known ones once, in menu order', () => {
  assert.deepEqual(TRIAL_KINDS, ['fishing', 'aim', 'pairs', 'current', 'simon', 'reflex']);
  assert.deepEqual(cleanTrialKinds(['simon', 'nope', 'aim', 'aim']), ['aim', 'simon']);
  assert.deepEqual(cleanTrialKinds('aim'), []);
  assert.deepEqual(toggleTrialKind(['aim'], 'fishing'), ['fishing', 'aim']);
  assert.deepEqual(toggleTrialKind(['fishing', 'aim'], 'fishing'), ['aim']);
});

test('trial input: pointer, click and movement keys', () => {
  const fake = { pointer: { x: 10, y: 20, pressed: true, down: true, released: false, altDown: false, altReleased: false, wheel: 0 }, axis: (/** @type {string} */ n) => (n === 'left' ? 1 : -1), down: () => false };
  assert.deepEqual(readTrialInput(fake, 0.5), { x: 10, y: 20, pressed: true, moveX: 1, moveY: -1, dt: 0.5 });
});

// ---- Aim ----

test('aim: the swing starts at the right edge and slows down over time', () => {
  const p = createAimPlayer();
  assert.equal(knifeAt(p, 0), 1);
  assert.equal(knifeAt(p, -1), 1, 'still during the intro');
  const speed = (/** @type {number} */ t) => (swingPhase(t + 0.01) - swingPhase(t)) / 0.01 / (2 * Math.PI);
  assert.ok(Math.abs(speed(0) - AIM.swingStart) < 0.05, 'starts at swingStart swings per second');
  assert.ok(speed(5) < speed(1) && speed(30) < speed(5), 'keeps slowing');
  assert.ok(speed(60) > AIM.swingEnd * 0.98, 'never below swingEnd');
});

test('aim: a throw over the krill hits, one near the edge misses and locks the knife', () => {
  const p = createAimPlayer();
  const tHit = findTime(p, 0, (x) => Math.abs(x) < 0.02);
  assert.equal(throwKnife(p, tHit), 'hit');
  assert.equal(throwKnife(p, tHit + AIM.hitPause / 2), null, 'the hit knife is still in the krill');
  assert.equal(knifeAt(p, tHit + AIM.hitPause), 1, 'the next knife starts from the edge again');
  const tMiss = findTime(p, tHit + AIM.hitPause + 0.05, (x) => Math.abs(x) > 0.9);
  assert.equal(throwKnife(p, tMiss), 'miss');
  assert.equal(p.hits, 1);
  assert.equal(knifeAt(p, tMiss + AIM.missLock - 0.01), null, 'stuck for missLock');
  assert.notEqual(knifeAt(p, tMiss + AIM.missLock), null);
  assert.equal(throwKnife(createAimPlayer(), -0.5), null, 'nothing during the intro');
});

test('aim: bots wait, then throw with the hit chance of their level, landing where the outcome says', () => {
  const rng = createRng(3);
  let hits = 0;
  for (let n = 0; n < 200; n++) {
    const p = createAimPlayer();
    for (let t = 0; t < 3; t += DT) {
      const [a] = aimBot(p, t, 'normal', rng);
      if (!a) continue;
      assert.ok(t >= AIM.botWaitMin, 'never at once');
      assert.deepEqual(Object.keys(a), ['t'], 'a bot never forces the outcome');
      const result = throwKnife(p, a.t);
      if (result === 'hit') hits++;
      // Bug: bots used to force the outcome, so a knife stuck off the krill could still score.
      assert.equal(Math.abs(/** @type {any} */ (p.stuck).x) <= AIM.hitZone, result === 'hit', 'the landing spot matches the outcome');
      break;
    }
  }
  assert.ok(Math.abs(hits / 200 - AIM.botHit.normal) < 0.1, `hit rate ${hits / 200}`);
});

test('aim: every knife swings along its own random line, the same on every machine', () => {
  const a = createAimPlayer(7, 2);
  const b = createAimPlayer(7, 2);
  const angles = [];
  for (let n = 0; n < 6; n++) {
    const angle = swingAngle(a);
    assert.equal(swingAngle(b), angle, 'same seed and crab: same line');
    assert.ok(angle >= 0 && angle < Math.PI);
    angles.push(angle);
    const t = a.knifeFrom + 0.3;
    throwKnife(a, t);
    throwKnife(b, t);
    assert.equal(a.stuck?.angle, angle, 'the thrown knife keeps its line');
  }
  assert.ok(new Set(angles).size === angles.length, 'a new line for every knife');
  assert.notEqual(swingAngle(createAimPlayer(7, 3)), swingAngle(createAimPlayer(7, 2)), 'each crab its own lines');
  // Along the line: -1 and 1 are opposite edges of the target, 0 its center.
  const c = targetPoint(0, 1);
  assert.deepEqual([c.x, c.y], [AIM.target.x, AIM.target.y]);
  const edge = targetPoint(1, Math.PI / 2);
  assert.ok(Math.abs(edge.x - AIM.target.x) < 1e-9 && Math.abs(edge.y - AIM.target.y - AIM.target.radius) < 1e-9);
});

test('aim: the others see where a knife lands (its cursor), never where it aims', () => {
  const trial = createTrial('aim', [{ id: 0, bot: null }, { id: 1, bot: 'hard' }], 4);
  playTo(trial, 0.3);
  const me = /** @type {any} */ (trialPlayer(trial, 0));
  trialControl(trial, 0, input(), true);
  assert.equal(me.cursor, null, 'aiming: nothing to show');
  trialControl(trial, 0, click(), true);
  const landed = targetPoint(me.state.stuck.x, me.state.stuck.angle);
  assert.deepEqual(me.cursor, landed, 'thrown: where it landed');
  const bot = /** @type {any} */ (trialPlayer(trial, 1));
  const rng = createRng(5);
  for (let i = 0; i < 120 && !bot.state.stuck; i++) stepTrial(trial, DT, rng);
  assert.deepEqual(bot.cursor, targetPoint(bot.state.stuck.x, bot.state.stuck.angle), 'bots too');
  assert.deepEqual(trialCursors(trial).map(([id]) => id), [0, 1], 'sent to everyone');
});

test('match: the room admin sets how long each combat lasts (one of ROUNDS.combatTimes)', () => {
  assert.equal(cleanCombatTime(45), 45);
  assert.equal(cleanCombatTime('10'), 10, 'from a select or the network');
  assert.equal(cleanCombatTime(7), ROUNDS.combatTime, 'not on the list: the default');
  assert.equal(cleanCombatTime(null), ROUNDS.combatTime);
  const match = createMatch(lineup(1, 1), ['aim'], 10);
  const rng = createRng(2);
  while (match.phase === 'combat') stepMatch(match, new Map(), DT, rng);
  assert.ok(Math.abs(match.world.time - 10) < DT * 1.5, `combat lasted ${match.world.time.toFixed(2)} s`);
  assert.equal(createMatch(lineup(1, 1), ['aim']).combatTime, ROUNDS.combatTime, 'default');
});

// ---- Shared trial logic ----

test('trial: people play through trialControl, bots on their own; the ranking follows the finish order', () => {
  const trial = createTrial('aim', [{ id: 0, bot: null }, { id: 1, bot: 'hard' }, { id: 2, bot: 'easy' }], 9);
  assert.equal(trial.time, -TRIALS.intro);
  assert.deepEqual(trialControl(trial, 0, click(), true).events, [], 'nothing during the intro');
  assert.deepEqual(trialControl(trial, 1, click(), true).actions, [], 'input never moves a bot');
  const rng = createRng(5);
  const me = /** @type {any} */ (trialPlayer(trial, 0));
  /** @type {any[]} */
  const events = [];
  while (!isTrialOver(trial)) {
    const x = knifeAt(me.state, trial.time);
    if (x !== null && Math.abs(x) < AIM.hitZone * 0.5) events.push(...trialControl(trial, 0, click(), true).events);
    events.push(...stepTrial(trial, DT, rng));
  }
  assert.ok(events.some((e) => e.type === 'trial-done' && e.crab === 0), 'a perfect person finishes');
  const done = trial.players.filter((p) => p.doneAt !== null);
  assert.equal(done.length, 2, 'the trial ends when all but one finished');
  const order = trialRanking(trial);
  assert.deepEqual(order.slice(0, 2), [...done].sort((a, b) => /** @type {number} */ (a.doneAt) - /** @type {number} */ (b.doneAt)).map((p) => p.id));
  assert.deepEqual(trialControl(trial, 0, click(), true).actions, [], 'no input once it is over');
});

test('trial: ends at maxTime; unfinished players rank by score, then by who scored first', () => {
  const trial = createTrial('aim', people(4, 7, 9), 1);
  const [a, b, c] = trial.players;
  Object.assign(a, { score: 1, scoredAt: 5 });
  Object.assign(b, { score: 2, scoredAt: 8 });
  Object.assign(c, { score: 1, scoredAt: 3 });
  assert.equal(isTrialOver(trial), false);
  playTo(trial, TRIALS.maxTime);
  assert.equal(isTrialOver(trial), true);
  assert.deepEqual(trialRanking(trial), [7, 9, 4]);
});

test('trial: the host replays a guest action at its own time, checked, and never lets it force a result', () => {
  const host = createTrial('aim', people(0, 1), 2);
  const guest = createTrial('aim', people(0, 1), 2);
  const t = findTime(createAimPlayer(), 0.5, (x) => Math.abs(x) < 0.02);
  playTo(guest, t);
  playTo(host, t + 0.1); // the host is a little ahead
  const { actions, events } = trialControl(guest, 1, click(), false);
  assert.equal(events[0].type, 'trial-hit', 'the guest sees its hit at once (aim predicts)');
  assert.deepEqual(trialAct(host, 1, JSON.parse(JSON.stringify(actions[0])), 0.25), [{ type: 'trial-hit', crab: 1 }], 'the host agrees');
  // Junk, and a forced result from a guest, change nothing.
  assert.deepEqual(trialAct(host, 1, { t: 'x' }, 0.25), []);
  assert.deepEqual(trialAct(host, 9, { t: 1 }, 0.25), [], 'unknown player');
  const before = trialPlayer(host, 0)?.score;
  const far = findTime(createAimPlayer(), t + 1, (x) => Math.abs(x) > 0.95);
  playTo(host, far);
  trialAct(host, 0, { t: far, force: true }, 0.25);
  assert.equal(trialPlayer(host, 0)?.score, before, 'force is dropped');
  // A time far ahead of the host clock is pulled back to it.
  const fresh = createTrial('aim', people(0), 2);
  playTo(fresh, 1);
  trialAct(fresh, 0, { t: 50 }, 0.25);
  assert.equal(/** @type {any} */ (trialPlayer(fresh, 0)?.state).stuck.at, 1);
});

test('trial progress: guests take the host scores but never lose their own newer ones', () => {
  const host = createTrial('aim', [{ id: 0, bot: null }, { id: 1, bot: 'normal' }], 1);
  const guest = createTrial('aim', [{ id: 0, bot: null }, { id: 1, bot: 'normal' }], 1);
  Object.assign(host.players[1], { score: 3, scoredAt: 4 });
  guest.players[0].score = 2; // a hit the host has not counted yet
  assert.deepEqual(applyTrialProgress(guest, JSON.parse(JSON.stringify(trialProgress(host)))), [{ type: 'trial-hit', crab: 1 }]);
  assert.equal(guest.players[1].score, 3);
  assert.equal(guest.players[0].score, 2);
  Object.assign(host.players[1], { score: 4, doneAt: 6 });
  applyTrialProgress(guest, trialProgress(host));
  assert.equal(guest.players[1].doneAt, 6);
  applyTrialProgress(guest, { p: [[1, 99, 0, -1], ['x'], 'junk', [55, 1, 1, 1]] });
  assert.equal(guest.players[1].score, 4, 'clamped to the goal');
  assert.deepEqual(applyTrialProgress(guest, null), []);
});

test('createTrial checks its input', () => {
  assert.throws(() => createTrial('nope', people(0), 1), /unknown trial/);
  assert.throws(() => createTrial('aim', [], 1), /no players/);
});

test('every trial: bots of every level play it, and all but one finish before maxTime', () => {
  for (const kind of TRIAL_KINDS) {
    for (const level of ['easy', 'normal', 'hard', 'static']) {
      const trial = createTrial(kind, [1, 2, 3].map((id) => ({ id, bot: /** @type {any} */ (level) })), 77);
      const rng = createRng(11);
      while (!isTrialOver(trial)) stepTrial(trial, DT, rng);
      const done = trial.players.filter((p) => p.doneAt !== null).length;
      if (level !== 'static') assert.equal(done, 2, `${kind} ${level}: all but one finish (at ${trial.time.toFixed(1)} s)`);
      assert.ok(trial.players.some((p) => p.score > 0), `${kind} ${level}: bots score`);
    }
  }
});

// ---- Fishing ----

test('fishing: krill swim the same way on every machine; a click on one catches it (host only)', () => {
  const host = createTrial('fishing', people(0, 1), 42);
  const guest = createTrial('fishing', people(0, 1), 42);
  playTo(host, 1);
  playTo(guest, 1);
  assert.deepEqual(swimmingKrill(host, 1), swimmingKrill(guest, 1));
  assert.equal(swimmingKrill(host, 1).length, TRIALS.fishing.krill);
  const k = swimmingKrill(guest, 1)[0];
  const { events, actions } = trialControl(guest, 1, click(k.x, k.y), false);
  assert.deepEqual(events, [], 'a guest never decides a catch');
  assert.equal(guest.shared.slots[k.index].takenBy, -1);
  assert.deepEqual(trialAct(host, 1, actions[0], 0.25), [{ type: 'trial-hit', crab: 1 }]);
  assert.equal(host.shared.slots[k.index].takenBy, 1);
  assert.deepEqual(trialAct(host, 0, { t: 1, x: k.x, y: k.y }, 0.25), [{ type: 'trial-miss', crab: 0 }], 'already caught');
  // The guest learns about it from the host.
  assert.deepEqual(applyTrialProgress(guest, JSON.parse(JSON.stringify(trialProgress(host)))), [{ type: 'trial-hit', crab: 1 }]);
  assert.equal(guest.shared.slots[k.index].takenBy, 1);
  // A new krill takes the slot after FISH.respawn.
  playTo(host, 1 + TRIALS.fishing.respawn);
  assert.equal(host.shared.slots[k.index].gen, 1);
  assert.equal(host.shared.slots[k.index].takenBy, -1);
});

test('fishing: clicks cool down, and a click away from every krill misses', () => {
  const trial = createTrial('fishing', people(0), 3);
  playTo(trial, 2);
  assert.deepEqual(trialControl(trial, 0, click(-500, -500), true).events, [{ type: 'trial-miss', crab: 0 }]);
  const k = swimmingKrill(trial, trial.time)[0];
  assert.deepEqual(trialControl(trial, 0, click(k.x, k.y), true).events, [], 'still cooling down');
  stepTrial(trial, TRIALS.fishing.cooldown, null);
  const k2 = swimmingKrill(trial, trial.time)[0];
  assert.equal(trialControl(trial, 0, click(k2.x, k2.y), true).events[0].type, 'trial-hit');
  const slot = trial.shared.slots[0];
  assert.notDeepEqual(krillAt(3, 0, slot, 1), krillAt(3, 0, slot, 1.5), 'krill move');
});

test('fishing: pointers travel between players; each keeps its own', () => {
  const trial = createTrial('fishing', people(0, 1, 2), 3);
  playTo(trial, 0.5);
  trialControl(trial, 0, input({ x: 100, y: 120 }), true);
  assert.deepEqual(trialCursors(trial), [[0, 100, 120]]);
  const guest = createTrial('fishing', people(0, 1, 2), 3);
  guest.players[1].cursor = { x: 5, y: 5 };
  applyTrialCursors(guest, [[0, 100, 120], [1, 9, 9], ['x', 1, 1], [2, 'a', 3]], 1);
  assert.deepEqual(guest.players[0].cursor, { x: 100, y: 120 });
  assert.deepEqual(guest.players[1].cursor, { x: 5, y: 5 }, 'the own pointer is not overwritten');
  assert.equal(guest.players[2].cursor, null);
});

// ---- Pairs ----

test('pairs: boards hold every color twice, differ per player and are the same on every machine', () => {
  const a = dealBoard(7, 0);
  assert.deepEqual([...a].sort(), [0, 0, 1, 1, 2, 2, 3, 3]);
  assert.deepEqual(dealBoard(7, 0), a);
  assert.ok([1, 2, 3].some((id) => dealBoard(7, id).join() !== a.join()), 'other players get other boards');
  for (let i = 0; i < CARDS; i++) {
    const r = cardRect(i);
    assert.equal(cardAt(r.x + r.w / 2, r.y + r.h / 2), i);
  }
  assert.equal(cardAt(-100, -100), -1);
});

test('pairs: equal cards go away, a wrong pair flips back on the next flip, every pair scores and one board ends it', () => {
  const trial = createTrial('pairs', people(0), 5);
  playTo(trial, 0.5);
  const me = /** @type {any} */ (trialPlayer(trial, 0));
  const flip = (/** @type {number} */ i) => {
    const r = cardRect(i);
    return trialControl(trial, 0, click(r.x + 1, r.y + 1), true).events.map((e) => e.type);
  };
  const board = me.state.board;
  const first = board.indexOf(0);
  const wrong = board.findIndex((c) => c !== 0);
  assert.deepEqual(flip(first), []);
  assert.deepEqual(flip(wrong), ['trial-miss']);
  assert.deepEqual(me.state.open, [first, wrong]);
  // Clear the board pair by pair: the first flip also closes the wrong pair.
  /** @type {string[]} */
  const results = [];
  for (let color = 0; color < 4; color++) {
    for (const i of board.flatMap((c, i) => (c === color ? [i] : []))) results.push(...flip(i));
  }
  assert.deepEqual(results, ['trial-hit', 'trial-hit', 'trial-hit', 'trial-hit', 'trial-done']);
  assert.equal(me.score, 4, 'a krill per pair');
  assert.equal(me.score, trial.goal, 'one board is the whole trial');
  assert.ok(me.state.gone.every(Boolean));
  assert.deepEqual(flip(0), [], 'nothing left to flip');
});

test('pairs: a pair just found shows face up a moment before it goes', () => {
  const trial = createTrial('pairs', people(0), 5);
  playTo(trial, 0.5);
  const me = /** @type {any} */ (trialPlayer(trial, 0));
  const board = me.state.board;
  const [a, b] = board.flatMap((c, i) => (c === 0 ? [i] : []));
  trialAct(trial, 0, { t: trial.time, i: a }, 0.25);
  assert.deepEqual(trialAct(trial, 0, { t: trial.time, i: b }, 0.25), [{ type: 'trial-hit', crab: 0 }]);
  assert.deepEqual(me.state.found, { cards: [a, b], until: trial.time + TRIALS.pairs.foundShow });
  assert.ok(me.state.gone[a] && me.state.gone[b], 'already out of play');
});

// ---- Simon ----

test('simon: sequences are the same for everyone, one shell longer each level; clicks wait for the showing', () => {
  assert.deepEqual(sequence(4, 0), sequence(4, 0));
  assert.equal(sequence(4, 0).length, TRIALS.simon.firstLength);
  assert.equal(sequence(4, 2).length, TRIALS.simon.firstLength + 2);
  for (let i = 0; i < 4; i++) {
    const c = shellCenter(i);
    assert.equal(shellAt(c.x, c.y), i);
  }
  // The shells sit close: where two click zones touch, the nearest shell wins.
  const up = shellCenter(0);
  const right = shellCenter(1);
  const nearUp = { x: up.x + (right.x - up.x) * 0.45, y: up.y + (right.y - up.y) * 0.45 };
  assert.equal(shellAt(nearUp.x, nearUp.y), 0);
  assert.equal(shellAt(up.x + (right.x - up.x) * 0.55, up.y + (right.y - up.y) * 0.55), 1);
  const trial = createTrial('simon', people(0), 4);
  const me = /** @type {any} */ (trialPlayer(trial, 0));
  const seq = sequence(4, 0);
  playTo(trial, 0.01);
  assert.equal(litShell(4, me.state, 0.01), seq[0], 'the first shell lights up');
  const press = (/** @type {number} */ shell) => {
    const c = shellCenter(shell);
    return trialControl(trial, 0, click(c.x, c.y), true).events.map((e) => e.type);
  };
  assert.deepEqual(press(seq[0]), [], 'not while it shows');
  playTo(trial, showTime(seq.length));
  assert.ok(canRepeat(4, me.state, trial.time));
  assert.deepEqual(press((seq[0] + 1) % 4), ['trial-miss']);
  assert.equal(canRepeat(4, me.state, trial.time), false, 'a mistake shows it again');
  playTo(trial, trial.time + TRIALS.simon.pause + showTime(seq.length));
  assert.deepEqual(seq.flatMap(press), [...seq.slice(1).map(() => 'trial-good'), 'trial-hit']);
  assert.equal(me.score, 1);
  assert.equal(sequence(4, me.state.level).length, seq.length + 1);
});

// ---- Reflex ----

test('reflex: a click before the krill locks you out; one after it scores, the same waits for everyone', () => {
  const trial = createTrial('reflex', people(0, 1), 8);
  const [a, b] = trial.players;
  assert.deepEqual(nextKrill(8, a.state), nextKrill(8, b.state), 'same waits for everyone');
  const at = nextKrill(8, a.state).at;
  playTo(trial, at - 0.2);
  assert.deepEqual(trialControl(trial, 0, click(), true).events.map((e) => e.type), ['trial-miss']);
  assert.ok(Math.abs(a.state.waitFrom - (at - 0.2 + TRIALS.reflex.early)) < 1e-9);
  playTo(trial, a.state.waitFrom - 0.01);
  assert.deepEqual(trialControl(trial, 0, click(), true).events, [], 'locked out');
  const again = nextKrill(8, a.state).at;
  playTo(trial, again + 0.25);
  assert.ok(isOut(8, a.state, trial.time));
  assert.deepEqual(trialControl(trial, 0, click(), true).events.map((e) => e.type), ['trial-hit']);
  assert.ok(Math.abs(/** @type {number} */ (a.state.react) - 0.25) < 1e-9, 'reaction time');
  assert.equal(a.score, 1);
});

// ---- Current ----

test('current: walking across reaches the krill; an urchin sends you back; the host rejects impossible crossings', () => {
  const strip = TRIALS.current.strip;
  // A seed whose urchins leave a clear lane straight up the middle.
  let seed = 1;
  while (urchins(seed).some((u) => Math.abs(u.x - strip.x) < 30)) seed++;
  const trial = createTrial('current', people(0), seed);
  const me = /** @type {any} */ (trialPlayer(trial, 0));
  playTo(trial, 0.01);
  /** @type {string[]} */
  const events = [];
  for (let i = 0; i < 600 && !events.includes('trial-hit'); i++) {
    // Walk up, and fight the stream to stay in the middle.
    const side = Math.max(-1, Math.min(1, (strip.x - me.state.x) / 10 - streamAt(me.state.y, trial.time) / TRIALS.current.speed));
    events.push(...trialControl(trial, 0, input({ moveX: side, moveY: -1 }), true).events.map((e) => e.type));
    stepTrial(trial, DT, null);
  }
  assert.ok(events.includes('trial-hit'), 'crossed');
  assert.equal(me.score, 1);
  assert.equal(goalAtTop(me.state.crossings), false, 'the next krill is at the bottom');
  // The way back has the same urchins: walking into one sends the crab back to its start.
  const u = urchins(seed)[0];
  me.state.x = u.x;
  me.state.y = u.y - TRIALS.current.urchinRadius - TRIALS.current.crabRadius - 0.5;
  assert.equal(moveCrab(trial, me.state, 0, 1, 0.05), 'urchin');
  assert.equal(me.state.y, strip.y - strip.h / 2 + TRIALS.current.crabRadius);
  // A crossing reported too soon after the last one is ignored.
  assert.deepEqual(trialAct(trial, 0, { t: trial.time + 0.1, k: 'cross' }, 1), []);
  assert.deepEqual(trialAct(trial, 0, { t: trial.time, k: 'fly' }, 1), []);
});

test('current: you grab the krill by touching it; reaching the far side elsewhere does not count', () => {
  const trial = createTrial('current', people(0), 3);
  playTo(trial, 0.01);
  const C = TRIALS.current;
  const s = /** @type {any} */ ({ ...(/** @type {any} */ (trialPlayer(trial, 0)).state) });
  const krill = krillSpot(0);
  // On the far edge, away from the krill: nothing yet.
  s.x = C.strip.x - C.strip.w / 2 + C.crabRadius;
  s.y = krill.y + 1;
  assert.equal(moveCrab(trial, s, 0, -1, 0.001), null, 'the far line alone is not enough');
  // Next to the krill, just touching it.
  s.x = krill.x + C.crabRadius + C.krillRadius - 1;
  s.y = krill.y + 1;
  assert.equal(moveCrab(trial, s, 0, 0, 0), 'cross');
  assert.deepEqual(krillSpot(1), { x: C.strip.x, y: krillY(1) }, 'the way back: the krill at the bottom');
});

test('current: the urchins stay put for every crossing, so every crab dodges the same ones', () => {
  const trial = createTrial('current', people(0, 1), 9);
  playTo(trial, 0.01);
  const u = urchins(trial.seed)[0];
  for (const crossings of [0, 1, 2, 3]) {
    const s = { ...(/** @type {any} */ (trialPlayer(trial, crossings % 2)).state), crossings };
    s.x = u.x;
    s.y = u.y - TRIALS.current.urchinRadius - TRIALS.current.crabRadius - 0.5;
    assert.equal(moveCrab(trial, s, 0, 1, 0.05), 'urchin', `crossing ${crossings}`);
  }
});

test('current: everyone sees the other crabs; bots move like a player (crab speed, stream, urchins)', () => {
  // Bug: bots slid along their route at whatever speed fitted their timer, faster or slower than a crab.
  const trial = createTrial('current', [{ id: 0, bot: null }, { id: 1, bot: 'easy' }, { id: 2, bot: 'hard' }, { id: 3, bot: 'static' }, { id: 4, bot: 'unarmed' }], 5);
  const rng = createRng(2);
  playTo(trial, 0.5);
  trialControl(trial, 0, input({ moveY: -1 }), true);
  const me = trialPlayer(trial, 0);
  assert.deepEqual(me?.cursor, { x: me?.state.x, y: me?.state.y }, 'the own crab is shared');
  const touch = TRIALS.current.urchinRadius + TRIALS.current.crabRadius;
  const field = urchins(trial.seed);
  const bots = [1, 2, 3, 4].map((id) => /** @type {any} */ (trialPlayer(trial, id)));
  const seen = { cross: 0, urchin: 0, drifted: 0 };
  for (let step = 0; step < 40 / DT && bots.some((b) => b.doneAt === null); step++) {
    const before = bots.map((b) => ({ x: b.state.x, y: b.state.y, crossings: b.state.crossings, done: b.doneAt !== null }));
    const t = trial.time;
    const events = stepTrial(trial, DT, rng);
    bots.forEach((b, i) => {
      if (before[i].done) return;
      assert.deepEqual(b.cursor, { x: b.state.x, y: b.state.y }, 'the others see where the bot crab is');
      if (events.some((e) => e.crab === b.id && e.type === 'trial-miss')) return void seen.urchin++;
      if (b.state.crossings > before[i].crossings) seen.cross++;
      // Own move = step minus the stream's push: never faster than a crab on the sand.
      const ownX = (b.state.x - before[i].x) / DT - streamAt(before[i].y, t + DT);
      const ownY = (b.state.y - before[i].y) / DT;
      const own = Math.hypot(ownX, ownY);
      assert.ok(own <= TRIALS.current.speed + 1e-6, `bot ${b.id} moves at ${own.toFixed(1)}`);
      if (own < 1e-6) seen.drifted++; // paused: only the stream moves it
      const closest = Math.min(...field.map((u) => Math.hypot(u.x - b.state.x, u.y - b.state.y)));
      assert.ok(closest >= touch, 'a bot only touches an urchin when it fails, and then goes back');
    });
  }
  assert.ok(bots.every((b) => b.doneAt !== null), 'the bots finish the trial');
  assert.ok(seen.cross >= 16 && seen.urchin > 0 && seen.drifted > 0, JSON.stringify(seen));
});

test('current: the stream drags a bot sideways, walking or paused; it only fights it next to an urchin', () => {
  // Bug: bots cancelled the stream exactly, so they walked as if there was none.
  const C = TRIALS.current;
  const x = C.strip.x;
  const s = () => /** @type {any} */ ({ x, y: startY(0), crossings: 0, botWay: 0, botPauseEnd: 0 });
  const route = [{ x, y: startY(0) }, { x, y: krillY(0) }];
  const t = 0.4; // the stream is pushing
  const push = streamAt(startY(0), t);
  assert.ok(Math.abs(push) > 10);
  const go = botSteer(s(), route, t, []);
  assert.ok(Math.abs(go.moveX * C.speed + push) > 10, 'drifts while it walks');
  assert.ok(Math.abs(Math.hypot(go.moveX, go.moveY) - 1) < 1e-6 && go.moveY < 0, 'full speed up to the krill');
  assert.deepEqual(botSteer({ ...s(), botPauseEnd: 1 }, route, t, []), { moveX: 0, moveY: 0 }, 'a pause presses nothing: it drifts');
  const dragged = botSteer({ ...s(), x: x + 15 }, route, t, []);
  assert.ok(dragged.moveX < 0, 'dragged off its route, it walks back to it');
  const urchin = { x: x + Math.sign(push) * (C.urchinRadius + C.crabRadius + C.botClearance + 1), y: startY(0) - (C.speed * C.botAhead) / 2 }; // beside it, in the way of drifting and of walking on
  const danger = botSteer({ ...s(), botPauseEnd: 1 }, route, t, [urchin]);
  assert.ok(Math.abs(danger.moveX * C.speed + push) < 1e-6, 'no drift into an urchin');
});

test('current: solo bots take about 15 s (50% longer than when they ignored the stream)', () => {
  const bots = /** @type {const} */ (['hard', 'normal', 'easy']);
  const total = { hard: 0, normal: 0, easy: 0 };
  const runs = 60;
  for (let seed = 1; seed <= runs; seed++) {
    const trial = createTrial('current', bots.map((bot, id) => ({ id, bot })), seed);
    const rng = createRng(seed);
    while (trial.time < TRIALS.maxTime && trial.players.some((p) => p.doneAt === null)) stepTrial(trial, DT, rng);
    trial.players.forEach((p, i) => (total[bots[i]] += p.doneAt ?? TRIALS.maxTime));
  }
  for (const bot of bots) assert.ok(total[bot] / runs > 13 && total[bot] / runs < 18.5, `${bot}: ${(total[bot] / runs).toFixed(1)} s`);
});

test('pairs: solo bots take about 8 s (50% longer than when the trial became one board)', () => {
  const runs = 200;
  let total = 0;
  for (let seed = 1; seed <= runs; seed++) {
    const trial = createTrial('pairs', [{ id: 0, bot: 'normal' }], seed);
    const rng = createRng(seed);
    while (trial.time < TRIALS.maxTime && trial.players[0].doneAt === null) stepTrial(trial, DT, rng);
    total += trial.players[0].doneAt ?? TRIALS.maxTime;
  }
  assert.ok(total / runs > 7.2 && total / runs < 9.5, `${(total / runs).toFixed(1)} s`); // before: 5.6 s
});

test('current: bot routes go around the urchins, and a failing attempt ends touching one', () => {
  // Bug: bots were drawn walking straight through the urchins.
  const touch = TRIALS.current.urchinRadius + TRIALS.current.crabRadius;
  for (let seed = 1; seed <= 40; seed++) {
    const field = urchins(seed);
    for (const crossings of [0, 1]) {
      const { path, fail } = botRoute(seed, crossings);
      assert.deepEqual([path[0].y, path.at(-1)], [startY(crossings), krillSpot(crossings)], `seed ${seed}: start to krill`);
      for (let i = 1; i < path.length; i++) {
        for (let k = 0; k <= 1; k += 0.05) {
          const p = { x: path[i - 1].x + (path[i].x - path[i - 1].x) * k, y: path[i - 1].y + (path[i].y - path[i - 1].y) * k };
          const closest = Math.min(...field.map((u) => Math.hypot(u.x - p.x, u.y - p.y)));
          assert.ok(closest >= touch, `seed ${seed} crossing ${crossings}: the path touches an urchin (${closest.toFixed(1)})`);
        }
      }
      const end = /** @type {{x: number, y: number}} */ (fail.at(-1));
      assert.ok(field.some((u) => Math.hypot(u.x - end.x, u.y - end.y) < touch), `seed ${seed}: the failing attempt ends on an urchin`);
    }
  }
});

// ---- Match cycle ----

test('match: combat for ROUNDS.combatTime, then a trial with the living crabs, its ranking, the cards, and combat again', () => {
  const match = createMatch(lineup(1, 3), ['aim']);
  const rng = createRng(2);
  match.world.crabs[3].alive = false;
  /** @type {any[]} */
  const phases = [];
  const step = () => phases.push(...stepMatch(match, new Map(), DT, rng).filter((e) => e.type === 'phase').map((e) => /** @type {any} */ (e).phase));
  while (match.phase === 'combat') step();
  assert.ok(Math.abs(match.world.time - ROUNDS.combatTime) < DT * 1.5, 'combat lasted combatTime');
  assert.equal(match.trial?.kind, 'aim');
  assert.deepEqual(match.trial?.players.map((p) => [p.id, p.bot]), [[0, null], [1, 'normal'], [2, 'normal']], 'the dead crab does not play');
  const frozen = match.world.time;
  while (match.phase === 'trial') step();
  assert.equal(match.world.time, frozen, 'combat is paused during the trial');
  assert.equal(match.ranking.length, 3);
  assert.equal(match.ranking.at(-1), 0, 'the idle person is last');
  for (let t = 0; t < ROUNDS.rankingTime + DT; t += DT) step();
  assert.deepEqual(phases, ['trial', 'ranking', 'cards']);
  assert.deepEqual(match.deal?.order, match.ranking, 'cards are picked in ranking order');
  assert.equal(match.deal?.cards.length, 3, 'one card per player');
  while (match.phase === 'cards') step(); // the bots pick, then the person (last) gets the card left
  assert.deepEqual(phases, ['trial', 'ranking', 'cards', 'combat']);
  assert.equal(match.trial, null);
  assert.equal(match.deal, null);
});

test('match: only the chosen trials, never the same twice in a row; none chosen: combat only', () => {
  const match = createMatch(lineup(1, 2), ['simon', 'pairs', 'nope']);
  assert.deepEqual(match.kinds, ['pairs', 'simon']);
  const rng = createRng(4);
  for (let i = 0; i < 20; i++) {
    const kind = nextTrialKind(match, rng);
    assert.notEqual(kind, match.lastKind);
    startTrial(match, kind, 1);
  }
  const solo = createMatch(lineup(1, 1), ['reflex']);
  startTrial(solo, nextTrialKind(solo, rng), 1);
  assert.equal(nextTrialKind(solo, rng), 'reflex', 'one trial repeats');
  const none = createMatch(lineup(1, 1), []);
  for (let t = 0; t < ROUNDS.combatTime + 1; t += DT) stepMatch(none, new Map(), DT, rng);
  assert.equal(none.phase, 'combat');
});

test('match: no trial once the match is over', () => {
  const match = createMatch(lineup(1, 1));
  match.world.crabs[1].alive = false;
  const rng = createRng(1);
  for (let t = 0; t < ROUNDS.combatTime + 1; t += DT) stepMatch(match, new Map(), DT, rng);
  assert.equal(match.phase, 'combat');
  assert.deepEqual(trialEntrants(match), [{ id: 0, bot: null }]);
});

test('match: guests only move the clocks forward (no bots)', () => {
  const match = createMatch(lineup(1, 2));
  startTrial(match, 'pairs', 3);
  for (let i = 0; i < 600; i++) followMatch(match, DT);
  assert.ok(Math.abs(/** @type {any} */ (match.trial).time - (10 - TRIALS.intro)) < 1e-6);
  assert.ok(match.trial?.players.every((p) => p.score === 0), 'bots do not play on guests');
});
