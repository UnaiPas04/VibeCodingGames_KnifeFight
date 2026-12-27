// Tests for the tutorial videos: each scripted scene, played with the real rules, shows what it teaches.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { TRIALS, TUTORIAL } from '../source/src/config.js';
import { TRIAL_KINDS } from '../source/src/systems/trial.js';
import { attackReach } from '../source/src/entities/crab.js';
import { isInRing } from '../source/src/systems/arena.js';
import { CARD_DEMO, CARD_PLACES, CUES, DEMO_STEPS, HERO_ID, NOTES, RACE_DEMO, TRIAL_DEMO, TRIAL_GOAL, cardAt, createClipDemo, createDemo, demoCue, demoDuration, demoFrame, demoNotes, hasEffectText, pathAt, pickTurn, raceAt, scriptedControls, stepDemo, stepGroup, stepTrialKind, takeClip, trialStep } from '../source/src/tutorial/demos.js';
import { formatTake, frameOf, inputOf, normalizeTake, takeTime } from '../source/src/tutorial/take.js';

const DT = 1 / 60;

/**
 * Play a video once (all its clips), calling watch after every step.
 * @param {string} id
 * @param {(demo: import('../source/src/tutorial/demos.js').Demo, events: any[]) => void} [watch]
 */
function play(id, watch = () => {}) {
  const demo = createDemo(id, 1);
  for (;;) {
    const steps = Math.floor((demoDuration(demo) - demo.time) / DT);
    for (let i = 0; i < steps; i++) watch(demo, stepDemo(demo, DT).events);
    if (!demo.fight?.then) return demo;
    while (!stepDemo(demo, DT).cut);
  }
}

/** @param {any} demo */
const crabs = (demo) => demo.world.crabs;

test('every step has a video, a title and a text in every language (a trial\'s step: its name and phrase)', () => {
  for (const code of ['en', 'es']) {
    const dict = JSON.parse(readFileSync(new URL(`../source/src/i18n/locales/${code}.json`, import.meta.url), 'utf8'));
    for (const id of DEMO_STEPS) {
      const kind = stepTrialKind(id);
      if (kind) {
        assert.ok(dict[`trial.${kind}.name`] && dict[`tutorial.trial.${kind}`], `${code}: ${id}`);
      } else {
        assert.ok(dict[`tutorial.step.${id}.title`], `${code}: tutorial.step.${id}.title`);
        assert.ok(dict[`tutorial.step.${id}.text`], `${code}: tutorial.step.${id}.text`);
      }
      assert.doesNotThrow(() => play(id));
    }
    for (const note of NOTES) assert.ok(dict[`tutorial.note.${note}`], `${code}: tutorial.note.${note}`);
    for (const id of DEMO_STEPS.filter(hasEffectText)) assert.ok(dict[`tutorial.step.${id}.effect`], `${code}: ${id} effect`);
    for (const cue of CUES) assert.ok(dict[`tutorial.cue.${cue}`], `${code}: tutorial.cue.${cue}`);
  }
  assert.throws(() => createDemo('nope', 1), /unknown step/);
});

test('steps: the basics, the race, one per trial (in menu order), then the cards; the dots group them', () => {
  assert.deepEqual(DEMO_STEPS, ['goal', 'move', 'water', 'stab', 'slash', 'spin', 'items', 'urchins', 'race', ...TRIAL_KINDS.map(trialStep), 'cards']);
  assert.equal(stepGroup('race'), 'trials');
  assert.equal(stepTrialKind(trialStep('simon')), 'simon');
  assert.equal(stepTrialKind('stab'), null);
  assert.deepEqual([...new Set(DEMO_STEPS.map(stepGroup))], ['basics', 'trials', 'cards']);
});

test('scripted controls: held keys move, a button going up is a release, the wheel spins', () => {
  const c = scriptedControls({ keys: 'wd', cursor: { x: 5, y: 6 }, left: false, right: true, wheel: true }, { left: true, right: false });
  assert.equal(c.axis('left', 'right', 'x'), 1);
  assert.equal(c.axis('up', 'down', 'y'), -1);
  assert.deepEqual(c.pointer, { x: 5, y: 6, down: false, released: true, altDown: true, altReleased: false, wheel: 1 });
});

