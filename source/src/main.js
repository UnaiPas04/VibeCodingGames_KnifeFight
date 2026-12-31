// Boot: build the shared game context, register scenes and start the loop.
// URL flags: ?debug  ?seed=123  ?scene=play (skip menus, useful for automated checks)  ?lang=es

import { AUDIO_FILES, GAME_ID, KEYS, PAD, SCENERY, SOUND_EVENTS, TITLE, VIEW } from './config.js';
import { createAudio } from './core/audio.js';
import { createView } from './core/canvas.js';
import { createDebug } from './core/debug.js';
import { createEvents } from './core/events.js';
import { createInput } from './core/input.js';
import { createLoop } from './core/loop.js';
import { createRng } from './core/rng.js';
import { createScenes } from './core/scenes.js';
import { createStorage } from './core/storage.js';
import { createI18n } from './i18n/i18n.js';
import { installMultiplayer } from './net/install.js'; // [module:net] online rooms (see .claude/templates/game-2d/MODULES.md)
import { createMenuSea } from './scenes/menu-sea.js';
import { createPauseScene, createResultScene, createTitleScene } from './scenes/menus.js';
import { createPlayScene } from './scenes/play.js';
import { createSurround } from './scenes/surround.js';
import { createTutorialScene } from './tutorial/tutorial-scene.js';
import { createMatchStats } from './ui/match-stats.js';
import { createUi } from './ui/ui.js';

const params = new URLSearchParams(location.search);
document.title = TITLE;

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
const view = createView({ canvas, width: VIEW.width, height: VIEW.height, maxPixels: VIEW.maxPixels, pixelArt: VIEW.pixelArt });
const menuSea = createMenuSea(/** @type {HTMLCanvasElement} */ (document.getElementById('menu-sea')));
const surround = createSurround(/** @type {HTMLCanvasElement} */ (document.getElementById('surround')));
const seed = params.has('seed') ? Number(params.get('seed')) : Date.now();
const storage = createStorage(GAME_ID);
// Load the UI language before anything is shown (only that language's dictionary is fetched).
const i18n = await createI18n({ storage });

const game = {
  params,
  view,
  input: createInput({ keys: KEYS, pad: PAD, target: canvas, toGame: view.toGame }),
  audio: createAudio({ storage }),
  events: createEvents(),
  rng: createRng(seed),
  storage,
  i18n,
  /** Translate a UI text key: game.t('menu.resume'), or with placeholders: game.t(key, { name }). */
  t: i18n.t,
  scenes: createScenes(),
  ui: createUi({ root: /** @type {HTMLElement} */ (document.getElementById('ui')), onAction: handleUiAction }),
  debug: /** @type {import('./core/debug.js').DebugHandle} */ (/** @type {unknown} */ (null)),
  matchStats: /** @type {import('./ui/match-stats.js').MatchStats} */ (/** @type {unknown} */ (null)),
  /** @type {Record<string, import('./core/scenes.js').Scene>} */
  sceneList: {},
  /** UI actions by name: buttons in index.html declare data-action="name". Optional modules add their own. */
  /** @type {Record<string, (button: HTMLElement) => void>} */
  actions: {}
};

/** @typedef {typeof game} Game */

game.debug = createDebug({
  enabled: params.has('debug'),
  getState: () => ({
    scene: game.scenes.current?.name,
    stack: game.scenes.stack.map((s) => s.name),
    seed,
    muted: game.audio.muted,
    language: i18n.language,
    ...game.scenes.current?.debugState?.()
  })
});

game.matchStats = createMatchStats(game);
const tutorial = createTutorialScene(game);
game.sceneList = {
  title: createTitleScene(game),
  play: createPlayScene(game),
  pause: createPauseScene(game),
  result: createResultScene(game),
  tutorial
};

game.actions = {
  restart: () => game.scenes.switch(game.sceneList.play),
  resume: () => game.scenes.pop(),
  menu: () => game.scenes.switch(game.sceneList.title),
  mute: (button) => button.setAttribute('aria-pressed', String(game.audio.toggleMuted())),
  fullscreen: () => game.ui.toggleFullscreen(),
  language: () => i18n.setLanguage(i18n.nextLanguage()),
  ...game.matchStats.actions,
  ...tutorial.actions
};

installMultiplayer(game); // [module:net]

// The canvas does not load fonts by itself; until this one arrives it writes with the system's.
document.fonts.load(`20px ${SCENERY.font}`).catch((error) => console.warn(`Font not loaded: ${error}`));

// Sound: gameplay emits events; SOUND_EVENTS (config.js) decides what each one sounds like.
game.audio.bindEvents(game.events, SOUND_EVENTS);
game.audio.load(AUDIO_FILES);
document.querySelector('[data-action="mute"]')?.setAttribute('aria-pressed', String(game.audio.muted));

// Texts built in JS (not marked with data-i18n) refresh here when the language changes.
const showLanguage = () => game.ui.set('language', i18n.languageName);
i18n.onChange(showLanguage);
showLanguage();

/**
 * @param {string} action
 * @param {HTMLElement} button
 */
function handleUiAction(action, button) {
  const run = game.actions[action];
  if (!run) {
    console.warn(`Unhandled UI action: ${action}`);
    return;
  }
  game.events.emit('ui:action', { action });
  run(button);
}

let lastRender = performance.now();
const loop = createLoop({
  update(dt) {
    game.input.beginStep();
    game.scenes.update(dt);
    game.input.endStep();
  },
  render(alpha) {
    const now = performance.now();
    game.debug.tick((now - lastRender) / 1000);
    lastRender = now;
    game.scenes.render(view.ctx, alpha);
    surround.render(game.scenes.stack.length > 1);
    menuSea.render(game.scenes.current?.sea === true, now / 1000);
    game.debug.drawOverlay(view.ctx);
  }
});

// Single-player auto-pause: hiding the tab opens the pause menu. (Online matches never pause.)
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.scenes.current === game.sceneList.play) game.scenes.push(game.sceneList.pause);
});


const startScene = game.sceneList[params.get('scene') ?? ''] ?? game.sceneList.title;
game.scenes.switch(startScene);
loop.start();
