// Results of an online match: final placing (last crab standing first). The room stays open:
// "Back to the room" prepares the next match, "Main menu" leaves the room.

import { VIEW } from '../config.js';

/** @param {import('../main.js').Game} game */
export function createOnlineResultsScene(game) {
  const list = /** @type {HTMLElement} */ (document.querySelector('[data-net-results]'));
  /** @type {{id: number, name: string, color: string, alive: boolean}[]} */
  let results = [];

  return {
    name: 'results',
    /** @param {{ranking: typeof results, selfId: number}} data */
    enter(data) {
      results = Array.isArray(data?.ranking) ? data.ranking : [];
      const winner = results[0]?.alive ? results[0] : null;
      game.ui.set('results-title', winner ? game.t('net.results.win', { name: winner.name }) : game.t('net.results.draw'));
      list.replaceChildren(
        ...results.map((r) => {
          const li = document.createElement('li');
          li.style.setProperty('--player', r.color);
          li.textContent = r.id === data.selfId ? game.t('net.player-you', { name: r.name }) : r.name;
          return li;
        })
      );
      game.ui.show('results');
    },
    update() {
      game.ui.navigate(game.input);
    },
    render(/** @type {CanvasRenderingContext2D} */ ctx) {
      ctx.fillStyle = VIEW.background;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    },
    debugState: () => ({ results: results.map((r) => r.name) })
  };
}
