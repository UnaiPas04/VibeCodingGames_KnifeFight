// Card pictures: the items a card shows, one per item (knives, krill, claws) or one for the card
// (chains, bubble), in the card kind's color. Knives and krill are the same designs the game uses
// everywhere; the other icons are their own designs (scenes/prop-art.js, made with npm run art).
// Drawn into each card's small canvas by ui/card-picker.js.

import { CARDS } from '../config.js';
import { PROP_ART, drawIconArt, drawKnifeArt, drawKrillArt } from './prop-art.js';

/** Knife on a card: blade length, and how far below the middle its tip is. */
const CARD_KNIFE = { length: 20, tipBelow: 15 };
/** Krill on a card: its size. */
const CARD_KRILL = 8;
/** Most room between two items of a card. */
const MAX_GAP = 22;

/**
 * What a card kind looks like: its name says it (red-knife, golden-claw, rotten-krill...).
 * @param {import('../systems/cards.js').CardKind} kind
 */
const shapeOf = (kind) => (kind.endsWith('-knife') ? 'knife' : kind.endsWith('-krill') ? 'krill' : kind.endsWith('-claw') ? 'claw' : kind);

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../systems/cards.js').Card} card
 * @param {number} w
 * @param {number} h
 */
export function drawCardArt(ctx, card, w, h) {
  ctx.clearRect(0, 0, w, h);
  const color = CARDS.kinds[card.kind].color;
  const shape = shapeOf(card.kind);
  if (shape === 'chains' || shape === 'bubble') {
    drawIconArt(ctx, PROP_ART[shape], w / 2, h / 2, color);
    return;
  }
  const n = card.count;
  const gap = Math.min(w / (n + 1), MAX_GAP);
  for (let i = 0; i < n; i++) {
    const x = w / 2 + (i - (n - 1) / 2) * gap;
    const y = h / 2;
    if (shape === 'knife') drawKnifeArt(ctx, { x, y: y + CARD_KNIFE.tipBelow - CARD_KNIFE.length }, { x, y: y + CARD_KNIFE.tipBelow }, color);
    else if (shape === 'krill') drawKrillArt(ctx, x, y, CARD_KRILL, true, color);
    else if (shape === 'claw') drawIconArt(ctx, PROP_ART.claw, x, y, color);
  }
}
