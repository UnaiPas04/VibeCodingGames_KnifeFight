// Phase C card picker, HTML over the canvas: the dealt cards (each one: ui/card-view.js), which start
// face down and turn over one after another, and on the
// local player's turn the free ones as buttons. Mouse click, keyboard (left/right moves, Enter or
// Space picks) and gamepad (d-pad, A). Taken cards stay in
// their places, see-through, and all shrink if they do not fit. Over the cards, the local player's time to pick: a bar that
// blinks in orange with a big 3, 2, 1 in the last seconds. Shared by the local and the online match scenes; what a pick
// does is decided by systems/match.js (pickMatchCard).

import { CARDS } from '../config.js';
import { fitGrid } from '../core/math.js';
import { cardTurn, flipStart, isRevealed, revealTime, turnCountdown, turnShare } from '../systems/cards.js';
import { createArenaMap } from './arena-map.js';
import { createCardView, flipCardView, markTaken } from './card-view.js';

/** The time to pick, above the cards. It always takes its room, so the cards never move. */
function createPickTimer() {
  const root = document.createElement('div');
  root.className = 'pick-timer';
  root.setAttribute('aria-hidden', 'true'); // the side panel tells the time as text
  const bar = document.createElement('div');
  bar.className = 'bar';
  const fill = document.createElement('div');
  bar.append(fill);
  /** @type {number | null} */
  let shown = null;
  return {
    root,
    /** @param {import('../systems/cards.js').Deal | null} deal Null: not the local player's turn. */
    update(deal) {
      root.classList.toggle('on', deal !== null);
      const count = deal && turnCountdown(deal);
      if (deal) fill.style.transform = `scaleX(${turnShare(deal)})`;
      if (count === shown) return;
      shown = count;
      root.classList.toggle('urgent', count !== null);
      if (count === null) {
        root.replaceChildren(bar);
        return;
      }
      const number = document.createElement('span'); // a new one each second: its animation starts again
      number.className = 'count';
      number.textContent = String(count);
      root.querySelector('.count')?.remove();
      root.prepend(number); // the bar stays in place: its blinking goes on
    },
    reset() {
      shown = null;
      root.classList.remove('on', 'urgent');
      root.replaceChildren(bar);
    }
  };
}

/**
 * @param {import('../main.js').Game} game
 * @param {(card: number) => void} onPick The local player picks this card (index in the deal).
 */
