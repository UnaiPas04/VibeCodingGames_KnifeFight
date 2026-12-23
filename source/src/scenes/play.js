// Local play scene: Phase A combat, the player against MATCH.bots bots, without a room.
// Development shortcut only (?scene=play, used by automated checks); players use rooms.
// Rules live in systems/world.js; this scene turns input into an intent, runs the bots,
// re-emits world events on the event bus (sounds) and draws.

import { MATCH } from '../config.js';
import { spinBlockReason } from '../entities/crab.js';
import { botIntent, createBrain } from '../systems/bot.js';
import { practiceLineup } from '../systems/lineup.js';
import { createHumanControls, readHumanIntent } from '../systems/controls.js';
import { aliveCrabs, createWorld, isOver, stepWorld } from '../systems/world.js';
import { createEffects, drawWorld } from './play-render.js';

/** World event type -> event bus name (SOUND_EVENTS in config.js maps these to sounds). */
const BUS_EVENTS = { attack: 'crab:attack', hit: 'crab:hit', pickup: 'pickup:collected', death: 'crab:death' };

/** Id of the local player's crab. */
const HUMAN_ID = 0;

/** @param {import('../main.js').Game} game */
export function createPlayScene(game) {
  /** The player (id 0) against the default bots. */
  const newLineup = () =>
    practiceLineup(game.storage.get('name', '') || game.t('net.default-name'), MATCH.bots, /** @type {import('../systems/bot.js').BotLevel} */ (MATCH.botLevel), (n) =>
      game.t('lobby.bot-name', { n })
    );
  let lineup = newLineup();
  let world = createWorld(lineup);
  let effects = createEffects();
  /** @type {Map<number, import('../systems/bot.js').Brain>} */
  let brains = new Map();
  let controls = createHumanControls();
  /** @type {Map<number, import('../entities/crab.js').Intent>} */
  const intents = new Map();
  let overTime = 0;

  return {
    name: 'play',
    enter() {
      lineup = newLineup();
      world = createWorld(lineup);
      effects = createEffects();
      brains = new Map(lineup.flatMap((e, i) => (e.bot && e.level ? [/** @type {[number, import('../systems/bot.js').Brain]} */ ([i, createBrain(e.level)])] : [])));
      overTime = 0;
      controls = createHumanControls();
      game.ui.show(null);
    },
    update(/** @type {number} */ dt) {
      if (game.input.pressed('pause')) {
        game.scenes.push(game.sceneList.pause);
        return;
      }
      intents.clear();
      for (const crab of world.crabs) {
        if (!crab.alive) continue;
        const brain = brains.get(crab.id);
        intents.set(crab.id, brain ? botIntent(brain, crab, world.crabs, world.pickups.items, dt, game.rng) : readHumanIntent(controls, game.input, crab, dt));
      }
      const events = stepWorld(world, intents, dt, game.rng);
      for (const e of events) game.events.emit(BUS_EVENTS[/** @type {keyof typeof BUS_EVENTS} */ (e.type)], e);
      effects.add(events);
      effects.update(dt, world.crabs);

      const human = world.crabs[HUMAN_ID];
      if (isOver(world) || !human.alive) {
        overTime += dt;
        if (overTime >= MATCH.endDelay) {
          game.ui.set('result', game.t(human.alive ? 'result.win' : 'result.lose'));
          game.scenes.push(game.sceneList.result);
        }
      }
    },
    render(/** @type {CanvasRenderingContext2D} */ ctx) {
      drawWorld(ctx, world, effects, HUMAN_ID);
      game.debug.setEntityCount(world.crabs.length + world.pickups.items.length);
    },
    debugState() {
      const h = world.crabs[HUMAN_ID];
      const ptr = game.input.pointer;
      return {
        // Extra overlay lines (?debug): what the browser really receives, and why the crab does not spin.
        overlay: [
          `keys ${game.input.heldCodes().join(' ') || '-'}${ptr.down ? ' MouseL' : ''}${ptr.altDown ? ' MouseR' : ''}${controls.wheelSpin > 0 ? ' Wheel' : ''}`,
          `spin ${h.spinning ? 'yes' : h.spinWanted ? `blocked: ${spinBlockReason(h)}` : '-'}  ammo ${Math.round(h.ammo)}`
        ],
        time: Number(world.time.toFixed(2)),
        alive: aliveCrabs(world).length,
        player: {
          x: Math.round(h.x),
          y: Math.round(h.y),
          hp: Math.round(h.hp),
          ammo: Math.round(h.ammo),
          spinning: h.spinning,
          attack: h.attack?.kind ?? null,
          stun: Number(h.stun.toFixed(2)),
          input: { ...controls.intent, aim: Number(controls.intent.aim.toFixed(2)) }
        },
        crabs: world.crabs.map((c) => ({ id: c.id, x: Math.round(c.x), y: Math.round(c.y), hp: Math.round(c.hp), stun: Number(c.stun.toFixed(2)), alive: c.alive })),
        pickups: world.pickups.items.length
      };
    }
  };
}
