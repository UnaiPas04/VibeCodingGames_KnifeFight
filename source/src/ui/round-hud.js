// Round HUD, HTML over the canvas: the time left before the next trial during combat, and the
// side panel: the trial (its name, how to play, everyone's progress) during a trial and its
// ranking, then the pick order and who took what during the card pick (the cards: ui/card-picker.js).
// Shared by the local and the online match scenes. Its elements are in index.html.

import { BARS, CARDS, ROUNDS, TRIAL_PANEL } from '../config.js';
import { CRAB_SHAPES, drawCrabArt } from '../scenes/crab-art.js';
import { cardTurn, cardsOf, dealPlayers, hasPicksLeft, turnTimeLeft } from '../systems/cards.js';
import { combatTimeLeft } from '../systems/match.js';
import { trialPlayer, trialRanking } from '../systems/trial.js';
import { cardName } from './card-view.js';

/** A small picture of a crab in its color. @param {string} tint */
function crabPicture(tint) {
  const { crabRadius, crabSize } = TRIAL_PANEL;
  const scale = 2; // drawn at twice the size: sharp on high-density screens
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = crabSize * scale;
  canvas.style.width = canvas.style.height = `${crabSize}px`;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  ctx.scale(scale, scale);
  drawCrabArt(ctx, CRAB_SHAPES, { x: crabSize / 2, y: crabSize / 2, r: crabRadius, facing: 0, tint, armed: false });
  return canvas;
}

/** The health of a crab, to choose cards with it in mind. @param {import('../entities/crab.js').Crab} crab */
function healthBar(crab) {
  const bar = document.createElement('span');
  bar.className = 'health';
  const left = document.createElement('span');
  left.style.width = `${Math.max(0, Math.min(1, crab.hp / crab.maxHp)) * 100}%`;
  left.style.background = BARS.hp;
  bar.append(left);
  return bar;
}

/** @param {import('../main.js').Game} game */
export function createRoundHud(game) {
  const timer = /** @type {HTMLElement} */ (document.querySelector('[data-round-hud]'));
  const panel = /** @type {HTMLElement} */ (document.querySelector('[data-trial-panel]'));
  const list = /** @type {HTMLElement} */ (panel.querySelector('[data-trial-list]'));
  /** What is on screen now: redrawn only when it changes. */
  let shown = '';

  /**
   * One row of the panel: the place, the crab, its name and its progress (or place).
   * @param {import('../systems/match.js').Match} match
   * @param {number} id
   * @param {number} selfId
   * @param {number} place From 1.
   * @param {string} status
   */
  function row(match, id, selfId, place, status) {
    const crab = match.world.crabs[id];
    const li = document.createElement('li');
    li.classList.toggle('me', id === selfId);
    const number = document.createElement('span');
    number.className = 'place';
    number.textContent = String(place);
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = id === selfId ? game.t('net.player-you', { name: crab.name }) : crab.name;
    const score = document.createElement('span');
    score.className = 'score';
    score.textContent = status;
    li.append(number, crabPicture(crab.color), who, score);
    return li;
  }

  /**
   * The card pick: whose turn it is and its time, then everyone in pick order with their card.
   * @param {import('../systems/match.js').Match} match
   * @param {import('../systems/cards.js').Deal} deal
   * @param {number} selfId
   */
  function cards(match, deal, selfId) {
    const turn = cardTurn(deal);
    const left = Math.ceil(turn === null ? CARDS.doneTime - deal.clock : turnTimeLeft(deal));
    const key = `${game.i18n.language}|cards|${left}|${deal.order.join(',')}|${deal.takenBy.join(',')}|${match.world.crabs.map((c) => `${c.hp}/${c.maxHp}`).join(',')}`;
    if (key === shown) return;
    shown = key;
    timer.hidden = true;
    panel.hidden = false;
    panel.classList.remove('ranking');
    panel.classList.add('card-pick');
    game.ui.set('trial-title', game.t('card.title'));
    const name = turn === null ? '' : (match.world.crabs[turn]?.name ?? '');
    game.ui.set(
      'trial-help',
      turn === null ? game.t('round.back-to-combat', { s: left }) : turn === selfId ? game.t('card.your-turn', { s: left }) : game.t('card.turn-of', { name, s: left })
    );
    list.replaceChildren(
      ...dealPlayers(deal).map((id, i) => {
        const names = cardsOf(deal, id).map((card) => cardName(game.t, card));
        const status = id === turn ? game.t('card.picking') : names.length ? names.join(', ') : game.t('card.waiting');
        const li = row(match, id, selfId, i + 1, status);
        li.append(healthBar(match.world.crabs[id]));
        li.classList.toggle('picking', id === turn);
        li.classList.toggle('picked', !hasPicksLeft(deal, id));
        li.classList.toggle('several', names.length > 1);
        return li;
      })
    );
  }

  return {
    /**
     * @param {import('../systems/match.js').Match} match
     * @param {number} selfId
     */
    update(match, selfId) {
      if (match.phase === 'cards' && match.deal) {
        cards(match, match.deal, selfId);
        return;
      }
      const trial = match.trial;
      const order = match.phase === 'ranking' ? match.ranking : trial ? trialRanking(trial) : [];
      const left = match.phase === 'combat' ? combatTimeLeft(match) : ROUNDS.rankingTime - match.clock;
      const progress = trial ? trial.players.map((p) => `${p.id}:${p.score}:${p.doneAt !== null}`).join(',') : '';
      const key = `${game.i18n.language}|${match.phase}|${Math.ceil(left)}|${order.join(',')}|${progress}`;
      if (key === shown) return;
      shown = key;
      panel.classList.remove('card-pick');
      panel.classList.toggle('ranking', match.phase === 'ranking');

      timer.hidden = match.phase !== 'combat' || !match.kinds.length;
      game.ui.set('round-timer', game.t('round.next-trial', { s: Math.ceil(left) }));
      panel.hidden = match.phase === 'combat' || !trial;
      if (panel.hidden || !trial) return;
      if (match.phase === 'ranking') {
        game.ui.set('trial-title', game.t('trial.ranking'));
        game.ui.set('trial-help', game.t('round.next-cards', { s: Math.ceil(left) }));
      } else {
        game.ui.set('trial-title', game.t(`trial.${trial.kind}.name`));
        game.ui.set('trial-help', game.t(`trial.${trial.kind}.help`, { goal: trial.goal }));
      }
      // Finished players show their place; the others, their score.
      const done = order.filter((id) => trialPlayer(trial, id)?.doneAt !== null);
      list.replaceChildren(
        ...order.map((id, i) => {
          const p = trialPlayer(trial, id);
          const placed = match.phase === 'ranking' || done.includes(id);
          return row(match, id, selfId, i + 1, placed ? game.t('trial.place', { n: i + 1 }) : game.t('trial.score', { score: p?.score ?? 0, goal: trial.goal }));
        })
      );
    },
    hide() {
      timer.hidden = true;
      panel.hidden = true;
      shown = '';
    }
  };
}

/** @typedef {ReturnType<typeof createRoundHud>} RoundHud */
