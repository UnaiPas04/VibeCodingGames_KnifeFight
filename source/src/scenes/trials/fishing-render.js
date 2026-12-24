// Fishing trial drawing: the pond, the swimming krill, caught ones with the catcher's knife in
// them, ripples where players clicked and everyone's knife where their pointer is.

import { TRIALS } from '../../config.js';
import { krillAt, swimmingKrill } from '../../systems/trials/fishing.js';
import { circle, drawKnife, drawKrill } from './kit.js';

const FISH = TRIALS.fishing;
const POND = FISH.pond;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer | null} me
 * @param {(id: number) => string} colorOf
 */
export function drawFishing(ctx, trial, me, colorOf) {
  const t = trial.time;
  ctx.fillStyle = POND.water;
  circle(ctx, POND.x, POND.y, POND.radius);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,220,255,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([4, 8]);
  ctx.strokeStyle = 'rgba(160,220,255,0.18)';
  circle(ctx, POND.x, POND.y, POND.lane);
  ctx.stroke();
  ctx.setLineDash([]);

  // Ripples of every click this machine knows about.
  for (const p of trial.players) {
    for (const c of p.state.clicks) {
      const k = (t - c.t) / FISH.ripple;
      if (k < 0 || k >= 1) continue;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = colorOf(p.id);
      ctx.lineWidth = 1.5;
      circle(ctx, c.x, c.y, 3 + k * 14);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  for (const k of swimmingKrill(trial, t)) drawKrill(ctx, k.x, k.y, 7, true);
  // Just caught: the krill stops with the catcher's knife in it.
  /** @type {import('../../systems/trials/fishing.js').Slot[]} */
  const slots = trial.shared.slots;
  slots.forEach((slot, index) => {
    if (slot.takenBy < 0 || t >= slot.takenAt + FISH.stuck) return;
    const at = krillAt(trial.seed, index, slot, slot.takenAt);
    if (slot.takenBy !== me?.id) drawKrill(ctx, at.x, at.y, 7, true); // the own catch flies to the krill row
    drawKnife(ctx, at.x, at.y, colorOf(slot.takenBy), { length: 18, glow: true });
  });

  // Everyone's knife where their pointer is: the others smaller and see-through.
  for (const p of trial.players) {
    if (!p.cursor || p === me) continue;
    ctx.globalAlpha = 0.65;
    drawKnife(ctx, p.cursor.x, p.cursor.y, colorOf(p.id), { length: 14 });
  }
  ctx.globalAlpha = 1;
  if (me?.cursor && me.doneAt === null) {
    ctx.globalAlpha = t < me.state.coolUntil ? 0.45 : 1; // dim while the click cools down
    drawKnife(ctx, me.cursor.x, me.cursor.y, colorOf(me.id), { length: 18 });
    ctx.globalAlpha = 1;
  }
}

/**
 * Where a krill won in this trial flies from to the krill row: the krill the player caught last (the middle of the pond if it is not known).
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer} me
 * @returns {{x: number, y: number}[]}
 */
export function fishingPrizeFrom(trial, me) {
  /** @type {import('../../systems/trials/fishing.js').Slot[]} */
  const slots = trial.shared.slots;
  let last = -1;
  slots.forEach((slot, i) => {
    if (slot.takenBy === me.id && (last < 0 || slot.takenAt > slots[last].takenAt)) last = i;
  });
  if (last < 0) return [{ x: POND.x, y: POND.y }];
  return [krillAt(trial.seed, last, slots[last], slots[last].takenAt)];
}
