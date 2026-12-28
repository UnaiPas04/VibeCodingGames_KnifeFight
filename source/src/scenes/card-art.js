// Card pictures: the items a card shows, one per item (knives, krill, claws), placed
// like the dots of a die, or one for the card (anchor, bubble, chains, target), in the card kind's color and with a
// halo around it. Knives and krill are the same designs the game uses
// everywhere; the other icons are their own designs (scenes/prop-art.js, made with npm run art).
// Drawn into each card's small canvas by ui/card-view.js.

import { CARDS } from '../config.js';
import { PROP_ART, drawIconArt, drawKnifeArt } from './prop-art.js';

/** @type {Record<number, [number, number][]>} Where a die shows its dots: columns and rows from -1 to 1. */
const DIE = {
  1: [[0, 0]],
  2: [[1, -1], [-1, 1]],
  3: [[1, -1], [0, 0], [-1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]
};

/** The die face for that many items. @param {number} count */
export function dieSpots(count) {
  const spots = DIE[count];
  if (!spots) throw new Error(`dieSpots: no die face for ${count} items`);
  return spots;
}

/**
 * What a card kind looks like: its name says it (red-knife, golden-claw, rotten-krill...).
 * @param {import('../systems/cards.js').CardKind} kind
 */
const shapeOf = (kind) => (kind.endsWith('-knife') ? 'knife' : kind.endsWith('-krill') ? 'krill' : kind.endsWith('-claw') ? 'claw' : kind);

/**
 * A halo around everything drawn on the canvas so far, as one shape: glowing each shape by itself
 * would paint the halo of one chain link over the next one.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} color
 * @param {number} blur
 */
function addHalo(ctx, color, blur) {
  const { canvas } = ctx;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'destination-over'; // behind the picture
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  // A copy of the picture just outside the canvas: only its shadow falls inside.
  ctx.shadowOffsetX = canvas.width;
  ctx.drawImage(canvas, -canvas.width, 0);
  ctx.restore();
}

/**
 * Draw a card's picture over the whole canvas, which must hold nothing else (the halo goes around
 * everything on it).
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../systems/cards.js').Card} card
 * @param {number} w
 * @param {number} h
 */
export function drawCardArt(ctx, card, w, h) {
  const { halo, icon, item, single, spread } = CARDS.art;
  const color = CARDS.kinds[card.kind].color;
  const shape = shapeOf(card.kind);
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  // Laid out for CARDS.artWidth x artHeight around (0, 0), then scaled to fit any size.
  const fit = Math.min(w / CARDS.artWidth, h / CARDS.artHeight);
  ctx.translate(w / 2, h / 2);
  ctx.scale(fit, fit);
  if (shape === 'anchor' || shape === 'bubble' || shape === 'chains' || shape === 'target') drawIconArt(ctx, PROP_ART[shape], 0, 0, color, icon);
  else {
    const size = card.count === 1 ? single : 1;
    const knife = item.knife * size;
    for (const [col, row] of dieSpots(card.count)) {
      const x = col * spread.x;
      const y = row * spread.y;
      if (shape === 'knife') {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(item.knifeWidth, 1); // it points up: only its width grows
        drawKnifeArt(ctx, { x: 0, y: knife / 2 }, { x: 0, y: -knife / 2 }, color);
        ctx.restore();
      }
      else if (shape === 'krill') drawIconArt(ctx, PROP_ART.krill, x, y, color, (size * item.krill) / PROP_ART.krill.radius);
      else if (shape === 'claw') drawIconArt(ctx, PROP_ART.claw, x, y, color, size * item.claw);
    }
  }
  ctx.restore();
  addHalo(ctx, color, halo);
}
