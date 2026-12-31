// The table of the result screens: everyone in final order with their damage dealt, damage taken
// and kills in the whole match (systems/stats.js), then the same for each kind of enemy that came. A button changes it for a chart by rounds: one
// row of bars per player, all on the same scale, for one of the three at a time.
// One for the whole game: it goes into the [data-match-stats] of the screen that shows it.

import { ENEMY_KINDS } from '../systems/enemies.js';
import { METRICS, statsPeak, statsTotals } from '../systems/stats.js';
import { ENEMY_LOOKS, crabPicture, enemyPicture } from './portraits.js';

/** @typedef {import('../systems/stats.js').Metric} Metric */
/** @typedef {{id: number, name: string, color: string, alive: boolean}[]} Ranking */
/** @typedef {{ranking: Ranking, stats: import('../systems/stats.js').Stats | null, selfId: number}} MatchResult  Null stats: the host did not send them. */
/** @typedef {import('../systems/stats.js').Line} Line */
/** @typedef {{className: string, place: string, picture: HTMLElement, name: string, color: string, total: Line | undefined, rounds: (Line | undefined)[]}} Row */

const HTML = `
<div class="row stats-metrics" data-stats-metrics></div>
<div class="stats-scroll"><table><thead></thead><tbody></tbody></table></div>
<button class="small" data-action="stats-toggle"></button>`;

/**
 * @param {string} tag
 * @param {string} [text]
 * @param {string} [className]
 */
function element(tag, text = '', className = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = className;
  return el;
}

/** @param {import('../main.js').Game} game */
export function createMatchStats(game) {
  const root = element('div', '', 'match-stats');
  root.innerHTML = HTML;
  const $ = (/** @type {string} */ sel) => /** @type {HTMLElement} */ (root.querySelector(sel));
  const [metrics, head, body, toggle] = ['[data-stats-metrics]', 'thead', 'tbody', '[data-action="stats-toggle"]'].map($);
  const metricButtons = METRICS.map((metric) => {
    const button = element('button', '', 'small trial-pick');
    button.dataset.action = 'stats-metric';
    button.dataset.metric = metric;
    return button;
  });
  metrics.append(...metricButtons);

  /** @type {MatchResult} */
  let result = { ranking: [], stats: null, selfId: -1 };
  let byRounds = false;
  /** @type {Metric} */
  let metric = METRICS[0];

  /** @param {string[]} columns Titles of the columns after the player's. */
  function drawHead(columns) {
    const row = element('tr');
    const player = element('th', game.t('stats.player'), 'player');
    row.append(player, ...columns.map((title) => element('th', title)));
    head.replaceChildren(row);
  }

  /**
   * Everyone in final order, then the enemies that came, without a place.
   * @returns {Row[]}
   */
  function rows() {
    const { ranking, selfId, stats } = result;
    const totals = stats && statsTotals(stats);
    return [
      ...ranking.map(({ id, name, color }, i) => ({
        className: id === selfId ? 'me' : '',
        place: String(i + 1),
        picture: crabPicture(color),
        name: id === selfId ? game.t('net.player-you', { name }) : name,
        color,
        total: totals?.crabs[id],
        rounds: stats?.rounds.map((round) => round[id]) ?? []
      })),
      ...ENEMY_KINDS.filter((kind) => stats?.enemies[kind]).map((kind) => ({
        className: 'enemy',
        place: '',
        picture: enemyPicture(kind),
        name: game.t(`enemy.${kind}`),
        color: ENEMY_LOOKS[kind].color,
        total: totals?.enemies[kind],
        rounds: stats?.enemies[kind] ?? []
      }))
    ];
  }

  /** @param {(row: Row) => HTMLElement[]} cells After the name. */
  function drawRows(cells) {
    body.replaceChildren(
      ...rows().map((row) => {
        const tr = element('tr', '', row.className);
        const player = element('th', '', 'player');
        const line = element('div');
        line.append(element('span', row.place, 'place'), row.picture, element('span', row.name, 'who'));
        player.append(line);
        tr.append(player, ...cells(row));
        return tr;
      })
    );
  }

  /** One value of the chart: its bar, with the number on top. @param {number} value @param {number} peak @param {string} color */
  function bar(value, peak, color) {
    const shown = Math.round(value);
    const cell = element('td');
    const box = element('div', '', 'bar');
    const fill = element('span');
    fill.style.height = `${peak ? (value / peak) * 100 : 0}%`;
    fill.style.background = color;
    fill.hidden = shown === 0;
    box.append(element('b', String(shown), shown ? '' : 'none'), fill);
    cell.append(box);
    return cell;
  }

  function draw() {
    const { stats } = result;
    const chart = byRounds && stats !== null;
    root.classList.toggle('by-rounds', chart);
    metrics.hidden = !chart;
    toggle.hidden = !stats;
    toggle.textContent = game.t(chart ? 'stats.show-totals' : 'stats.show-rounds');
    metricButtons.forEach((button, i) => {
      button.textContent = game.t(`stats.${METRICS[i]}`);
      button.setAttribute('aria-pressed', String(METRICS[i] === metric));
    });
    if (!stats) {
      drawHead([]);
      drawRows(() => []);
    } else if (chart) {
      const peak = statsPeak(stats, metric);
      drawHead(stats.rounds.map((_, i) => game.t('stats.round', { n: i + 1 })));
      drawRows((row) => row.rounds.map((line) => bar(line?.[metric] ?? 0, peak, row.color)));
    } else {
      drawHead(METRICS.map((m) => game.t(`stats.${m}`)));
      drawRows((row) => METRICS.map((m) => element('td', String(Math.round(row.total?.[m] ?? 0)))));
    }
  }

  return {
    /**
     * Show a match that ended, its totals first.
     * @param {string} screen The data-screen it goes in.
     * @param {MatchResult} data
     */
    show(screen, data) {
      const slot = document.querySelector(`[data-screen="${screen}"] [data-match-stats]`);
      if (!slot) throw new Error(`Match stats: the screen "${screen}" has no place for them`);
      result = data;
      byRounds = false;
      metric = METRICS[0];
      draw();
      slot.append(root);
    },
    /** UI actions of its buttons (main.js). */
    actions: {
      'stats-toggle': () => {
        byRounds = !byRounds;
        draw();
      },
      'stats-metric': (/** @type {HTMLElement} */ button) => {
        metric = METRICS.find((m) => m === button.dataset.metric) ?? metric;
        draw();
      }
    }
  };
}

/** @typedef {ReturnType<typeof createMatchStats>} MatchStats */