export function createCardPicker(game, onPick) {
  const root = /** @type {HTMLElement} */ (document.querySelector('[data-card-picker]'));
  /** The cards on screen now: made again only for others, another size or another language... */
  let shownCards = '';
  /** ...and who took them and whether they can be picked. */
  let shownState = '';
  /** The turn a pick was sent for (online guests wait for the host): no second pick meanwhile. */
  let sentTurn = -1;
  /** @type {HTMLButtonElement[]} */
  let buttons = []; // one per card of the deal, in its order
  const table = document.createElement('div'); // the cards, apart from the timer: they shrink together to fit
  table.className = 'table';
  const timer = createPickTimer();
  timer.reset();
  const map = createArenaMap(game);

  // The mouse moves the focus too: one highlighted card, whatever picks it (mouse, keys, gamepad).
  root.addEventListener('pointerover', (e) => {
    const button = /** @type {HTMLElement} */ (e.target).closest('button[data-card]');
    if (button instanceof HTMLButtonElement && !button.disabled) button.focus();
  });

  root.addEventListener('click', (e) => {
    const button = /** @type {HTMLElement} */ (e.target).closest('button[data-card]');
    if (!(button instanceof HTMLButtonElement) || button.disabled) return;
    sentTurn = Number(button.dataset.turn);
    for (const b of buttons) b.disabled = true;
    game.events.emit('ui:action');
    onPick(Number(button.dataset.card));
  });

  /**
   * Which cards can be picked and who took the others. The cards stay the same ones, in their places.
   * @param {import('../systems/match.js').Match} match
   * @param {import('../systems/cards.js').Deal} deal
   * @param {boolean} myTurn
   */
  function updateCards(match, deal, myTurn) {
    buttons.forEach((button, i) => {
      const by = deal.takenBy[i];
      button.dataset.turn = String(deal.turn);
      button.disabled = !myTurn || by !== null;
      // Its place in the ranking: the side panel shows whose place that is.
      if (by !== null) markTaken(button, { place: deal.order.indexOf(by) + 1, color: match.world.crabs[by]?.color ?? '#fff' });
    });
    table.inert = map.open; // under the map: nothing is picked unseen
    if (!myTurn) return;
    const free = buttons.filter((b) => !b.disabled);
    (free.find((b) => b.matches(':hover')) ?? free[0])?.focus();
  }

  /** Shrink the cards until they all fit under the timer. */
  function fitTable() {
    table.style.setProperty('zoom', '1');
    const gap = parseFloat(getComputedStyle(table).columnGap);
    const area = { w: root.clientWidth, h: root.clientHeight - timer.root.offsetHeight - gap * 2 };
    const fit = fitGrid(buttons.length, area, { w: buttons[0].offsetWidth, h: buttons[0].offsetHeight }, gap);
    if (fit === 1) return;
    table.style.setProperty('zoom', String(fit * 0.99)); // a bit less: rounding must not wrap one more row
    // Small cards grow more under the pointer: their text can be read.
    const { maxScale, scale } = CARDS.hover;
    for (const b of buttons) b.style.setProperty('--hover-scale', String(Math.min(maxScale, scale / fit)));
  }

  return {
    /** The canvas the arena goes on during the pick, or null (not in the card pick). */
    get map() {
      return map.canvas;
    },
    /**
     * @param {import('../systems/match.js').Match} match
     * @param {number} selfId
     */
    update(match, selfId) {
      const deal = match.phase === 'cards' ? match.deal : null;
      if (!deal) {
        this.hide();
        return;
      }
      map.update();
      const revealed = isRevealed(deal);
      const myTurn = revealed && cardTurn(deal) === selfId && sentTurn !== deal.turn;
      root.hidden = false; // measured below
      const size = `${root.clientWidth}x${root.clientHeight}`;
      const cards = `${game.i18n.language}|${size}|${deal.cards.map((c) => `${c.kind}${c.count}`).join(',')}`;
      if (cards !== shownCards) {
        shownCards = cards;
        shownState = '';
        buttons = deal.cards.map((card, i) => {
          const button = createCardView(game.t, card);
          button.dataset.card = String(i);
          return button;
        });
        table.replaceChildren(...buttons);
        if (!table.isConnected) root.replaceChildren(timer.root, table);
        fitTable();
        if (!revealed) {
          const elapsed = deal.clock + revealTime(deal.cards.length); // the clock reaches 0 when all are face up
          buttons.forEach((b, i) => flipCardView(b, deal.cards[i], flipStart(i) - elapsed));
        }
      }
      const state = `${deal.takenBy.join(',')}|${myTurn}|${map.open}`;
      if (state !== shownState) {
        shownState = state;
        updateCards(match, deal, myTurn);
      }
      timer.update(myTurn ? deal : null);
      if (!myTurn || map.open) return;
      // Keyboard and gamepad: move between the free cards; Enter or Space click the focused one.
      const free = buttons.filter((b) => !b.disabled);
      const at = free.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement));
      const step = (game.input.pressed('right') || game.input.padPressed('right') ? 1 : 0) - (game.input.pressed('left') || game.input.padPressed('left') ? 1 : 0);
      if (step && free.length) free[(at + step + free.length) % free.length].focus();
      if (game.input.padPressed('confirm') && at >= 0) free[at].click();
    },
    hide() {
      map.hide();
      if (root.hidden) return;
      root.hidden = true;
      if (root.contains(document.activeElement)) /** @type {HTMLElement} */ (document.activeElement).blur(); // Space must not pick in combat
      root.replaceChildren();
      timer.reset();
      buttons = [];
      shownCards = shownState = '';
      sentTurn = -1;
    }
  };
}

/** @typedef {ReturnType<typeof createCardPicker>} CardPicker */
