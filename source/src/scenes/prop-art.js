// Props drawn from their shape art (assets/art/<name>.json, made with npm run art): the knife (in
// combat, in the trials and on knife cards), the krill (trial prizes, the fishing and pairs krill,
// krill cards, the heal krill in the arena), the claw (claw cards, the fury claw in the arena), the
// chain ring (around a chained crab in combat), the sea urchin (urchin-art.js), the happy emote (emote-art.js) and the anchor, bubble, chains and target card icons (the anchor and the target also mark crabs in combat). Tint shapes take the color the game gives: the player's color
// on a knife, the krill, card or pickup color on the rest.
// What each design must name (anchors) is in PROPS; the shape editor reads it too.

import anchorDesign from '../../assets/art/anchor.json' with { type: 'json' };
import bubbleDesign from '../../assets/art/bubble.json' with { type: 'json' };
import chainRingDesign from '../../assets/art/chain-ring.json' with { type: 'json' };
import chainsDesign from '../../assets/art/chains.json' with { type: 'json' };
import clawDesign from '../../assets/art/claw.json' with { type: 'json' };
import emoteHappyDesign from '../../assets/art/emote-happy.json' with { type: 'json' };
import knifeDesign from '../../assets/art/knife.json' with { type: 'json' };
import krillDesign from '../../assets/art/krill.json' with { type: 'json' };
// The file is not called urchin.json: ad blockers block that name (tests/file-names.test.js).
import urchinDesign from '../../assets/art/sea-urchin.json' with { type: 'json' };
import targetDesign from '../../assets/art/target.json' with { type: 'json' };
import { CARDS, MARKS, TRIALS } from '../config.js';
import { normalizeArt, phaseAt, silhouette } from '../core/shape-art.js';
import { drawArt, drawStillArt } from '../core/shape-art-draw.js';

/** The prop designs the game draws (checked at load: a broken file fails right away, clearly). */
export const PROP_ART = {
  anchor: normalizeArt(anchorDesign),
  bubble: normalizeArt(bubbleDesign),
  'chain-ring': normalizeArt(chainRingDesign),
  chains: normalizeArt(chainsDesign),
  claw: normalizeArt(clawDesign),
  'emote-happy': normalizeArt(emoteHappyDesign),
  knife: normalizeArt(knifeDesign),
  krill: normalizeArt(krillDesign),
  'sea-urchin': normalizeArt(urchinDesign),
  target: normalizeArt(targetDesign)
};

/** @typedef {keyof typeof PROP_ART} PropName */

/**
 * What each prop design is for, the anchors it needs (shown in the shape editor) and, when the game
 * always draws it in the same color, that tint.
 * @type {Record<PropName, {anchors: string[], note: string, tint?: string}>}
 */
export const PROPS = {
  anchor: { anchors: [], note: 'Anchor: card icon (art units are card pixels) and the glowing anchor over an anchored crab in combat. Tint shapes take the card color (a brighter one in combat).' },
  bubble: { anchors: [], note: 'Bubble shield: card icon (art units are card pixels) and the bubble around a shielded crab in combat (art.radius = its radius there). Tint shapes take the card color.', tint: CARDS.kinds.bubble.color },
  'chain-ring': {
    anchors: [],
    note: 'Ring around a chained crab in combat, drawn over it (it does not turn with the crab). art.radius = the crab body; key frames play in a loop. Tint shapes take the chains card color.',
    tint: CARDS.kinds.chains.color
  },
  chains: { anchors: [], note: 'Chains card icon (the ring in combat is chain-ring). Art units are card pixels; tint shapes take the card color.' },
  claw: { anchors: [], note: 'Claw: card icon (one per claw; art units are card pixels) and the fury claw that drops in the arena (art.radius = its pickup radius). Tint shapes take the card or pickup color.' },
  'emote-happy': { anchors: [], note: 'Happy emote: the face in a bubble over a crab whose player presses Space (drawn by emote-art.js). art.radius = the bubble; the tip of its tail points down at the crab. Parts: "bubble" (turned upside down when it goes under the crab) and "face".' },
  knife: {
    anchors: ['base', 'tip'],
    note: 'Points +x. "base" is where the blade starts (the pincer holds it there), "tip" its point: the game stretches base-to-tip to the knife length (combat, trials, knife cards). Tint shapes take the player color (the card color on cards).'
  },
  krill: { anchors: [], note: 'Krill: trial prizes, fishing and pairs, krill cards, the heal krill that drops in the arena. Drawn around its center, art.radius = the size the game asks for; tint shapes take the krill color.' },
  'sea-urchin': { anchors: [], note: 'Sea urchin: combat and the current trial (drawn by urchin-art.js). Its eyes look at +x: the game turns it the way it moves (at random in the trial, where it stays still). art.radius = the radius that stings.' },
  target: {
    anchors: [],
    note: 'Target: card icon (art units are card pixels) and the mark over a crab that takes more damage in combat. Tint shapes take the card color (a lighter one in combat).'
  }
};