test('pathAt goes in straight lines between keys and holds at both ends', () => {
  const keys = [{ t: 1, x: 0, y: 0 }, { t: 3, x: 10, y: 20 }];
  assert.deepEqual(pathAt(keys, 0), { x: 0, y: 0 });
  assert.deepEqual(pathAt(keys, 2), { x: 5, y: 10 });
  assert.deepEqual(pathAt(keys, 9), { x: 10, y: 20 });
});

test('goal: the bots fight each other', () => {
  let hits = 0;
  play('goal', (_, events) => (hits += events.filter((e) => e.type === 'hit').length));
  assert.ok(hits > 0);
});

test('move: the crab walks a square with WASD and comes back near the start', () => {
  const start = { ...crabs(createDemo('move', 1))[HERO_ID] };
  let far = 0;
  const demo = play('move', (d) => (far = Math.max(far, Math.hypot(crabs(d)[HERO_ID].x - start.x, crabs(d)[HERO_ID].y - start.y))));
  const end = crabs(demo)[HERO_ID];
  assert.ok(far > 40, `walked ${far}`);
  assert.ok(Math.hypot(end.x - start.x, end.y - start.y) < 15);
});

test('water: the crab leaves the sand and runs clearly faster in the water', () => {
  let sand = 0;
  let water = 0;
  play('water', (d) => {
    const c = crabs(d)[HERO_ID];
    const speed = Math.hypot(c.vx, c.vy);
    if (isInRing(c, d.world?.time ?? 0, d.world?.tide)) water = Math.max(water, speed);
    else sand = Math.max(sand, speed);
  });
  assert.ok(sand > 0 && water > sand * 1.5, `sand ${sand}, water ${water}`);
});

for (const kind of ['stab', 'slash']) {
  test(`${kind}: holding and releasing the button hits the dummies`, () => {
    let hits = 0;
    const demo = play(kind, (_, events) => (hits += events.filter((e) => e.type === 'hit' && e.mode === kind).length));
    assert.ok(hits > 0, `${kind} hits: ${hits}`);
    for (const dummy of crabs(demo).slice(1)) assert.ok(dummy.hp < dummy.maxHp, `dummy ${dummy.id} was not hit`);
  });
}

test('attack videos: words say what a hit does, while it is true', () => {
  assert.deepEqual(DEMO_STEPS.filter(hasEffectText), ['stab', 'slash', 'urchins']);
  /** @param {string} id */
  const notesOf = (id) => {
    /** @type {Set<string>} */
    const seen = new Set();
    play(id, (d, events) => {
      for (const { crab, key } of demoNotes(d)) seen.add(`${crab}:${key}`);
      for (const e of events.filter((e) => e.type === 'hit' && e.attacker === HERO_ID && d.fight?.notes === 'hits')) {
        const [hero, victim] = [crabs(d)[HERO_ID], crabs(d)[e.victim]];
        if (e.mode === 'stab') assert.ok(victim.stun > 0, 'really stunned');
        if (e.mode === 'slash') assert.ok(victim.push && hero.shield > 0, 'really pushed and guarded');
      }
    });
    return [...seen].sort();
  };
  assert.deepEqual(notesOf('stab'), ['1:stunned']);
  assert.deepEqual(notesOf('slash'), ['0:guarded', '1:pushed', '2:pushed']);
  assert.deepEqual(notesOf('urchins'), ['0:stung']);
  assert.deepEqual(notesOf('goal'), [], 'a fight between bots has no words');
});

