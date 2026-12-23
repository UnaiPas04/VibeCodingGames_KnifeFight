// Phase B: the shared trial logic (scores, ranking, bots, end, network checks), the rules of every
// trial and the match cycle (combat -> trial -> ranking -> cards -> combat; cards: tests/cards.test.js).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CRAB_COLORS, ROUNDS, TRIALS } from '../source/src/config.js';
import { createRng, mixSeed } from '../source/src/core/rng.js';
import { readTrialInput } from '../source/src/systems/controls.js';
import { createMatch, followMatch, nextTrialKind, startTrial, stepMatch, trialEntrants } from '../source/src/systems/match.js';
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
import { aimBot, createAimPlayer, knifeAt, swingPhase, throwKnife } from '../source/src/systems/trials/aim.js';
import { botSpot, goalAtTop, krillY, moveCrab, startY, streamAt, urchins } from '../source/src/systems/trials/current.js';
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

test('aim: bots wait, then throw with the hit chance of their level', () => {
  const rng = createRng(3);
  let hits = 0;
  for (let n = 0; n < 200; n++) {
    const p = createAimPlayer();
    for (let t = 0; t < 3; t += DT) {
      const [a] = aimBot(p, t, 'normal', rng);
      if (!a) continue;
      assert.ok(t >= AIM.botWaitMin, 'never at once');
      if (throwKnife(p, a.t, a.force) === 'hit') hits++;
      break;
    }
  }
  assert.ok(Math.abs(hits / 200 - AIM.botHit.normal) < 0.1, `hit rate ${hits / 200}`);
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
  const a = dealBoard(7, 0, 0);
  assert.deepEqual([...a].sort(), [0, 0, 1, 1, 2, 2, 3, 3]);
  assert.deepEqual(dealBoard(7, 0, 0), a);
  assert.ok([1, 2, 3].some((id) => dealBoard(7, id, 0).join() !== a.join()), 'other players get other boards');
  for (let i = 0; i < CARDS; i++) {
    const r = cardRect(i);
    assert.equal(cardAt(r.x + r.w / 2, r.y + r.h / 2), i);
  }
  assert.equal(cardAt(-100, -100), -1);
});

test('pairs: equal cards go away, a wrong pair flips back on the next flip, a cleared board scores', () => {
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
  assert.deepEqual(results, ['trial-good', 'trial-good', 'trial-good', 'trial-hit']);
  assert.equal(me.score, TRIALS.pairs.boardPrize);
  assert.equal(me.state.boards, 1);
  assert.ok(me.state.gone.every((g) => !g), 'a new board is dealt');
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
  // A seed whose first crossing leaves a clear lane straight up the middle.
  let seed = 1;
  while (urchins(seed, 0).some((u) => Math.abs(u.x - strip.x) < 30)) seed++;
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
  // An urchin of the next crossing, walked into, sends the crab back to its start.
  const u = urchins(seed, 1)[0];
  me.state.x = u.x;
  me.state.y = u.y - TRIALS.current.urchinRadius - TRIALS.current.crabRadius - 0.5;
  assert.equal(moveCrab(trial, me.state, 0, 1, 0.05), 'urchin');
  assert.equal(me.state.y, strip.y - strip.h / 2 + TRIALS.current.crabRadius);
  // A crossing reported too soon after the last one is ignored.
  assert.deepEqual(trialAct(trial, 0, { t: trial.time + 0.1, k: 'cross' }, 1), []);
  assert.deepEqual(trialAct(trial, 0, { t: trial.time, k: 'fly' }, 1), []);
});

test('current: everyone sees the other crabs; bots show along their crossing, a failing attempt stops short', () => {
  const trial = createTrial('current', [{ id: 0, bot: null }, { id: 1, bot: 'normal' }], 5);
  const rng = createRng(3);
  playTo(trial, 0.5);
  trialControl(trial, 0, input({ moveY: -1 }), true);
  const me = trialPlayer(trial, 0);
  assert.deepEqual(me?.cursor, { x: me?.state.x, y: me?.state.y }, 'the own crab is shared');
  stepTrial(trial, DT, rng);
  const bot = /** @type {any} */ (trialPlayer(trial, 1));
  assert.ok(bot.cursor, 'bots get a position');
  assert.deepEqual(trialCursors(trial).map(([id]) => id), [0, 1]);
  const s = { ...bot.state, crossings: 0, botFrom: 0, botNext: 2, botFails: false };
  assert.equal(botSpot(s, 0).y, startY(0));
  assert.equal(botSpot(s, 2).y, krillY(0), 'a good attempt reaches the krill');
  assert.ok(Math.abs(botSpot(s, 1).y - (startY(0) + krillY(0)) / 2) < 1e-9);
  const fail = botSpot({ ...s, botFails: true }, 2).y;
  assert.ok(fail > krillY(0) && fail < startY(0), 'a failing one stops short');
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