/** Dim krill: a prize not won yet. */
const UNWON = { alpha: 0.2, tint: '#ffffff' };

/**
 * A knife from the blade's base to its tip (world points): the design's base-to-tip line is
 * stretched and turned to fit.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x: number, y: number}} from The blade's base.
 * @param {{x: number, y: number}} to The tip.
 * @param {string} tint The handle color (the player's, or the card's).
 * @param {{glow?: string, art?: import('../core/shape-art.js').Art}} [look] glow: a halo of that color.
 */
export function drawKnifeArt(ctx, from, to, tint, { glow, art = PROP_ART.knife } = {}) {
  const base = art.anchors.base ?? { x: 0, y: 0 };
  const tip = art.anchors.tip ?? { x: art.radius * 2, y: 0 };
  const artLength = Math.hypot(tip.x - base.x, tip.y - base.y) || 1;
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const angle = Math.atan2(to.y - from.y, to.x - from.x) - Math.atan2(tip.y - base.y, tip.x - base.x);
  ctx.save();
  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = 12;
  }
  drawArt(ctx, art, { x: from.x, y: from.y, angle, size: (length / artLength) * art.radius, pivot: base, tint });
  ctx.restore();
}

/**
 * A krill around (x, y), r its size (the design's radius maps to it): glowing in its color when
 * won, dim when not (a prize still to win).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} r
 * @param {boolean} won
 * @param {string} [color]
 * @param {import('../core/shape-art.js').Art} [art]
 */
export function drawKrillArt(ctx, x, y, r, won, color = TRIALS.gold, art = PROP_ART.krill) {
  ctx.save();
  if (won) {
    ctx.shadowColor = color;
    ctx.shadowBlur = r;
  } else ctx.globalAlpha *= UNWON.alpha;
  drawArt(ctx, art, { x, y, size: r, tint: won ? color : UNWON.tint });
  ctx.restore();
}

/**
 * The ring of chains around a chained crab, in the chains card color; its key frames play in a loop.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} r The crab's body radius (the design's radius maps to it).
 * @param {number} time Seconds, for the animation.
 * @param {{art?: import('../core/shape-art.js').Art, phase?: import('../core/shape-art.js').Phase}} [look] phase: that moment instead of time's.
 */
export function drawChainRingArt(ctx, x, y, r, time, { art = PROP_ART['chain-ring'], phase = phaseAt(art, time) } = {}) {
  drawArt(ctx, art, { x, y, size: r, tint: PROPS['chain-ring'].tint, phase });
}

/**
 * The bubble around a shielded crab: the same design as its card.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} r The bubble's radius (the design's radius maps to it).
 */
export function drawBubbleArt(ctx, x, y, r) {
  drawStillArt(ctx, PROP_ART.bubble, { x, y, angle: 0, size: r, tint: PROPS.bubble.tint });
}

/**
 * A card icon around (x, y) at its design size (art units are card pixels), times `scale`.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../core/shape-art.js').Art} art
 * @param {number} x
 * @param {number} y
 * @param {string} tint The card color.
 * @param {number} [scale]
 */
export function drawIconArt(ctx, art, x, y, tint, scale = 1) {
  drawArt(ctx, art, { x, y, size: art.radius * scale, tint });
}

/**
 * A card's picture on a crab in combat: with a see-through black edge around all of it (MARKS.edge) and, if
 * asked for, a halo outside that edge.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../core/shape-art.js').Art} art
 * @param {number} x
 * @param {number} y
 * @param {number} r Its size in game units (the design's radius maps to it).
 * @param {string} tint
 * @param {{blur: number, color: string}} [halo]
 */
export function drawMarkArt(ctx, art, x, y, r, tint, halo) {
  const { color, opacity, width } = MARKS.edge;
  ctx.save();
  ctx.globalAlpha *= opacity;
  if (halo) {
    ctx.shadowColor = halo.color;
    ctx.shadowBlur = halo.blur;
  }
  // As one picture: piece by piece, a see-through edge would be darker where two of them meet.
  drawStillArt(ctx, silhouette(art, (width * art.radius) / r, color), { x, y, angle: 0, size: r });
  ctx.restore();
  drawStillArt(ctx, art, { x, y, angle: 0, size: r, tint });
}