for (const kind of /** @type {const} */ (['stab', 'slash'])) {
  test(`${kind} video: a short hold, then a long one that hits from further than a short one reaches, walking while aiming; then quick clicks that all hit`, () => {
    /** @type {{held: number, walked: number, reach: number}[]} */
    const attacks = [];
    let held = 0;
    let walked = 0;
    let hits = 0; // of the quick clicks
    let last = { x: 0, y: 0 };
    play(kind, (d, events) => {
      const hero = crabs(d)[HERO_ID];
      if (d.input?.left || d.input?.right) {
        held += DT;
        walked += Math.hypot(hero.x - last.x, hero.y - last.y);
      }
      last = { x: hero.x, y: hero.y };
      if (attacks.length > 2) hits += events.filter((e) => e.type === 'hit').length;
      if (events.some((e) => e.type === 'attack')) {
        attacks.push({ held, walked, reach: Math.min(...crabs(d).slice(1).map((v) => Math.hypot(v.x - hero.x, v.y - hero.y) - v.r)) });
        held = walked = 0;
      }
    });
    const [short, long, ...clicks] = attacks;
    assert.ok(clicks.length >= 3, `${clicks.length} clicks`);
    for (const c of clicks) assert.ok(c.held <= TUTORIAL.tapMax, `held ${c.held}`);
    assert.ok(hits >= clicks.length, `${hits} hits with ${clicks.length} clicks`);
    assert.ok(long.held > short.held * 2, `held ${short.held}, then ${long.held}`);
    for (const a of [short, long]) assert.ok(a.walked > 8, `walked ${a.walked} while aiming`);
    const reachOf = (/** @type {number} */ aimed) => attackReach(crabs(createDemo(kind, 1))[HERO_ID], kind, aimed);
    assert.ok(short.reach < reachOf(short.held));
    if (kind === 'stab') assert.ok(long.reach > reachOf(short.held), 'only the charged stab gets there');
    else assert.ok(long.reach > short.reach + 5, 'from further away');
  });
}

test('spin: turning the wheel spins through every dummy', () => {
  let spun = false;
  const demo = play('spin', (d) => (spun ||= crabs(d)[HERO_ID].spinning));
  assert.ok(spun);
  for (const dummy of crabs(demo).slice(1)) assert.ok(dummy.hp < dummy.maxHp, `dummy ${dummy.id} was not hit`);
});

test('items: walking over the shrimp heals and the claw gives fury', () => {
  const hp0 = crabs(createDemo('items', 1))[HERO_ID].hp;
  let fury = false;
  const demo = play('items', (d) => (fury ||= crabs(d)[HERO_ID].fury > 0));
  assert.equal(demo.world?.pickups.items.length, 0);
  assert.ok(crabs(demo)[HERO_ID].hp > hp0);
  assert.ok(fury);
});

test('urchins: first clip, one chases the player through the water and stings it; second, a fight against a bot with 20 around', () => {
  let stings = 0;
  let from = 0;
  const clips = new Set();
  const attackers = new Set();
  const demo = play('urchins', (d, events) => {
    const starts = !clips.has(d.fight);
    clips.add(d.fight);
    if (clips.size === 1) {
      const [hero] = crabs(d);
      from ||= hero.x;
      assert.equal(crabs(d).length, 1);
      assert.ok(isInRing(hero, 0, d.world?.tide), 'in the water');
      for (const e of events) if (e.type === 'urchin') stings++;
      if (events.some((e) => e.type === 'urchin')) assert.ok(hero.stun > 0 && hero.x > from + 60, 'after a chase');
    } else {
      if (starts) assert.equal(d.fight?.placed?.length, 20);
      for (const e of events) if (e.type === 'attack') attackers.add(e.crab);
      assert.equal(demoCue(d), null, 'no words over the mouse');
      assert.deepEqual(demoFrame(d).show, { keys: true, mouse: true });
    }
  });
  assert.equal(clips.size, 2);
  assert.equal(stings, 1);
  assert.equal(crabs(demo).length, 2);
  assert.equal(attackers.size, 2, 'both fight');
});

test('take: what a person did, written and read back, plays the same fight every time', () => {
  const input = { keys: 'wd', cursor: { x: 12, y: -3 }, left: true, right: false, wheel: true };
  assert.deepEqual(inputOf(frameOf(input)), input);
  const idle = { keys: '', cursor: { x: 0, y: 0 }, left: false, right: false, wheel: false };
  assert.deepEqual(inputOf(frameOf(idle)), idle);
  const take = normalizeTake({ level: 'hard', seed: 5, frames: Array.from({ length: 180 }, (_, i) => frameOf({ ...idle, keys: 'd', cursor: { x: 400, y: 180 }, right: i % 40 < 5 })) });
  assert.deepEqual(normalizeTake(JSON.parse(formatTake(take))), take);
  assert.equal(takeTime(take), 3);
  const end = () => {
    const demo = createClipDemo(takeClip(take), '');
    for (let i = 0; i < 170; i++) stepDemo(demo, DT);
    return crabs(demo).map((/** @type {any} */ c) => [c.x, c.y, c.hp]);
  };
  assert.deepEqual(end(), end());
});

