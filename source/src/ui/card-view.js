// One card as HTML: its group, picture, effect and how long it lasts, from top to bottom, a border in its group's color, and,
// once taken, see-through with a ring and a badge with the place of who took it. Used by the card pick
// (ui/card-picker.js) and the card preview tool (npm run cards). Styles: .card-picker in style.css.

import { CARDS } from '../config.js';
import { createPicture } from '../core/picture.js';
import { drawCardArt } from '../scenes/card-art.js';
import { drawPrizeBack } from '../scenes/card-back.js';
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

/** Pictures are drawn at twice their size: sharp on high-density screens. */
const scale = 2;

/** @param {import('../systems/cards.js').Card} card */
function picture(card) {
  return createPicture(CARDS.artWidth * scale, CARDS.artHeight * scale, (ctx) => {
    ctx.scale(scale, scale);
    drawCardArt(ctx, card, CARDS.artWidth, CARDS.artHeight);
  });
}

/**
 * @param {Translate} t
 * @param {import('../systems/cards.js').Card} card
 */
export function createCardView(t, card) {
  const group = cardGroup(card.kind);
  const { effect, lasts } = cardTexts(t, card);
  const button = document.createElement('button');
  button.className = 'card';
  button.style.setProperty('--group', CARDS.groups[group].border);
  button.style.setProperty('--hover-scale', String(CARDS.hover.scale));
  button.style.setProperty('--hover-time', `${CARDS.hover.time}s`);
  button.setAttribute('aria-label', `${cardName(t, card)}: ${effect}. ${lasts}`); // screen readers cannot see the picture
  button.append(text('group', t(`card.group.${group}`)), picture(card), text('effect', effect), text('lasts', lasts));
  return button;
}

/** Mark a card as taken, where it is. @param {HTMLElement} button A createCardView. @param {{place: number, color: string}} by Who took it: their ranking place and color. */
export function markTaken(button, { color, place }) {
  if (button.classList.contains('taken')) return;
  button.classList.add('taken');
  button.style.setProperty('--player', color);
  button.style.setProperty('--taken-alpha', String(CARDS.takenAlpha));
  button.append(text('by', String(place)));
}

/**
 * Show a card face down and turn it over (CSS animation: .card.flip in style.css). The card must be
 * on the page already: its back is drawn at its size there.
 * @param {HTMLElement} button A createCardView.
 * @param {import('../systems/cards.js').Card} card The card it shows: the back has its group's color.
 * @param {number} delay Seconds until it starts to turn (below 0: it started before).
 */
export function flipCardView(button, card, delay) {
  const w = button.offsetWidth;
  const h = button.offsetHeight;
  const corner = parseFloat(getComputedStyle(button).borderTopLeftRadius);
  const back = createPicture(w * scale, h * scale, (ctx) => {
    ctx.scale(scale, scale);
    drawPrizeBack(ctx, { x: 0, y: 0, w, h }, corner, cardGroup(card.kind));
  });
  back.className = 'back';
  button.append(back);
  button.style.setProperty('--flip-delay', `${delay}s`);
  button.style.setProperty('--flip-time', `${CARDS.flip.time}s`);
  button.classList.add('flip');
}
