// One card as HTML: its group, picture, effect and how long it lasts, from top to bottom, a border in its group's color, and,
// once taken, a ring and a badge with the place of who took it. Used by the card pick
// (ui/card-picker.js) and the card preview tool (npm run cards). Styles: .card-picker in style.css.

import { CARDS } from '../config.js';
import { drawCardArt } from '../scenes/card-art.js';
import { cardGroup, cardValue } from '../systems/cards.js';

/** @typedef {import('../i18n/i18n.js').I18n['t']} Translate */

/**
 * A card's name with how many items it shows: "Red knives ×3" (not written on the card itself).
 * @param {Translate} t
 * @param {import('../systems/cards.js').Card} card
 */
export const cardName = (t, card) => (card.count > 1 ? `${t(`card.${card.kind}.name`)} ×${card.count}` : t(`card.${card.kind}.name`));

/**
 * What a card says: its effect, and how long it lasts.
 * @param {Translate} t
 * @param {import('../systems/cards.js').Card} card
 */
export const cardTexts = (t, card) => ({ effect: t(`card.${card.kind}.effect`, { value: cardValue(card) }), lasts: t(`card.lasts.${CARDS.kinds[card.kind].lasts}`) });

/** @param {string} className @param {string} value */
function text(className, value) {
  const el = document.createElement('span');
  el.className = className;
  el.textContent = value;
  return el;
}

/** @param {import('../systems/cards.js').Card} card */
function picture(card) {
  const canvas = document.createElement('canvas');
  const scale = 2; // drawn at twice the size: sharp on high-density screens
  canvas.width = CARDS.artWidth * scale;
  canvas.height = CARDS.artHeight * scale;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  ctx.scale(scale, scale);
  drawCardArt(ctx, card, CARDS.artWidth, CARDS.artHeight);
  return canvas;
}

/**
 * @param {Translate} t
 * @param {import('../systems/cards.js').Card} card
 * @param {{place: number, color: string} | null} taken Who took it: their ranking place and color.
 */
export function createCardView(t, card, taken) {
  const group = cardGroup(card.kind);
  const { effect, lasts } = cardTexts(t, card);
  const button = document.createElement('button');
  button.className = 'card';
  button.style.setProperty('--group', CARDS.groups[group].border);
  button.setAttribute('aria-label', `${cardName(t, card)}: ${effect}. ${lasts}`); // screen readers cannot see the picture
  button.append(text('group', t(`card.group.${group}`)), picture(card), text('effect', effect), text('lasts', lasts));
  if (taken) {
    button.classList.add('taken');
    button.style.setProperty('--player', taken.color);
    button.append(text('by', String(taken.place)));
  }
  return button;
}