test('take: a later start shows the same fight from there on', () => {
  const frames = Array.from({ length: 240 }, (_, i) => ` 400 180 ${i % 40 < 5 ? 'r' : ''}`);
  const at = (/** @type {number} */ start) => {
    const demo = createClipDemo(takeClip(normalizeTake({ level: 'hard', seed: 5, start, frames })), '');
    assert.ok(Math.abs(demo.time - start) < 1e-6);
    while (demo.time < 3.5) stepDemo(demo, DT);
    return crabs(demo).map((/** @type {any} */ c) => [c.x, c.y, c.hp]);
  };
  assert.deepEqual(at(2), at(0));
  assert.throws(() => normalizeTake({ level: 'hard', seed: 5, start: 4, frames }), /start/);
});

test('take: bad data fails saying what was expected', () => {
  const good = { level: 'normal', seed: 1, frames: [' 0 0 '] };
  assert.doesNotThrow(() => normalizeTake(good));
  assert.throws(() => normalizeTake({ ...good, level: 'boss' }), /level/);
  assert.throws(() => normalizeTake({ ...good, seed: 'x' }), /seed/);
  assert.throws(() => normalizeTake({ ...good, frames: [] }), /frames/);
  assert.throws(() => normalizeTake({ ...good, frames: ['q 1 2 '] }), /frame/);
});

test('a video with two clips plays both, then starts over with the first', () => {
  const demo = createDemo('urchins', 1);
  const first = demo.fight;
  while (!stepDemo(demo, DT).cut);
  assert.equal(demo.fight, first?.then);
  while (!stepDemo(demo, DT).restarted);
  assert.equal(demo.fight, first);
});

test('each trial has its own video: a bot plays it from the start, and it starts over with the same trial', () => {
  for (const kind of TRIAL_KINDS) {
    const demo = createDemo(trialStep(kind), 1);
    for (let round = 0; round < 2; round++) {
      assert.equal(demo.match?.trial?.kind, kind);
      assert.ok((demo.match?.trial?.time ?? -1) >= 0, 'the trial starts under way');
      while (!stepDemo(demo, DT).restarted);
    }
  }
});

test('race: the goal it tells is the goal of every trial', () => {
  for (const kind of TRIAL_KINDS) assert.equal(/** @type {any} */ (TRIALS)[kind].goal, TRIAL_GOAL, kind);
});

test('race: the player gets all the krill first; places come in order; it ends with one crab unfinished, then the rows sort', () => {
  assert.deepEqual(raceAt(0).racers.map((r) => [r.score, r.place]), [[0, null], [0, null], [0, null]]);
  /** @type {number[]} */
  const arrivals = [];
  for (let t = 0; t <= RACE_DEMO.duration; t += DT) {
    raceAt(t).racers.forEach((r, i) => {
      if (r.place !== null && !arrivals.includes(i)) arrivals.push(i);
    });
  }
  assert.deepEqual(arrivals, [HERO_ID, 1, 2]);
  const end = raceAt(RACE_DEMO.duration);
  assert.equal(end.sorted, 1);
  assert.deepEqual(end.racers.map((r) => r.row), [0, 1, 2], 'rows in ranking order');
  assert.deepEqual(end.racers.map((r) => r.score === TRIAL_GOAL), [true, true, false]);
});

test('cards: in ranking order: the player clicks a card first, then each bot takes one, the last gets what is left', () => {
  /** @type {number[]} */
  const turns = [];
  const demo = play('cards', (d) => {
    if (turns[turns.length - 1] !== pickTurn(d)) turns.push(pickTurn(d));
  });
  assert.deepEqual(turns, [0, 1, 2, CARD_PLACES]);
  const mine = cardAt(CARD_DEMO.path[CARD_DEMO.path.length - 1]);
  assert.notEqual(mine, null);
  assert.equal(demo.picks[/** @type {number} */ (mine)], 0);
  assert.deepEqual([...demo.picks].sort(), [0, 1, 2]);
  assert.equal(cardAt({ x: -100, y: -100 }), null);
});

