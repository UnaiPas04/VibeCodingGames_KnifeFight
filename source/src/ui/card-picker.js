// Phase C card picker, HTML over the canvas: the dealt cards (each one: ui/card-view.js), which start
// face down and turn over one after another, and on the
// local player's turn the free ones as buttons. Mouse click, keyboard (left/right moves, Enter or
// Space picks) and gamepad (d-pad, A). Shared by the local and the online match scenes; what a pick
// does is decided by systems/match.js (pickMatchCard).

import { cardTurn, flipStart, isRevealed, revealTime } from '../systems/cards.js';
import { createCardView, flipCardView } from './card-view.js';

/**
 * @param {import('../main.js').Game} game
 * @param {(card: number) => void} onPick The local player picks this card (index in the deal).
 */
export function createCardPicker(game, onPick) {
  const root = /** @type {HTMLElement} */ (document.querySelector('[data-card-picker]'));
  /** What is on screen now: rebuilt only when it changes. */
  let shown = '';
  /** The turn a pick was sent for (online guests wait for the host): no second pick meanwhile. */
  let sentTurn = -1;
  /** @type {HTMLButtonElement[]} */
  let buttons = [];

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
   * One card of the deal: a button on the local player's turn, marked once taken.
   * @param {import('../systems/match.js').Match} match
   * @param {import('../systems/cards.js').Deal} deal
   * @param {number} index
   * @param {boolean} canPick
   */
  function dealtCard(match, deal, index, canPick) {
    const by = deal.takenBy[index];
    // Its place in the ranking: the side panel shows whose place that is.
    const taken = by === null ? null : { place: deal.order.indexOf(by) + 1, color: match.world.crabs[by]?.color ?? '#fff' };
    const button = createCardView(game.t, deal.cards[index], taken);
    button.dataset.card = String(index);
    button.dataset.turn = String(deal.turn);
    button.disabled = !canPick || by !== null;
    return button;
  }

  return {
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
      const revealed = isRevealed(deal);
      const myTurn = revealed && cardTurn(deal) === selfId && sentTurn !== deal.turn;
      const key = `${game.i18n.language}|${deal.cards.map((c) => `${c.kind}${c.count}`).join(',')}|${deal.takenBy.join(',')}|${myTurn}`;
      if (key !== shown) {
        shown = key;
        root.hidden = false;
        root.replaceChildren(...deal.cards.map((_, i) => dealtCard(match, deal, i, myTurn)));
        buttons = [...root.querySelectorAll('button')];
        if (!revealed) {
          const elapsed = deal.clock + revealTime(deal.cards.length); // the clock reaches 0 when all are face up
          buttons.forEach((b, i) => flipCardView(b, flipStart(i) - elapsed));
        }
        if (myTurn) buttons.find((b) => !b.disabled)?.focus();
      }
      if (!myTurn) return;
      // Keyboard and gamepad: move between the free cards; Enter or Space click the focused one.
      const free = buttons.filter((b) => !b.disabled);
      const at = free.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement));
      const step = (game.input.pressed('right') || game.input.padPressed('right') ? 1 : 0) - (game.input.pressed('left') || game.input.padPressed('left') ? 1 : 0);
      if (step && free.length) free[(at + step + free.length) % free.length].focus();
      if (game.input.padPressed('confirm') && at >= 0) free[at].click();
    },
    hide() {
      if (root.hidden) return;
      root.hidden = true;
      if (root.contains(document.activeElement)) /** @type {HTMLElement} */ (document.activeElement).blur(); // Space must not pick in combat
      root.replaceChildren();
      buttons = [];
      shown = '';
      sentTurn = -1;
    }
  };
}

/** @typedef {ReturnType<typeof createCardPicker>} CardPicker */
