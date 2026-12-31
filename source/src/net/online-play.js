// Online match, host-authoritative:
// - the host runs systems/match.js (combat and trials) with its own input, the guests' inputs and
//   the bots. During combat it broadcasts binary snapshots (net/snapshot.js) at NET.sendHz, with
//   the step events in them (sounds, sparks); phase changes (net/match-sync.js), what changed in a
//   trial (net/changes.js) and every card pick (its own, the bots', the guests' it accepted) go as
//   messages.
// - guests send their intent (combat, net/input-message.js, only when it changes), their trial actions (each with its trial time) or the card
//   they want, draw the snapshots smoothly, move the urchins by the host's own rules and play their own trial locally, so it answers at once.
// Everyone builds the same world from the host's lineup, so crab ids match. Esc leaves the room.

import { MATCH } from '../config.js';
import { damp } from '../core/math.js';
import { createRng } from '../core/rng.js';
import { aimAttack, idleIntent } from '../entities/crab.js';
import { emitMatchEvents } from '../scenes/bus-events.js';
import { createMatchPainter } from '../scenes/match-render.js';
import { createEffects } from '../scenes/play-render.js';
import { botIntent, createBrain } from '../systems/bot.js';
import { toCanvas } from '../systems/arena-view.js';
import { createHumanControls, readHumanIntent, readTrialInput } from '../systems/controls.js';
import { createMatch, followMatch, matchSummary, pickMatchCard, stepMatch } from '../systems/match.js';
import { cleanStats } from '../systems/stats.js';
import { applyTrialCursors, applyTrialProgress, trialAct, trialControl, trialCursors, trialPlayer, trialProgress, trialRules } from '../systems/trial.js';
import { followUrchins } from '../systems/urchins.js';
import { aliveCrabs, isOver, ranking } from '../systems/world.js';
import { createCardPicker } from '../ui/card-picker.js';
import { createRoundHud } from '../ui/round-hud.js';
import { sameBytes } from './bytes.js';
import { createChanges } from './changes.js';
import { encodeInput, readGuestIntent } from './input-message.js';
import { applyPhaseMessage, phaseMessage } from './match-sync.js';
import { NET, leaveRoom, session } from './session.js';
import { applySnapshot, createSnapshotWriter, decodeSnapshot, extrapolate } from './snapshot.js';

/** @typedef {{seed: number, lineup: import('../systems/lineup.js').Entry[], trials: string[], combatTime?: number, cardsPerPlayer?: number, urchinsOn?: boolean, urchinRound?: number}} StartData  trials and the rest: the room admin's choice. */

/** Most trial actions one guest message may carry (more are dropped). */
const MAX_ACTIONS = 8;