test('the player\'s crab carries the given name; the others none', () => {
  const demo = createDemo('slash', 1, 'You');
  assert.deepEqual(crabs(demo).map((c) => c.name), ['You', '', '']);
});

/**
 * The cues a video shows, in order, without repeats.
 * @param {string} id
 */
function cuesOf(id) {
  /** @type {(string | null)[]} */
  const seen = [];
  play(id, (d) => {
    const cue = demoCue(d);
    if (cue !== seen[seen.length - 1]) seen.push(cue);
  });
  return seen.filter(Boolean);
}

test('cues: "hold" while a button is down, then "release"; "click" for the quick ones; the wheel; the card click', () => {
  assert.deepEqual(cuesOf('stab'), ['hold', 'release', 'hold', 'hold-more', 'release', 'click', 'click', 'click']);
  assert.deepEqual(cuesOf('slash'), ['hold', 'release', 'hold', 'hold-more', 'release', 'click']);
  assert.deepEqual(cuesOf('spin'), ['wheel']);
  assert.deepEqual(cuesOf('cards'), ['click']);
  assert.deepEqual(cuesOf('move'), []);
});

test('trial videos: the bot clicks in the click trials; in the key trials its keys light as its crab moves', () => {
  for (const kind of TRIAL_KINDS) {
    const demo = createDemo(trialStep(kind), 3);
    const byKeys = TRIAL_DEMO.keyTrials.includes(kind);
    assert.deepEqual(demoFrame(demo).show, { keys: byKeys, mouse: !byKeys });
    let clicks = 0;
    let keys = '';
    while (!stepDemo(demo, DT).restarted) {
      if (demoCue(demo) === 'click') clicks++;
      keys += demo.input?.keys ?? '';
    }
    if (byKeys) assert.ok(keys.includes('w') || keys.includes('s'), `${kind}: no keys lit`);
    else assert.ok(clicks > 0, `${kind}: no clicks shown`);
  }
});

test('pairs video: two wrong pairs (red-blue, blue-green), the blues, then from memory until the board is clear; the golden pair next to last', async () => {
  const { pairsTimeline } = await import('../source/src/tutorial/demos.js');
  const { GOLD_PAIR, dealBoard } = await import('../source/src/systems/trials/pairs.js');
  const { createRng } = await import('../source/src/core/rng.js');
  const { TUTORIAL } = await import('../source/src/config.js');
  for (let seed = 1; seed <= 200; seed++) {
    const board = dealBoard(seed, 0, 0);
    const flips = pairsTimeline(board, createRng(seed));
    assert.deepEqual(flips.slice(0, 6).map((f) => board[f.i]), [0, 1, 1, 2, 1, 1], 'red-blue, blue-green, blue-blue');
    for (let k = 1; k < flips.length; k++) assert.ok(flips[k].at - flips[k - 1].at >= TUTORIAL.pairs.flipGap - 1e-9, 'one card at a time');
    // Replay the turns: a card is never flipped once gone, the first pair is the third turn, all go.
    const gone = new Set();
    /** @type {number[]} */
    const found = [];
    for (let k = 0; k < flips.length; k += 2) {
      const [a, b] = [flips[k].i, flips[k + 1].i];
      assert.ok(a !== b && !gone.has(a) && !gone.has(b));
      if (board[a] === board[b]) {
        gone.add(a).add(b);
        found.push(board[a]);
      }
      if (k < 4) assert.equal(gone.size, 0, 'the first two turns miss');
    }
    assert.equal(gone.size, board.length);
    assert.equal(found[found.length - 2], GOLD_PAIR, 'the golden pair is the next to last found');
  }
});

test('pairs video: played with the real rules, the player clears the board one flip at a time', () => {
  const demo = createDemo(trialStep('pairs'), 5);
  const player = () => /** @type {any} */ (demo.match?.trial?.players[0]);
  assert.equal(player().bot, null, 'a scripted person, not a bot');
  const flips = demo.flips.length; // the video starts over with a new board at the end
  let clicks = 0;
  let wasClick = false;
  let boards = 0;
  while (!stepDemo(demo, DT).restarted) {
    const click = demoCue(demo) === 'click' && demo.input?.left === true;
    if (click && !wasClick) clicks++;
    wasClick = click;
    boards = player().state.boards;
  }
  assert.equal(clicks, flips);
  assert.equal(boards, 1, 'the board was cleared');
});

