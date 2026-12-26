// Draws a tutorial video (tutorial/demos.js) with the game's own drawing: the combat world, the
// trials and the cards, seen through the video's camera, plus the controls the script is using
// (WASD keys, the mouse and the pointer) on top. Reads the demo, never changes it.

import { CARDS, CRAB, CRAB_COLORS, TRIALS, TUTORIAL, VIEW } from '../config.js';
import { createEffects, drawWorld } from '../scenes/play-render.js';
import { drawCardArt } from '../scenes/card-art.js';
import { CRAB_SHAPES, drawCrabArt } from '../scenes/crab-art.js';
import { drawPhase } from '../scenes/trial-render.js';
import { cardTexts } from '../ui/card-view.js';
import { CARD_DEMO, CARD_PLACES, HERO_ID, demoCue, demoFrame, pickTurn } from './demos.js';

const TAU = Math.PI * 2;
/** Card art is drawn this many times larger than the card, so it stays sharp when zoomed. */
const ART_SCALE = 3;

/**
 * @param {import('../ui/card-view.js').Translate} t Translates a text key (card groups, words some trials draw).
 */
export function createDemoPainter(t) {
  let effects = createEffects();
  /** @type {Map<string, HTMLCanvasElement>} Card pictures, drawn once. */
  const arts = new Map();

  /** @param {import('../systems/cards.js').Card} card @param {number} w @param {number} h */
  function cardArt(card, w, h) {
    const key = `${card.kind}:${card.count}`;
    let canvas = arts.get(key);
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = w * ART_SCALE;
      canvas.height = h * ART_SCALE;
      const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
      ctx.scale(ART_SCALE, ART_SCALE);
      drawCardArt(ctx, card, w, h);
      arts.set(key, canvas);
    }
    return canvas;
  }

  return {
    /** A video started (again): forget its sparks and walk animations. */
    reset() {
      effects = createEffects();
    },
    /**
     * @param {import('./demos.js').Demo} demo
     * @param {import('../entities/crab.js').GameEvent[]} events
     * @param {number} dt
     */
    feed(demo, events, dt) {
      if (!demo.world) return;
      effects.add(events);
      effects.update(dt, demo.world.crabs);
    },
    /**
     * Draw the video over the whole logical view (VIEW.width x VIEW.height).
     * @param {CanvasRenderingContext2D} ctx
     * @param {import('./demos.js').Demo} demo
     */
    draw(ctx, demo) {
      const frame = demoFrame(demo);
      const cam = frame.camera;
      ctx.fillStyle = VIEW.background;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      if (demo.kind === 'trials') {
        ctx.fillStyle = TRIALS.dim; // the same shade as the dimmed arena, past its edge
        ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      }
      ctx.save();
      ctx.translate(VIEW.width / 2, VIEW.height / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);
      if (demo.kind === 'cards') {
        drawRanking(ctx, demo, t);
        drawCards(ctx, demo.picks, cardArt, t);
      }
      else if (demo.world) drawWorld(ctx, demo.world, effects, HERO_ID);
      if (demo.match) drawPhase(ctx, demo.match, HERO_ID, t);
      ctx.restore();

      const input = demo.input;
      if (!input) return;
      if (frame.pointer) drawPointer(ctx, (input.cursor.x - cam.x) * cam.zoom + VIEW.width / 2, (input.cursor.y - cam.y) * cam.zoom + VIEW.height / 2);
      const k = TUTORIAL.key.size;
      const pad = k * 0.35;
      // The word of the moment ("Hold", "Release!"...) over the drawn controls, at the right edge.
      const cue = demoCue(demo);
      if (cue && (frame.show.mouse || frame.show.keys)) drawCue(ctx, t(`tutorial.cue.${cue}`), VIEW.width - k * 0.8, VIEW.height - k * 3.4 - pad - 10);
      if (frame.show.keys) {
        const x = k * 0.8;
        const y = VIEW.height - k * 2.95;
        drawPanel(ctx, x - pad, y - pad, k * 3.3 + pad * 2, k * 2.15 + pad * 2);
        drawKeys(ctx, x, y, input.keys);
      }
      if (frame.show.mouse) {
        const x = VIEW.width - k * 2.5;
        const y = VIEW.height - k * 3.4;
        drawPanel(ctx, x - k * 1.25, y - pad, k * 1.25 + k * 1.7 + pad, k * 2.6 + pad * 2);
        drawMouse(ctx, x, y, input, demo.time);
      }
    }
  };
}

/** Color of a place in the card pick video: the player's, then grey bots. @param {number} place */
const placeColor = (place) => (place === 0 ? CRAB_COLORS[0] : CRAB.botColor);

