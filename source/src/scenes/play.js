// Local play scene: the match (combat, trials) with the player against MATCH.bots bots, without a
// room. Development shortcut only (?scene=play, used by automated checks); players use rooms.
// ?trials=pairs,simon plays only those trials (default: all). ?phase=cards starts at a card pick.
// Rules live in systems/match.js; this scene turns input into intents, clicks and card picks, runs
// the combat bots, re-emits match events on the event bus (sounds) and draws.

import { MATCH } from '../config.js';
import { spinBlockReason } from '../entities/crab.js';
import { botIntent, createBrain } from '../systems/bot.js';
import { practiceLineup } from '../systems/lineup.js';
import { toCanvas } from '../systems/arena-view.js';
import { createHumanControls, readHumanIntent, readTrialInput } from '../systems/controls.js';
import { dealCards, pickOrder } from '../systems/cards.js';
import { createMatch, matchSummary, pickMatchCard, startCards, stepMatch } from '../systems/match.js';
import { TRIAL_KINDS, trialControl } from '../systems/trial.js';
import { aliveCrabs, isOver, ranking } from '../systems/world.js';
import { createCardPicker } from '../ui/card-picker.js';
import { createRoundHud } from '../ui/round-hud.js';
import { emitMatchEvents } from './bus-events.js';
import { createMatchPainter } from './match-render.js';
import { createEffects } from './play-render.js';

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
  const kinds = game.params.get('trials')?.split(',') ?? TRIAL_KINDS;
  const combatTime = game.params.get('combat'); // ?combat=10: seconds of combat per round (one of ROUNDS.combatTimes)
  const cardsPerPlayer = game.params.get('cards'); // ?cards=3: cards each player picks (one of CARDS.perPlayerOptions)
  const urchins = game.params.get('urchins'); // ?urchins=5: sea urchins from that combat round on (one of URCHINS.fromRounds); 0: none
  let match = createMatch(lineup, kinds, combatTime, cardsPerPlayer, urchins !== '0', urchins);
  let effects = createEffects();
  /** @type {Map<number, import('../systems/bot.js').Brain>} */
  let brains = new Map();
  let controls = createHumanControls();
  /** @type {Map<number, import('../entities/crab.js').Intent>} */
  const intents = new Map();
  const hud = createRoundHud(game);
  const painter = createMatchPainter();
  const picker = createCardPicker(game, (card) => emitMatchEvents(game.events, pickMatchCard(match, HUMAN_ID, card), HUMAN_ID));
  let overTime = 0;

  return {
    name: 'play',
    enter() {
      lineup = newLineup();
      match = createMatch(lineup, kinds, combatTime, cardsPerPlayer, urchins !== '0', urchins);
      if (game.params.get('phase') === 'cards') {
        const order = pickOrder(lineup.map((_, id) => id), match.cardsPerPlayer); // the player picks first
        for (const c of match.world.crabs) c.hp *= 1 - 0.2 * (c.id % 4); // as after a combat
        startCards(match, dealCards(order.length, game.rng, match.piles), order);
      }
      effects = createEffects();
      brains = new Map(lineup.flatMap((e, i) => (e.bot && e.level ? [/** @type {[number, import('../systems/bot.js').Brain]} */ ([i, createBrain(e.level)])] : [])));
      overTime = 0;
      controls = createHumanControls();
      game.ui.show(null);
    },
    exit() {
      hud.hide();
      picker.hide();
    },
    update(/** @type {number} */ dt) {
      if (game.input.pressed('pause')) {
        game.scenes.push(game.sceneList.pause);
        return;
      }
      const { world } = match;
      intents.clear();
      if (match.phase === 'combat') {
        for (const crab of world.crabs) {
          if (!crab.alive) continue;
          const brain = brains.get(crab.id);
          intents.set(crab.id, brain ? botIntent(brain, crab, world.crabs, world.pickups.items, dt, game.rng, world.urchins.items) : readHumanIntent(controls, game.input, toCanvas(crab), dt));
        }
      } else if (match.phase === 'trial' && match.trial) {
        emitMatchEvents(game.events, trialControl(match.trial, HUMAN_ID, readTrialInput(game.input, dt), true).events, HUMAN_ID);
      }
      const events = stepMatch(match, intents, dt, game.rng);
      emitMatchEvents(game.events, events, HUMAN_ID);
      effects.add(/** @type {import('../entities/crab.js').GameEvent[]} */ (events));
      effects.update(dt, world.crabs, world.urchins.items);
      hud.update(match, HUMAN_ID);
      picker.update(match, HUMAN_ID);

      const human = world.crabs[HUMAN_ID];
      if (isOver(world) || !human.alive) {
        overTime += dt;
        if (overTime >= MATCH.endDelay) {
          hud.hide();
          picker.hide();
          game.ui.set('result', game.t(human.alive ? 'result.win' : 'result.lose'));
          game.scenes.push(game.sceneList.result, { ranking: ranking(world), stats: match.stats, selfId: HUMAN_ID });
        }
      }
    },
    render(/** @type {CanvasRenderingContext2D} */ ctx) {
      painter.draw(ctx, match, effects, HUMAN_ID, (key) => game.t(key), game.input.pointer, picker.map);
      game.debug.setEntityCount(match.world.crabs.length + match.world.pickups.items.length);
    },
    debugState() {
      const { world } = match;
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
        ...matchSummary(match, HUMAN_ID),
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
        pickups: world.pickups.items.length,
        urchins: world.urchins.items.map((u) => ({ id: u.id, x: Math.round(u.x), y: Math.round(u.y), stun: u.stun }))
      };
    }
  };
}

