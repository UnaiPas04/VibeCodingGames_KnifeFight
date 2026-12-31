// Results of an online match: final placing (last crab standing first) with what everyone did
// (ui/match-stats.js). The room stays open: "Back to the room" prepares the next match, "Main menu"
// leaves the room.

import { statsTotals } from '../systems/stats.js';

/** @param {import('../main.js').Game} game */
export function createOnlineResultsScene(game) {
  /** @type {import('../ui/match-stats.js').MatchResult} */
  let result = { ranking: [], stats: null, selfId: -1 };

  return {
    name: 'results',
    sea: true,
    /** @param {import('../ui/match-stats.js').MatchResult} [data] */
    enter(data) {
      if (data) result = data;
      const first = result.ranking[0];
      game.ui.set('results-title', first?.alive ? game.t('net.results.win', { name: first.name }) : game.t('net.results.draw'));
      game.matchStats.show('results', result);
      game.ui.show('results');
    },
    update() {
      game.ui.navigate(game.input);
    },
    debugState: () => ({ results: result.ranking.map((r) => r.name), rounds: result.stats?.rounds.length ?? 0, totals: result.stats && statsTotals(result.stats) })
  };
}