test('aim video: the first knife misses, then four hit (searched on many targets)', async () => {
  const { aimTimeline } = await import('../source/src/tutorial/demos.js');
  const { createAimPlayer } = await import('../source/src/systems/trials/aim.js');
  const { TRIALS } = await import('../source/src/config.js');
  for (let seed = 1; seed <= 100; seed++) {
    const throws = aimTimeline(createAimPlayer(seed, HERO_ID));
    assert.deepEqual(throws.map((a) => a.hit), [false, ...Array(TRIALS.aim.goal).fill(true)]);
    for (let k = 1; k < throws.length; k++) assert.ok(throws[k].at > throws[k - 1].at);
  }
});

test('aim video: played with the real rules, krill only for the knives that land in it', () => {
  const demo = createDemo(trialStep('aim'), 4);
  const player = () => /** @type {any} */ (demo.match?.trial?.players[0]);
  assert.equal(player().bot, null, 'a scripted person, not a bot');
  /** @type {{x: number, hit: boolean, score: number}[]} */
  const landed = [];
  let throws = 0;
  while (!stepDemo(demo, DT).restarted) {
    const s = player().state;
    if (s.throws === throws) continue;
    throws = s.throws;
    landed.push({ x: s.stuck.x, hit: s.stuck.hit, score: player().score });
  }
  assert.deepEqual(landed.map((l) => l.hit), [false, true, true, true, true]);
  assert.deepEqual(landed.map((l) => l.score), [0, 1, 2, 3, 4], 'krill comes with the hits only');
  assert.ok(Math.abs(landed[0].x) > 0.5, 'the miss lands well off the krill');
  for (const l of landed.slice(1)) assert.ok(Math.abs(l.x) < 0.1, 'the hits land in the krill');
});

test('simon video: the pointer clicks each shell of the sequence and waits off the shells while it shows', async () => {
  const { TRIALS } = await import('../source/src/config.js');
  const { litShell, shellAt } = await import('../source/src/systems/trials/simon.js');
  const demo = createDemo(trialStep('simon'), 6);
  assert.equal(demoFrame(demo).pointer, true);
  const trial = /** @type {any} */ (demo.match?.trial);
  const player = () => trial.players[0];
  assert.equal(player().bot, null, 'a scripted person, not a bot');
  let lastClick = null;
  while (!stepDemo(demo, DT).restarted) {
    const s = player().state;
    const at = /** @type {any} */ (demo.input).cursor;
    if (s.last && s.last !== lastClick) {
      lastClick = s.last;
      assert.equal(shellAt(at.x, at.y), s.last.shell, 'the click is on the pointed shell');
    }
    if (litShell(trial.seed, s, trial.time) >= 0) assert.equal(shellAt(at.x, at.y), -1, 'no shell hidden while the sequence lights');
  }
  assert.equal(player().score, TRIALS.simon.goal);
});

test('reflex video: it clicks after "Click!" shows, with the pointer on the button under the text', async () => {
  const { TRIALS } = await import('../source/src/config.js');
  const demo = createDemo(trialStep('reflex'), 6);
  assert.equal(demoFrame(demo).pointer, true);
  const trial = /** @type {any} */ (demo.match?.trial); // the video starts over with a new trial at the end
  const player = () => trial.players[0];
  assert.equal(player().bot, null, 'a scripted person, not a bot');
  const spot = TRIALS.reflex.spot;
  let clicks = 0;
  while (!stepDemo(demo, DT).restarted) {
    if (!demo.input?.left) continue;
    clicks++;
    const at = demo.input.cursor;
    assert.ok(Math.hypot(at.x - spot.x, at.y - spot.y) < spot.radius, 'on the button');
    assert.ok(at.y - spot.y > 20, 'under the text');
  }
  assert.ok(clicks > 0);
  assert.equal(player().score, TRIALS.reflex.goal);
  assert.equal(player().state.earlyAt, null, 'never too soon');
});
