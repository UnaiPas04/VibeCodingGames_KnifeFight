// Phase C card picker, HTML over the canvas: the dealt cards (picture, name, effect, group), who
// took each one, and on the local player's turn the free cards as buttons. Mouse click, keyboard
// (left/right moves, Enter or Space picks) and gamepad (d-pad, A). Shared by the local and the
// online match scenes; what a pick does is decided by systems/match.js (pickMatchCard).

import { CARDS } from '../config.js';
import { drawCardArt } from '../scenes/card-art.js';
import { cardGroup, cardTurn, cardValue } from '../systems/cards.js';

/**
 * A card's name with how many items it shows: "Red knives ×3".
 * @param {import('../main.js').Game} game
 * @param {import('../systems/cards.js').Card} card
 */
export const cardName = (game, card) => (card.count > 1 ? `${game.t(`card.${card.kind}.name`)} ×${card.count}` : game.t(`card.${card.kind}.name`));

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
   * One card.
   * @param {import('../systems/match.js').Match} match
   * @param {import('../systems/cards.js').Card} card
   * @param {number} index
   * @param {boolean} canPick
   * @param {number} selfId
   */
  function cardElement(match, card, index, canPick, selfId) {
    const deal = /** @type {import('../systems/cards.js').Deal} */ (match.deal);
    const group = cardGroup(card.kind);
    const by = deal.takenBy[index];
    const button = document.createElement('button');
    button.className = 'card';
    button.dataset.card = String(index);
    button.dataset.turn = String(deal.turn);
    button.style.setProperty('--group', CARDS.groups[group].border);
    button.disabled = !canPick || by !== null;
    button.classList.toggle('taken', by !== null);
    button.classList.toggle('mine', by !== null && by === selfId);
    const art = document.createElement('canvas');
    const scale = 2; // drawn at twice the size: sharp on high-density screens
    art.width = CARDS.artWidth * scale;
    art.height = CARDS.artHeight * scale;
    art.style.width = `${CARDS.artWidth}px`; // the height follows (compact cards shrink it)
    const ctx = /** @type {CanvasRenderingContext2D} */ (art.getContext('2d'));
    ctx.scale(scale, scale);
    drawCardArt(ctx, card, CARDS.artWidth, CARDS.artHeight);
    const text = (/** @type {string} */ cls, /** @type {string} */ value) => {
      const el = document.createElement('span');
      el.className = cls;
      el.textContent = value;
      return el;
    };
    button.append(
      text('group', game.t(`card.group.${group}`)),
      art,
      text('name', cardName(game, card)),
      text('effect', game.t(`card.${card.kind}.effect`, { value: cardValue(card) }))
    );
    if (by !== null) {
      const crab = match.world.crabs[by];
      const who = text('by', crab?.name ?? '');
      who.style.setProperty('--player', crab?.color ?? '#fff');
      button.append(who);
    }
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
      const myTurn = cardTurn(deal) === selfId && sentTurn !== deal.turn;
      const key = `${game.i18n.language}|${deal.cards.map((c) => `${c.kind}${c.count}`).join(',')}|${deal.takenBy.join(',')}|${myTurn}`;
      if (key !== shown) {
        shown = key;
        root.hidden = false;
        buttons = deal.cards.map((card, i) => cardElement(match, card, i, myTurn, selfId));
        root.replaceChildren(...buttons);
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
