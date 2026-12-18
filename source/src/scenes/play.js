// Play scene: move the circle with WASD / arrows / gamepad.
// Movement rules live in entities/player.js; this scene wires input and drawing.

import { PLAYER, VIEW } from '../config.js';
import { createPlayer, playerBox, updatePlayer } from '../entities/player.js';

/** @param {import('../main.js').Game} game */
export function createPlayScene(game) {
  const bounds = { w: VIEW.width, h: VIEW.height };
  let player = createPlayer(bounds.w / 2, bounds.h / 2, PLAYER.radius);

  return {
    name: 'play',
    enter() {
      player = createPlayer(bounds.w / 2, bounds.h / 2, PLAYER.radius);
      game.ui.show(null);
    },
    update(/** @type {number} */ dt) {
      const { input } = game;
      if (input.pressed('pause')) {
        game.scenes.push(game.sceneList.pause);
        return;
      }
      const dir = { x: input.axis('left', 'right', 'x'), y: input.axis('up', 'down', 'y') };
      updatePlayer(player, dir, PLAYER, bounds, dt);
    },
    render(/** @type {CanvasRenderingContext2D} */ ctx) {
      ctx.fillStyle = VIEW.background;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);

      ctx.fillStyle = PLAYER.color;
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2);
      ctx.fill();

      game.debug.box(ctx, playerBox(player));
      game.debug.setEntityCount(1);
    },
    debugState() {
      return { player: { x: Math.round(player.x), y: Math.round(player.y) } };
    }
  };
}