/**
 * The last trial's ranking: one row per place (number, crab, the player's name); an arrow points
 * at whoever picks now.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('./demos.js').Demo} demo
 * @param {(key: string) => string} t
 */
function drawRanking(ctx, demo, t) {
  const { x, y, gap } = CARD_DEMO.ranking;
  const turn = pickTurn(demo);
  ctx.textBaseline = 'middle';
  // Its title, the same words as the ranking after every trial.
  ctx.fillStyle = TUTORIAL.key.text;
  ctx.font = TUTORIAL.card.groupFont;
  ctx.textAlign = 'center';
  ctx.globalAlpha = 0.7;
  ctx.fillText(t('trial.ranking'), x, y - gap * 0.9);
  for (let place = 0; place < CARD_PLACES; place++) {
    const ry = y + place * gap;
    ctx.globalAlpha = place < turn ? 0.45 : 1; // already picked
    ctx.fillStyle = TUTORIAL.key.text;
    ctx.font = TUTORIAL.card.placeFont;
    ctx.textAlign = 'right';
    ctx.fillText(String(place + 1), x - 14, ry);
    drawCrabArt(ctx, CRAB_SHAPES, { x, y: ry, r: TUTORIAL.card.crabRadius, facing: 0, tint: placeColor(place), armed: false });
    if (place === 0 && demo.heroName) {
      ctx.textAlign = 'left';
      ctx.font = TUTORIAL.card.groupFont;
      ctx.fillText(demo.heroName, x + 13, ry);
    }
    if (place === turn) {
      ctx.fillStyle = TUTORIAL.key.pressed;
      ctx.beginPath();
      ctx.moveTo(x - 34, ry - 5);
      ctx.lineTo(x - 26, ry);
      ctx.lineTo(x - 34, ry + 5);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * The cards of the card pick video; a picked card shows the color and place of who took it.
 * @param {CanvasRenderingContext2D} ctx
 * @param {(number | null)[]} picks
 * @param {(card: import('../systems/cards.js').Card, w: number, h: number) => HTMLCanvasElement} artOf
 * @param {import('../ui/card-view.js').Translate} t
 */
function drawCards(ctx, picks, artOf, t) {
  CARD_DEMO.cards.forEach(({ card, x, y, w, h }, i) => {
    const left = x - w / 2;
    const top = y - h / 2;
    const by = picks[i];
    const group = CARDS.kinds[card.kind].group;
    ctx.fillStyle = TUTORIAL.card.fill;
    ctx.strokeStyle = CARDS.groups[group].border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(left, top, w, h, 5);
    ctx.fill();
    ctx.stroke();
    // Like the game's cards (ui/card-view.js): group, picture, effect and how long it lasts.
    const { effect, lasts } = cardTexts(t, card);
    const { effectFont, groupFont, lastsFont, lineHeight } = TUTORIAL.card;
    const artTop = top + lineHeight * 1.6;
    const artHeight = (w * CARDS.artHeight) / CARDS.artWidth;
    ctx.drawImage(artOf(card, w, artHeight), left, artTop, w, artHeight);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // The group in its color: what gold, green and grey mean, without reading more.
    ctx.fillStyle = CARDS.groups[group].border;
    ctx.font = groupFont;
    ctx.fillText(t(`card.group.${group}`), x, top + lineHeight, w - 6);
    ctx.fillStyle = TUTORIAL.key.text;
    ctx.font = effectFont;
    wrapText(ctx, effect, w - 6).forEach((line, n) => ctx.fillText(line, x, artTop + artHeight + lineHeight * (n + 0.5)));
    ctx.font = lastsFont;
    ctx.fillText(lasts, x, top + h - lineHeight * 0.8, w - 6);
    if (by === null) return;
    // Taken: a ring and a badge with the place, in the color of who took it.
    ctx.strokeStyle = placeColor(by);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(left - 4, top - 4, w + 8, h + 8, 8);
    ctx.stroke();
    ctx.fillStyle = placeColor(by);
    ctx.beginPath();
    ctx.arc(left + w, top, 8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = TUTORIAL.key.textPressed;
    ctx.font = TUTORIAL.card.placeFont;
    ctx.fillText(String(by + 1), left + w, top + 1);
  });
}

/**
 * Split a text into lines that fit a width (its own line breaks stay), in the context's current font.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} width
 */
function wrapText(ctx, text, width) {
  /** @type {string[]} */
  const lines = [];
  for (const part of text.split('\n')) {
    let line = '';
    for (const word of part.split(' ')) {
      const longer = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(longer).width > width) {
        lines.push(line);
        line = word;
      } else line = longer;
    }
    lines.push(line);
  }
  return lines;
}

/**
 * A big outlined word, its right end at (x, y).
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} x
 * @param {number} y
 */
function drawCue(ctx, text, x, y) {
  ctx.font = TUTORIAL.cue.font;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = TUTORIAL.cue.outline;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = TUTORIAL.cue.color;
  ctx.fillText(text, x, y);
}

/** The dark box behind the drawn controls, so they read over any background. @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} w @param {number} h */
function drawPanel(ctx, x, y, w, h) {
  ctx.fillStyle = TUTORIAL.key.panel;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
}

/** An arrow pointer with its tip at (x, y). @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y */
function drawPointer(ctx, x, y) {
  const s = TUTORIAL.cursor.size;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y + s * 1.5);
  ctx.lineTo(x + s * 0.4, y + s * 1.12);
  ctx.lineTo(x + s * 0.68, y + s * 1.72);
  ctx.lineTo(x + s * 0.92, y + s * 1.6);
  ctx.lineTo(x + s * 0.64, y + s * 1.02);
  ctx.lineTo(x + s * 1.1, y + s * 1.02);
  ctx.closePath();
  ctx.fillStyle = TUTORIAL.cursor.fill;
  ctx.strokeStyle = TUTORIAL.cursor.outline;
  ctx.lineWidth = 1.5;
  ctx.fill();
  ctx.stroke();
}

/**
 * W above A S D; held keys light up.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x Left edge.
 * @param {number} y Top edge.
 * @param {string} held Letters of the held keys.
 */
function drawKeys(ctx, x, y, held) {
  const k = TUTORIAL.key.size;
  const gap = k * 0.15;
  /** @type {[string, number, number][]} */
  const keys = [['w', 1, 0], ['a', 0, 1], ['s', 1, 1], ['d', 2, 1]];
  for (const [letter, col, row] of keys) {
    const on = held.includes(letter);
    const kx = x + col * (k + gap);
    const ky = y + row * (k + gap);
    ctx.fillStyle = on ? TUTORIAL.key.pressed : TUTORIAL.key.fill;
    ctx.beginPath();
    ctx.roundRect(kx, ky, k, k, 4);
    ctx.fill();
    ctx.fillStyle = on ? TUTORIAL.key.textPressed : TUTORIAL.key.text;
    ctx.font = `700 ${Math.round(k * 0.55)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter.toUpperCase(), kx + k / 2, ky + k / 2 + 1);
  }
}

/**
 * A mouse seen from above: held buttons light up, the wheel shows stripes rolling while it turns.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x Left edge.
 * @param {number} y Top edge.
 * @param {import('./demos.js').DemoInput} input
 * @param {number} time
 */
function drawMouse(ctx, x, y, input, time) {
  const k = TUTORIAL.key.size;
  const w = k * 1.7;
  const h = k * 2.6;
  const split = h * 0.42; // where the buttons end
  const button = (/** @type {boolean} */ on, /** @type {number} */ side) => {
    ctx.fillStyle = on ? TUTORIAL.key.pressed : TUTORIAL.key.fill;
    ctx.beginPath();
    if (side < 0) ctx.roundRect(x, y, w / 2 - 1, split, [w / 2, 0, 0, 0]);
    else ctx.roundRect(x + w / 2 + 1, y, w / 2 - 1, split, [0, w / 2, 0, 0]);
    ctx.fill();
  };
  button(input.left, -1);
  button(input.right, 1);
  ctx.fillStyle = TUTORIAL.key.fill;
  ctx.beginPath();
  ctx.roundRect(x, y + split + 2, w, h - split - 2, [0, 0, w / 2, w / 2]);
  ctx.fill();
  // The wheel, between the buttons.
  const ww = w * 0.2;
  const wh = split * 0.6;
  const wx = x + (w - ww) / 2;
  const wy = y + split * 0.2;
  ctx.fillStyle = input.wheel ? TUTORIAL.key.pressed : VIEW.background;
  ctx.beginPath();
  ctx.roundRect(wx, wy, ww, wh, ww / 2);
  ctx.fill();
  if (input.wheel) {
    ctx.strokeStyle = TUTORIAL.key.textPressed;
    ctx.lineWidth = 1;
    const roll = (time * 4) % 1;
    for (let i = 0; i < 3; i++) {
      const sy = wy + ((i + roll) / 3) * wh;
      ctx.beginPath();
      ctx.moveTo(wx + 1, sy);
      ctx.lineTo(wx + ww - 1, sy);
      ctx.stroke();
    }
    // A turning arrow next to the mouse: keep turning.
    ctx.strokeStyle = TUTORIAL.key.pressed;
    ctx.lineWidth = 2;
    const cx = x - k * 0.7;
    const cy = y + split / 2;
    const a = time * TAU;
    ctx.beginPath();
    ctx.arc(cx, cy, k * 0.35, a, a + TAU * 0.75);
    ctx.stroke();
  }
}
