// Online match, host-authoritative:
// - the host runs systems/match.js (combat and trials) with its own input, the guests' inputs and
//   the bots. During combat it broadcasts binary snapshots (net/snapshot.js) at NET.sendHz plus the
//   step events (sounds, sparks); phase changes and trial progress go as messages (net/match-sync.js),
//   and every card pick (its own, the bots', the guests' it accepted) as a 'card-pick' message.
// - guests send their intent (combat), their trial actions (each with its trial time) or the card
//   they want, draw the snapshots smoothly and play their own trial locally, so it answers at once.
// Everyone builds the same world from the host's lineup, so crab ids match. Esc leaves the room.

import { MATCH } from '../config.js';
import { clamp, damp } from '../core/math.js';
import { createRng } from '../core/rng.js';
import { aimAttack, idleIntent } from '../entities/crab.js';
import { emitMatchEvents } from '../scenes/bus-events.js';
import { createEffects, drawWorld } from '../scenes/play-render.js';
import { drawPhase } from '../scenes/trial-render.js';
import { botIntent, createBrain } from '../systems/bot.js';
import { createHumanControls, readHumanIntent, readTrialInput } from '../systems/controls.js';
import { createMatch, followMatch, matchSummary, pickMatchCard, stepMatch } from '../systems/match.js';
import { applyTrialCursors, applyTrialProgress, trialAct, trialControl, trialCursors, trialPlayer, trialProgress, trialRules } from '../systems/trial.js';
import { isOver, ranking } from '../systems/world.js';
import { createCardPicker } from '../ui/card-picker.js';
import { createRoundHud } from '../ui/round-hud.js';
import { applyPhaseMessage, phaseMessage } from './match-sync.js';
import { NET, leaveRoom, session } from './session.js';
import { applySnapshot, decodeSnapshot, encodeSnapshot, extrapolate } from './snapshot.js';

/** @typedef {{seed: number, lineup: import('../systems/lineup.js').Entry[], trials: string[], combatTime?: number, cardsPerPlayer?: number}} StartData  trials, combatTime and cardsPerPlayer: the room admin's choice. */

/** Most trial actions one guest message may carry (more are dropped). */
const MAX_ACTIONS = 8;

/** Combat events the host forwards to guests (sounds, sparks). */
const WORLD_EVENTS = new Set(['attack', 'hit', 'pickup', 'urchin', 'death']);

/**
 * Host: a guest's intent message, cleaned (never trust guests).
 * @param {any} d
 * @param {import('../entities/crab.js').Intent} into
 */
export function readGuestIntent(d, into) {
  into.moveX = clamp(Number(d?.mx) || 0, -1, 1);
  into.moveY = clamp(Number(d?.my) || 0, -1, 1);
  into.aim = Number.isFinite(Number(d?.aim)) ? Number(d.aim) : into.aim;
  into.spin = d?.spin === true;
  into.spinDir = d?.dir === -1 ? -1 : 1;
  into.preview = d?.pv === 'stab' || d?.pv === 'slash' ? d.pv : null; // the host times the aiming (charge) from it
  // Attacks are latched until the host's next step uses them.
  into.stab = into.stab || d?.stab === true;
  into.slash = into.slash || d?.slash === true;
  return into;
}