/** @param {import('../main.js').Game} game */
export function createOnlinePlayScene(game) {
  const hint = /** @type {HTMLElement} */ (document.querySelector('[data-net-hud]'));
  const hud = createRoundHud(game);
  const painter = createMatchPainter();
  const picker = createCardPicker(game, (card) => {
    if (room.isHost) hostPicks(pickMatchCard(match, selfId, card));
    else room.send('card-want', { card }, room.hostId);
  });

  /** @type {import('./room.js').Room} */ let room;
  /** @type {import('../systems/match.js').Match} */ let match;
  /** @type {import('../core/rng.js').Rng} */ let rng;
  let effects = createEffects();
  let controls = createHumanControls();
  /** @type {Map<number, import('../systems/bot.js').Brain>} Host: bot brains by crab id. */
  const brains = new Map();
  /** @type {Map<string, number>} Room id -> crab id. */
  const crabOf = new Map();
  /** @type {Map<number, import('../entities/crab.js').Intent>} Host: latest intent per guest crab. */
  const guestIntents = new Map();
  /** @type {Map<number, import('../entities/crab.js').Intent>} */
  const intents = new Map();
  /** @type {({x: number, y: number} | null)[]} Guests: snapshot position of each crab. */
  let targets = [];
  /** @type {Map<number, {x: number, y: number}>} Guests: how far each urchin is from its place in the last snapshot, by id: worn off little by little while it moves on. */
  let urchinFixes = new Map();
  /** Host: writes this match's snapshots. */
  let snapshots = createSnapshotWriter();
  /** Host: the trial progress and the pointers guests already have. */
  const progressSent = createChanges();
  const cursorsSent = createChanges();
  /** @type {(() => void)[]} */ let unsubscribe = [];
  let selfId = 0;
  /** Guests: world time of the last snapshot. */
  let lastTime = -1;
  let sendTimer = 0;
  let inputTimer = 0;
  /** @type {Uint8Array | null} Guests: the last input sent. */
  let sentInput = null;
  /** Pointer updates (trials that show them): seconds to the next one, and the last one sent. */
  let cursorTimer = 0;
  let sentCursor = '';
  let overTime = 0;
  let finished = false;

  /** @param {{type: string, crab?: number}[]} events */
  function play(events) {
    emitMatchEvents(game.events, events, selfId);
    effects.add(/** @type {import('../entities/crab.js').GameEvent[]} */ (events));
  }

  /**
   * Host: cards just taken: their sounds here, and the picks to every guest.
   * @param {{type: string, crab?: number, card?: number}[]} events
   */
  function hostPicks(events) {
    play(events);
    for (const e of events) if (e.type === 'card-pick') room.send('card-pick', { crab: e.crab, card: e.card });
  }

  /** @param {ReturnType<typeof ranking>} results @param {import('../systems/stats.js').Stats | null} stats */
  function finish(results, stats) {
    if (finished) return;
    finished = true;
    game.scenes.switch(game.sceneList.results, { ranking: results, stats, selfId });
  }

  /** Host: one match step with every crab's intent (combat) or the own click (trial). @param {number} dt */
  function hostStep(dt) {
    const { world } = match;
    intents.clear();
    if (match.phase === 'combat') {
      for (const crab of world.crabs) {
        if (!crab.alive) continue;
        const brain = brains.get(crab.id);
        if (brain) intents.set(crab.id, botIntent(brain, crab, world.crabs, world.pickups.items, dt, rng, world.urchins.items));
        else if (crab.id === selfId) intents.set(crab.id, readHumanIntent(controls, game.input, toCanvas(crab), dt));
        else intents.set(crab.id, guestIntents.get(crab.id) ?? { ...idleIntent(), aim: crab.aim });
      }
    } else if (match.phase === 'trial' && match.trial) {
      play(trialControl(match.trial, selfId, readTrialInput(game.input, dt), true).events);
    }
    const wasCombat = match.phase === 'combat';
    const events = stepMatch(match, intents, dt, rng);
    if (wasCombat) for (const intent of guestIntents.values()) intent.stab = intent.slash = intent.emote = false; // used once
    hostPicks(events.filter((e) => e.type === 'card-pick'));
    play(events.filter((e) => e.type !== 'card-pick'));
    const newPhase = events.some((e) => e.type === 'phase');
    if (wasCombat) {
      snapshots.add(/** @type {import('../entities/crab.js').GameEvent[]} */ (events));
      sendTimer -= dt;
      // The end of a combat goes at once: nothing else would tell guests how it was left.
      if (sendTimer <= 0 || newPhase) {
        sendTimer = 1 / NET.sendHz;
        room.sendBinary(snapshots.write(world));
      }
    }
    if (newPhase) {
      progressSent.reset();
      cursorsSent.reset();
      room.send('phase', phaseMessage(match));
    }
    if (match.phase === 'trial' && match.trial) {
      const { p, s } = trialProgress(match.trial);
      const players = progressSent.of(p);
      const shared = s !== null && progressSent.isNew('shared', s);
      if (players.length || shared) room.send('trial', { p: players, ...(shared && { s }) });
      if (trialRules(match.trial.kind).cursors && cursorTick(dt)) {
        const cursors = cursorsSent.of(trialCursors(match.trial));
        if (cursors.length) room.send('cursors', cursors);
      }
    }
    if (isOver(world)) {
      overTime += dt;
      if (overTime >= MATCH.endDelay) {
        const results = ranking(world);
        room.send('end', { ranking: results, stats: match.stats });
        finish(results, match.stats);
      }
    }
  }

  /** Guest: send the own intent when it changes (rate-limited; attacks are sent at once). @param {number} dt */
  function guestCombat(dt) {
    const { world } = match;
    const me = world.crabs[selfId];
    const intent = readHumanIntent(controls, game.input, toCanvas(me), dt);
    me.preview = intent.preview; // drawn locally, with the charge counted locally too
    aimAttack(me, intent.preview, dt);
    const input = encodeInput(intent);
    inputTimer -= dt;
    // Attack and emote messages always go out (two stabs in a row look the same); the rest only on change.
    if (intent.stab || intent.slash || intent.emote || (!sameBytes(input, sentInput) && inputTimer <= 0)) {
      sentInput = input;
      inputTimer = 1 / NET.inputHz;
      room.sendBinary(input, room.hostId);
    }
    extrapolate(world, dt);
    world.crabs.forEach((c, i) => {
      const t = targets[i];
      if (!t) return;
      c.x = damp(c.x, t.x, NET.smoothing, dt);
      c.y = damp(c.y, t.y, NET.smoothing, dt);
    });
    followUrchins(world.urchins.items, aliveCrabs(world), dt, world.time, world.tide);
    for (const u of world.urchins.items) {
      const fix = urchinFixes.get(u.id);
      if (!fix) continue;
      const left = { x: damp(fix.x, 0, NET.smoothing, dt), y: damp(fix.y, 0, NET.smoothing, dt) };
      u.x += fix.x - left.x;
      u.y += fix.y - left.y;
      urchinFixes.set(u.id, left);
    }
  }

  /** Pointer updates go out NET.cursorHz times per second. @param {number} dt */
  function cursorTick(dt) {
    cursorTimer -= dt;
    if (cursorTimer > 0) return false;
    cursorTimer = 1 / NET.cursorHz;
    return true;
  }

  /** Guest: combat input, or the own trial played locally (its actions go to the host). @param {number} dt */
  function guestStep(dt) {
    if (match.phase === 'combat') guestCombat(dt);
    else if (match.phase === 'trial' && match.trial) {
      const { events, actions } = trialControl(match.trial, selfId, readTrialInput(game.input, dt), false);
      if (actions.length) room.send('trial-act', actions, room.hostId);
      play(events);
      const cursor = trialPlayer(match.trial, selfId)?.cursor;
      if (trialRules(match.trial.kind).cursors && cursor && cursorTick(dt)) {
        const key = `${Math.round(cursor.x)},${Math.round(cursor.y)}`;
        if (key !== sentCursor) {
          sentCursor = key;
          room.send('trial-cursor', { x: Math.round(cursor.x), y: Math.round(cursor.y) }, room.hostId);
        }
      }
    }
    followMatch(match, dt);
  }

  return {
    name: 'online',
    /** @param {StartData} data */
    enter(data) {
      const current = session.room;
      if (!current || !data?.lineup?.length) {
        game.scenes.switch(game.sceneList.lobby);
        return;
      }
      room = current;
      finished = false;
      lastTime = -1;
      sendTimer = 0;
      inputTimer = 0;
      sentInput = null;
      progressSent.reset();
      cursorsSent.reset();
      cursorTimer = 0;
      sentCursor = '';
      overTime = 0;
      snapshots = createSnapshotWriter();
      effects = createEffects();
      controls = createHumanControls();
      rng = createRng(data.seed);
      match = createMatch(data.lineup, data.trials, data.combatTime, data.cardsPerPlayer, data.urchinsOn, data.urchinRound);
      targets = match.world.crabs.map((c) => ({ x: c.x, y: c.y }));
      urchinFixes.clear();
      brains.clear();
      crabOf.clear();
      guestIntents.clear();
      data.lineup.forEach((e, i) => {
        if (e.bot) brains.set(i, createBrain(e.level ?? 'normal'));
        else crabOf.set(e.id, i);
      });
      selfId = crabOf.get(room.selfId) ?? -1;

      if (room.isHost) {
        unsubscribe.push(
          room.onBinary((bytes, from) => {
            const id = crabOf.get(from);
            if (id === undefined || id === selfId) return;
            guestIntents.set(id, readGuestIntent(bytes, guestIntents.get(id) ?? idleIntent()));
          }),
          room.on('trial-act', (d, from) => {
            const id = crabOf.get(from);
            if (id === undefined || id === selfId || match.phase !== 'trial' || !match.trial || !Array.isArray(d)) return;
            // Its sounds play on the guest's machine.
            for (const action of d.slice(0, MAX_ACTIONS)) trialAct(match.trial, id, action, NET.trialSlack);
          }),
          room.on('card-want', (d, from) => {
            const id = crabOf.get(from);
            if (id !== undefined && id !== selfId) hostPicks(pickMatchCard(match, id, Number(d?.card))); // checked: its turn, a free card
          }),
          room.on('trial-cursor', (d, from) => {
            const id = crabOf.get(from);
            if (id !== undefined && id !== selfId && match.trial) applyTrialCursors(match.trial, [[id, d?.x, d?.y]], selfId);
          })
        );
      } else {
        unsubscribe.push(
          room.onBinary((bytes, from) => {
            if (from !== room.hostId) return;
            const snap = decodeSnapshot(bytes);
            if (snap.time <= lastTime) return; // out of date
            lastTime = snap.time;
            const { world } = match;
            const places = applySnapshot(world, snap);
            targets = places.crabs;
            if (places.urchins) {
              const drawn = new Map(world.urchins.items.map((u) => [u.id, u]));
              urchinFixes = new Map(places.urchins.map(({ id, x, y }) => [id, { x: x - (drawn.get(id)?.x ?? x), y: y - (drawn.get(id)?.y ?? y) }]));
            }
            play(snap.events);
          }),
          room.on('phase', (d, from) => from === room.hostId && applyPhaseMessage(match, d)),
          room.on('card-pick', (d, from) => from === room.hostId && play(pickMatchCard(match, Number(d?.crab), Number(d?.card)))),
          room.on('trial', (d, from) => from === room.hostId && match.trial && play(applyTrialProgress(match.trial, d))),
          room.on('cursors', (d, from) => from === room.hostId && match.trial && applyTrialCursors(match.trial, d, selfId)),
          room.on('end', (d, from) => from === room.hostId && finish(Array.isArray(d?.ranking) ? d.ranking : [], cleanStats(d?.stats, match.world.crabs.length)))
        );
      }
      game.ui.show(null);
      hint.hidden = false;
    },
    exit() {
      unsubscribe.forEach((off) => off());
      unsubscribe = [];
      hint.hidden = true;
      hud.hide();
      picker.hide();
    },
    update(/** @type {number} */ dt) {
      if (game.input.pressed('pause')) {
        leaveRoom();
        game.scenes.switch(game.sceneList.lobby);
        return;
      }
      if (room.isHost) hostStep(dt);
      else guestStep(dt);
      effects.update(dt, match.world.crabs, match.world.urchins.items);
      if (!finished) {
        hud.update(match, selfId);
        picker.update(match, selfId);
      }
    },
    render(/** @type {CanvasRenderingContext2D} */ ctx) {
      painter.draw(ctx, match, effects, selfId, (key) => game.t(key), game.input.pointer, picker.map);
      game.debug.setEntityCount(match.world.crabs.length + match.world.pickups.items.length);
    },
    debugState: () => ({
      room: session.room?.code ?? null,
      isHost: session.room?.isHost ?? false,
      self: selfId,
      time: match ? Number(match.world.time.toFixed(2)) : null,
      ...(match ? matchSummary(match, selfId) : {}),
      crabs: match?.world.crabs.map((c) => ({ id: c.id, name: c.name, x: Math.round(c.x), y: Math.round(c.y), hp: Math.round(c.hp), maxHp: c.maxHp, alive: c.alive, spinning: c.spinning, chains: c.chains > 0, stats: c.stats })) ?? [],
      pickups: match?.world.pickups.items.length ?? 0,
      urchins: match?.world.urchins.items.map((u) => ({ id: u.id, x: Math.round(u.x), y: Math.round(u.y) })) ?? []
    })
  };
}
