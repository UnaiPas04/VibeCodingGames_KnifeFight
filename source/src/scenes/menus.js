// Menu scenes (title, pause). Their UI is HTML in index.html; these scenes
// only pick the screen, draw a background and handle gamepad navigation (ui.navigate).

import { VIEW } from '../config.js';

/** @param {CanvasRenderingContext2D} ctx */
function clear(ctx) {
  ctx.fillStyle = VIEW.background;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

/** @param {import('../main.js').Game} game */
export function createTitleScene(game) {
  return {
    name: 'title',
    enter() {
      game.ui.show('title');
    },
    update() {
      game.ui.navigate(game.input);
    },
    render: clear
  };
}

/** End of match: shown over the frozen arena. The text is set by the play scene (data-bind="result"). */
/** @param {import('../main.js').Game} game */
export function createResultScene(game) {
  return {
    name: 'result',
    enter() {
      game.ui.show('result');
    },
    exit() {
      game.ui.show(null);
    },
    update() {
      game.ui.navigate(game.input);
    },
    render(/** @type {CanvasRenderingContext2D} */ ctx) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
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
    render(/** @type {CanvasRenderingContext2D} */ ctx) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  };
}
