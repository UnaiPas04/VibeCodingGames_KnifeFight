// Clip recorder (development tool): play the second clip of the tutorial's urchins video against a
// bot. What you do goes through the same code that plays the video, so the take looks exactly the
// same there. States: idle or review (the last take, over and over), countdown, recording.

import { BOT_LEVELS, KEYS, TUTORIAL, VIEW } from '/source/src/config.js';
import { createView } from '/source/src/core/canvas.js';
import { createInput } from '/source/src/core/input.js';
import { createLoop } from '/source/src/core/loop.js';
import { createI18n } from '/source/src/i18n/i18n.js';
import { createDemoPainter } from '/source/src/tutorial/demo-render.js';
import { createClipDemo, stepDemo, takeClip } from '/source/src/tutorial/demos.js';
import { frameOf, inputOf, normalizeTake, takeTime } from '/source/src/tutorial/take.js';

const COUNTDOWN = 3; // seconds
const AFTER_DEATH = 0.8; // seconds a take goes on when a crab dies
const WHEEL_HOLD = 0.1; // seconds one notch of the wheel counts as turning
const DEFAULT_LENGTH = 8; // seconds
const HERO_NAME = 'You';

const $ = (id) => document.getElementById(id);
const view = createView({ canvas: $('game'), width: VIEW.width, height: VIEW.height });
const input = createInput({ keys: KEYS, target: view.canvas, toGame: view.toGame });
const i18n = await createI18n({ storage: { get: (_key, fallback) => fallback, set() {} } });
const painter = createDemoPainter(i18n.t);

let take = normalizeTake(await (await fetch('/source/assets/data/urchin-fight.json', { cache: 'no-store' })).json());
let mode = 'review';
let saved = true;
let wait = 0;
let wheelFor = 0;
let deadFor = 0;
let demo = createClipDemo(takeClip(take), HERO_NAME);

function play(clip) {
  demo = createClipDemo(clip, HERO_NAME);
  painter.reset();
}

/** The controls right now, as the video's scripts give them. */
function readInput(dt) {
  const p = input.pointer;
  wheelFor = p.wheel !== 0 ? WHEEL_HOLD : Math.max(0, wheelFor - dt);
  const x = input.axis('left', 'right', 'x');
  const y = input.axis('up', 'down', 'y');
  const { camera } = demo.fight;
  return {
    keys: `${y < 0 ? 'w' : ''}${x < 0 ? 'a' : ''}${y > 0 ? 's' : ''}${x > 0 ? 'd' : ''}`,
    cursor: { x: (p.x - VIEW.width / 2) / camera.zoom + camera.x, y: (p.y - VIEW.height / 2) / camera.zoom + camera.y },
    left: p.down || p.pressed, // a click shorter than a step still counts
    right: p.altDown || p.altPressed,
    wheel: wheelFor > 0
  };
}

/** Get ready: the scene stands still while it counts down. */
function start() {
  take = { level: $('level').value, seed: Math.floor(Math.random() * 1e9), frames: [] };
  const live = { ...takeClip({ ...take, frames: [' 0 0 '] }), duration: Infinity };
  live.input = () => {
    // Written and read back, so the bot meets the very same moves in the video.
    const frame = frameOf(readInput(1 / TUTORIAL.take.stepHz));
    take.frames.push(frame);
    return inputOf(frame);
  };
  play(live);
  mode = 'countdown';
  wait = COUNTDOWN;
  deadFor = 0;
  wheelFor = 0;
}

function finish() {
  mode = 'review';
  saved = false;
  play(takeClip(take));
}

const toggle = () => (mode === 'recording' ? finish() : mode === 'review' && start());

function update(dt) {
  if (mode === 'countdown') {
    wait -= dt;
    if (wait <= 0) mode = 'recording';
    return;
  }
  const { events, restarted } = stepDemo(demo, dt);
  if (restarted) play(takeClip(take)); // the preview starts over
  else painter.feed(demo, events, dt);
  if (mode !== 'recording') return;
  if (demo.world.crabs.some((c) => !c.alive)) deadFor += dt;
  if (deadFor > AFTER_DEATH || takeTime(take) >= Number($('length').value)) finish();
}

function showState() {
  $('count').textContent = mode === 'countdown' ? Math.ceil(wait) : '';
  $('record').textContent = mode === 'recording' ? 'Stop (R)' : 'Record (R)';
  $('record').disabled = mode === 'countdown';
  $('level').disabled = $('length').disabled = mode !== 'review';
  $('save').disabled = mode !== 'review' || saved;
  $('length-value').textContent = `${$('length').value} s`;
  if (mode === 'recording') say(`Recording ${takeTime(take).toFixed(1)} s`, 'recording');
  else if (mode === 'countdown') say('Get ready: WASD to move, left click stabs, right click slashes, wheel spins');
  else if (!saved) say('This is your take: save it or record again', 'take');
  else if (!$('status').classList.contains('ok')) say('This is the clip of the tutorial now');
}

function say(text, kind = '') {
  if ($('status').textContent !== text) $('status').textContent = text;
  $('status').className = kind;
}

async function save() {
  try {
    const res = await fetch('/api/take', { method: 'POST', body: JSON.stringify(take) });
    const answer = await res.json();
    if (!res.ok) throw new Error(answer.error);
    saved = true;
    say('Saved: the tutorial plays it now', 'ok');
  } catch (err) {
    alert(`Not saved: ${err.message}`);
  }
}

$('level').append(...Object.keys(BOT_LEVELS).filter((l) => BOT_LEVELS[l].armed && BOT_LEVELS[l].moves).map((l) => new Option(l, l)));
$('level').value = take.level;
$('length').max = TUTORIAL.take.maxTime;
$('length').value = DEFAULT_LENGTH;
// Give the keys back to the game as soon as a control was used.
for (const id of ['level', 'length']) $(id).addEventListener('change', () => $(id).blur());
$('record').addEventListener('click', () => ($('record').blur(), toggle()));
$('save').addEventListener('click', () => ($('save').blur(), save()));
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyR' && !e.repeat && !e.ctrlKey && !e.metaKey) toggle();
});

createLoop({
  stepHz: TUTORIAL.take.stepHz,
  update(dt) {
    input.beginStep();
    update(dt);
    input.endStep();
  },
  render() {
    painter.draw(view.ctx, demo);
    showState();
  }
}).start();

/** For automated checks. */
window.__rec = { state: () => ({ mode, saved, time: demo.time, frames: take.frames.length, crabs: demo.world.crabs.map((c) => [c.x, c.y, c.hp]) }) };
