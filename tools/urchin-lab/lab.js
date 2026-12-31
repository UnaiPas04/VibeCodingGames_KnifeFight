// Urchin lab (development tool, never shipped with the game): an endless combat against a bot to
// feel how it plays with any number of urchins and a faster tide. It runs the game's own world, controls,
// drawing and sounds; what is different is in rules.js. Opened with `npm run urchins`.

import { AUDIO_FILES, KEYS, MATCH, PAD, SOUND_EVENTS, VIEW } from '/src/config.js';
import { createAudio } from '/src/core/audio.js';
import { createView } from '/src/core/canvas.js';
import { createEvents } from '/src/core/events.js';
import { createInput } from '/src/core/input.js';
import { createLoop } from '/src/core/loop.js';
import { createRng } from '/src/core/rng.js';
import { createStorage } from '/src/core/storage.js';
import { emitMatchEvents } from '/src/scenes/bus-events.js';
import { createEffects, drawWorld } from '/src/scenes/play-render.js';
import { drawStillSea } from '/src/scenes/still-sea.js';
import { isInRing } from '/src/systems/arena.js';
import { botIntent, createBrain } from '/src/systems/bot.js';
import { createHumanControls, readHumanIntent } from '/src/systems/controls.js';
import { practiceLineup } from '/src/systems/lineup.js';
import { TIDE } from '/src/systems/tide.js';
import { urchinAtWall } from '/src/systems/urchins.js';
import { createWorld, isOver, stepWorld } from '/src/systems/world.js';
import { LAB, fasterTide, keepCount } from './rules.js';

const HUMAN_ID = 0;
const $ = (id) => document.getElementById(id);

const storage = createStorage('urchin-lab');
const canvas = $('game');
const view = createView({ canvas, width: VIEW.width, height: VIEW.height, maxPixels: VIEW.maxPixels, pixelArt: VIEW.pixelArt });
const input = createInput({ keys: KEYS, pad: PAD, target: canvas, toGame: view.toGame });
const audio = createAudio({ storage });
const bus = createEvents();
audio.bindEvents(bus, SOUND_EVENTS);
audio.load(AUDIO_FILES);
const rng = createRng(Date.now());
const tide = fasterTide(TIDE, LAB.tideSpeed);

let target = storage.get('count', LAB.urchins.start);
let combat = newCombat();

function newCombat() {
  const lineup = practiceLineup('You', LAB.bots, MATCH.botLevel, (n) => `Bot ${n}`);
  const world = createWorld(lineup);
  world.tide = tide;
  world.urchins.due = Infinity; // none by cards: only the slider's
  return {
    brains: new Map(lineup.flatMap((e, i) => (e.bot ? [[i, createBrain(e.level)]] : []))),
    controls: createHumanControls(),
    effects: createEffects(),
    overTime: 0,
    timer: { wait: 0 },
    world
  };
}

function restart() {
  combat = newCombat();
  $('result').textContent = '';
}

/** @param {number} dt */
function update(dt) {
  const { brains, controls, effects, timer, world } = combat;
  const intents = new Map();
  for (const crab of world.crabs) {
    if (!crab.alive) continue;
    const brain = brains.get(crab.id);
    intents.set(crab.id, brain ? botIntent(brain, crab, world.crabs, world.pickups.items, dt, rng, world.urchins.items) : readHumanIntent(controls, input, crab, dt));
  }
  keepCount(timer, world.urchins, target, dt, (id) => urchinAtWall(id, rng.range(0, Math.PI * 2)));
  const events = stepWorld(world, intents, dt, rng);
  emitMatchEvents(bus, events, HUMAN_ID);
  effects.add(events);
  effects.update(dt, world.crabs, world.urchins.items);

  if (!isOver(world)) return;
  $('result').textContent = world.crabs[HUMAN_ID].alive ? 'You win!' : 'You lose';
  combat.overTime += dt;
  if (combat.overTime >= LAB.restartDelay) restart();
}

const slider = $('count');
slider.min = LAB.urchins.min;
slider.max = LAB.urchins.max;
slider.value = target;
$('count-value').textContent = target;
slider.addEventListener('input', () => {
  target = Number(slider.value);
  $('count-value').textContent = target;
  storage.set('count', target);
});
// The game keys do nothing while a control has the focus: give it back as soon as it is used.
slider.addEventListener('change', () => slider.blur());
$('restart').addEventListener('click', () => (restart(), $('restart').blur()));
$('rules').textContent = `Tide x${LAB.tideSpeed}`;

createLoop({
  update(dt) {
    input.beginStep();
    update(dt);
    input.endStep();
  },
  render() {
    drawStillSea(view.ctx);
    drawWorld(view.ctx, combat.world, combat.effects, HUMAN_ID);
  }
}).start();

/** For automated checks. */
window.__lab = {
  get world() {
    return combat.world;
  },
  wet: (u) => isInRing(u, combat.world.time, combat.world.tide)
};