/** @param {import('../main.js').Game} game */
export function createOnlinePlayScene(game) {
  const hint = /** @type {HTMLElement} */ (document.querySelector('[data-net-hud]'));
  const hud = createRoundHud(game);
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
  /** @type {{x: number, y: number}[]} Guests: snapshot position of each crab. */
  let targets = [];
  /** @type {Map<number, {x: number, y: number}>} Guests: snapshot position of each urchin, by id. */
  let urchinTargets = new Map();
  /** @type {import('../entities/crab.js').GameEvent[]} Host: events since the last snapshot. */
  let pending = [];
  /** @type {(() => void)[]} */ let unsubscribe = [];
  let selfId = 0;
  let tick = 0;
  let lastTick = -1;
  let sendTimer = 0;
  let inputTimer = 0;
  let sentKey = '';
  /** Host: the trial progress guests last got (sent again only when it changes). */
  let sentProgress = '';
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

  /** @param {ReturnType<typeof ranking>} results */
  function finish(results) {
    if (finished) return;
    finished = true;
    game.scenes.switch(game.sceneList.results, { ranking: results, selfId });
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
        else if (crab.id === selfId) intents.set(crab.id, readHumanIntent(controls, game.input, crab, dt));
        else intents.set(crab.id, guestIntents.get(crab.id) ?? { ...idleIntent(), aim: crab.aim });
      }
    } else if (match.phase === 'trial' && match.trial) {
      play(trialControl(match.trial, selfId, readTrialInput(game.input, dt), true).events);
    }
    const wasCombat = match.phase === 'combat';
    const events = stepMatch(match, intents, dt, rng);
    if (wasCombat) for (const intent of guestIntents.values()) intent.stab = intent.slash = false; // used once
    hostPicks(events.filter((e) => e.type === 'card-pick'));
    play(events.filter((e) => e.type !== 'card-pick'));
    for (const e of events) {
      if (WORLD_EVENTS.has(e.type)) {
        const { type, crab, victim, kind, mode, x, y } = /** @type {import('../entities/crab.js').GameEvent} */ (e);
        pending.push({ type, crab, victim, kind, mode, x, y });
      }
    }

    sendTimer -= dt;
    if (wasCombat && sendTimer <= 0) {
      sendTimer = 1 / NET.sendHz;
      room.sendBinary(encodeSnapshot(world, ++tick));
      if (pending.length) room.send('events', pending);
      pending = [];
    }
    if (events.some((e) => e.type === 'phase')) {
      sentProgress = '';
      room.send('phase', phaseMessage(match));
    }
    if (match.phase === 'trial' && match.trial) {
      const progress = trialProgress(match.trial);
      const key = JSON.stringify(progress);
      if (key !== sentProgress) {
        sentProgress = key;
        room.send('trial', progress);
      }
      if (trialRules(match.trial.kind).cursors && cursorTick(dt)) room.send('cursors', trialCursors(match.trial));
    }
    if (isOver(world)) {
      overTime += dt;
      if (overTime >= MATCH.endDelay) {
        const results = ranking(world);
        room.send('end', { ranking: results });
        finish(results);
      }
    }
  }

  /** Guest: send the own intent when it changes (rate-limited; attacks are sent at once). @param {number} dt */
  function guestCombat(dt) {
    const { world } = match;
    const me = world.crabs[selfId];
    const intent = readHumanIntent(controls, game.input, me, dt);
    me.preview = intent.preview; // drawn locally, with the charge counted locally too
    aimAttack(me, intent.preview, dt);
    const msg = { mx: intent.moveX, my: intent.moveY, aim: Number(intent.aim.toFixed(3)), spin: intent.spin, dir: intent.spinDir, stab: intent.stab, slash: intent.slash, pv: intent.preview };
    const key = JSON.stringify(msg);
    inputTimer -= dt;
    // Attack messages always go out (two stabs in a row look the same); the rest only on change.
    if (intent.stab || intent.slash || (key !== sentKey && inputTimer <= 0)) {
      sentKey = key;
      inputTimer = 1 / NET.inputHz;
      room.send('input', msg, room.hostId);
    }
    extrapolate(world, dt);
    world.crabs.forEach((c, i) => {
      const t = targets[i];
      if (!t) return;
      c.x = damp(c.x, t.x, NET.smoothing, dt);
      c.y = damp(c.y, t.y, NET.smoothing, dt);
    });
    for (const u of world.urchins.items) {
      const t = urchinTargets.get(u.id);
      if (!t) continue;
      u.x = damp(u.x, t.x, NET.smoothing, dt);
      u.y = damp(u.y, t.y, NET.smoothing, dt);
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
      tick = 0;
      lastTick = -1;
      sendTimer = 0;
      inputTimer = 0;
      sentKey = '';
      sentProgress = '';
      cursorTimer = 0;
      sentCursor = '';
      overTime = 0;
      pending = [];
      effects = createEffects();
      controls = createHumanControls();
      rng = createRng(data.seed);
      match = createMatch(data.lineup, data.trials, data.combatTime, data.cardsPerPlayer);
      targets = match.world.crabs.map((c) => ({ x: c.x, y: c.y }));
      urchinTargets.clear();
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
          room.on('input', (d, from) => {
            const id = crabOf.get(from);
            if (id === undefined || id === selfId) return;
            guestIntents.set(id, readGuestIntent(d, guestIntents.get(id) ?? idleIntent()));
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
            if (snap.tick <= lastTick) return; // out of date
            lastTick = snap.tick;
            targets = applySnapshot(match.world, snap);
            urchinTargets = new Map(snap.urchins.map((u) => [u.id, u]));
          }),
          room.on('events', (d, from) => from === room.hostId && Array.isArray(d) && play(d)),
          room.on('phase', (d, from) => from === room.hostId && applyPhaseMessage(match, d)),
          room.on('card-pick', (d, from) => from === room.hostId && play(pickMatchCard(match, Number(d?.crab), Number(d?.card)))),
          room.on('trial', (d, from) => from === room.hostId && match.trial && play(applyTrialProgress(match.trial, d))),
          room.on('cursors', (d, from) => from === room.hostId && match.trial && applyTrialCursors(match.trial, d, selfId)),
          room.on('end', (d, from) => from === room.hostId && finish(d?.ranking ?? []))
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
      effects.update(dt, match.world.crabs);
      if (!finished) {
        hud.update(match, selfId);
        picker.update(match, selfId);
      }
    },
    render(/** @type {CanvasRenderingContext2D} */ ctx) {
      drawWorld(ctx, match.world, effects, selfId);
      drawPhase(ctx, match, selfId, (key) => game.t(key), game.input.pointer);
      game.debug.setEntityCount(match.world.crabs.length + match.world.pickups.items.length);
    },
    debugState: () => ({
      room: session.room?.code ?? null,
      isHost: session.room?.isHost ?? false,
      self: selfId,
      time: match ? Number(match.world.time.toFixed(2)) : null,
      ...(match ? matchSummary(match, selfId) : {}),
      crabs: match?.world.crabs.map((c) => ({ id: c.id, name: c.name, x: Math.round(c.x), y: Math.round(c.y), hp: Math.round(c.hp), maxHp: c.maxHp, alive: c.alive, spinning: c.spinning, chains: c.chains > 0, stats: c.stats })) ?? []
    })
  };
}
