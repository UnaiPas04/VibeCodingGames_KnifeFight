// Menu scenes (title, pause). Their UI is HTML in index.html; these scenes
// only pick the screen and its background (the sea, or the dimmed arena) and handle gamepad navigation (ui.navigate).

import { MENU_SEA, VIEW } from '../config.js';

/** Dims the frozen arena behind a menu. @param {CanvasRenderingContext2D} ctx */
function drawVeil(ctx) {
  ctx.fillStyle = MENU_SEA.veil;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

/** @param {import('../main.js').Game} game */
export function createTitleScene(game) {
  return {
    name: 'title',
    sea: true,
    enter() {
      game.ui.show('title');
    },
    update() {
      game.ui.navigate(game.input);
    }
  };
}

/** End of match: shown over the frozen arena. The text is set by the play scene (data-bind="result"). */
/** @param {import('../main.js').Game} game */
export function createResultScene(game) {
  return {
    name: 'result',
    /** @param {import('../ui/match-stats.js').MatchResult} [data] */
    enter(data) {
      if (data) game.matchStats.show('result', data);
      game.ui.show('result');
    },
    exit() {
      game.ui.show(null);
    },
    update() {
      game.ui.navigate(game.input);
    },
    render: drawVeil
  };
}

/** @param {import('../main.js').Game} game */
export function createPauseScene(game) {
  return {
    name: 'pause',
    enter() {
      game.ui.show('pause');
    },
    exit() {
      game.ui.show(null);
    },
    update() {
      if (game.input.pressed('pause')) {
        game.scenes.pop();
        return;
      }
      game.ui.navigate(game.input);
    },
    render: drawVeil
  };
}
