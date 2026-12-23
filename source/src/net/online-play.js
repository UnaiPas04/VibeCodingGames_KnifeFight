// Online combat, host-authoritative:
// - the host runs systems/world.js with its own input, the guests' inputs and the bots, and
//   broadcasts binary snapshots (net/snapshot.js) at NET.sendHz plus the step events (sounds, sparks);
// - guests send their intent and draw the snapshots smoothly.
// Everyone builds the same world from the host's lineup, so crab ids match. Esc leaves the room.

import { MATCH } from '../config.js';
import { clamp, damp } from '../core/math.js';
import { createRng } from '../core/rng.js';
import { aimAttack, idleIntent } from '../entities/crab.js';
import { createEffects, drawWorld } from '../scenes/play-render.js';
import { botIntent, createBrain } from '../systems/bot.js';
import { createHumanControls, readHumanIntent } from '../systems/controls.js';
import { createWorld, isOver, ranking, stepWorld } from '../systems/world.js';
import { NET, leaveRoom, session } from './session.js';
import { applySnapshot, decodeSnapshot, encodeSnapshot, extrapolate } from './snapshot.js';

/** @typedef {{seed: number, lineup: import('../systems/lineup.js').Entry[]}} StartData */

/** World event type -> event bus name (SOUND_EVENTS in config.js maps these to sounds). */
const BUS_EVENTS = { attack: 'crab:attack', hit: 'crab:hit', pickup: 'pickup:collected', death: 'crab:death' };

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

  /** @type {import('./room.js').Room} */ let room;
  /** @type {import('../systems/world.js').World} */ let world;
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
  /** @type {import('../entities/crab.js').GameEvent[]} Host: events since the last snapshot. */
  let pending = [];
  /** @type {(() => void)[]} */ let unsubscribe = [];
  let selfId = 0;
  let tick = 0;
  let lastTick = -1;
  let sendTimer = 0;
  let inputTimer = 0;
  let sentKey = '';
  let overTime = 0;
  let finished = false;

  /** @param {import('../entities/crab.js').GameEvent[]} events */
  function play(events) {
    for (const e of events) {
      const name = BUS_EVENTS[/** @type {keyof typeof BUS_EVENTS} */ (e.type)];
      if (name) game.events.emit(name, e);
    }
    effects.add(events);
  }

  /** @param {ReturnType<typeof ranking>} results */
  function finish(results) {
    if (finished) return;
    finished = true;
    game.scenes.switch(game.sceneList.results, { ranking: results, selfId });
  }

  /** Host: one simulation step with every crab's intent. @param {number} dt */
  function hostStep(dt) {
    intents.clear();
    for (const crab of world.crabs) {
      if (!crab.alive) continue;
      const brain = brains.get(crab.id);
      if (brain) intents.set(crab.id, botIntent(brain, crab, world.crabs, world.pickups.items, dt, rng));
      else if (crab.id === selfId) intents.set(crab.id, readHumanIntent(controls, game.input, crab, dt));
      else intents.set(crab.id, guestIntents.get(crab.id) ?? { ...idleIntent(), aim: crab.aim });
    }
    const events = stepWorld(world, intents, dt, rng);
    for (const intent of guestIntents.values()) intent.stab = intent.slash = false; // used once
    play(events);
    pending.push(...events.map(({ type, crab, victim, kind, mode, x, y }) => ({ type, crab, victim, kind, mode, x, y })));

    sendTimer -= dt;
    if (sendTimer <= 0) {
      sendTimer = 1 / NET.sendHz;
      room.sendBinary(encodeSnapshot(world, ++tick));
      if (pending.length) room.send('events', pending);
      pending = [];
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
  function guestStep(dt) {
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
      overTime = 0;
      pending = [];
      effects = createEffects();
      controls = createHumanControls();
      rng = createRng(data.seed);
      world = createWorld(data.lineup);
      targets = world.crabs.map((c) => ({ x: c.x, y: c.y }));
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
          })
        );
      } else {
        unsubscribe.push(
          room.onBinary((bytes, from) => {
            if (from !== room.hostId) return;
            const snap = decodeSnapshot(bytes);
            if (snap.tick <= lastTick) return; // out of date
            lastTick = snap.tick;
            targets = applySnapshot(world, snap);
          }),
          room.on('events', (d, from) => from === room.hostId && Array.isArray(d) && play(d)),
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
    },
    update(/** @type {number} */ dt) {
      if (game.input.pressed('pause')) {
        leaveRoom();
        game.scenes.switch(game.sceneList.lobby);
        return;
      }
      if (room.isHost) hostStep(dt);
      else guestStep(dt);
      effects.update(dt, world.crabs);
    },
    render(/** @type {CanvasRenderingContext2D} */ ctx) {
      drawWorld(ctx, world, effects, selfId);
      game.debug.setEntityCount(world.crabs.length + world.pickups.items.length);
    },
    debugState: () => ({
      room: session.room?.code ?? null,
      isHost: session.room?.isHost ?? false,
      self: selfId,
      time: world ? Number(world.time.toFixed(2)) : null,
      crabs: world?.crabs.map((c) => ({ id: c.id, name: c.name, x: Math.round(c.x), y: Math.round(c.y), hp: Math.round(c.hp), alive: c.alive, spinning: c.spinning })) ?? []
    })
  };
}
