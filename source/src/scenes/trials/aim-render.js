// Aim trial drawing: the target, the krill at its center, the line the knife swings along (a new
// angle for every knife), the swinging knife, the thrown one, and where the others' knives land
// (see-through, in their colors, for a moment).

import { TRIALS } from '../../config.js';
import { clamp } from '../../core/math.js';
import { knifeAt, swingAngle, targetPoint } from '../../systems/trials/aim.js';
import { circle, drawKnife, drawKrill } from './kit.js';

const AIM = TRIALS.aim;
const TARGET = AIM.target;
/** Rings of the target. */
const RINGS = 5;

/**
 * Per trial: where each other player's knife last landed, and when it was first seen there.
 * @type {WeakMap<import('../../systems/trial.js').Trial, Map<number, {x: number, y: number, since: number}>>}
 */
const landings = new WeakMap();

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer | null} me
 * @param {(id: number) => string} colorOf
 */
export function drawAim(ctx, trial, me, colorOf) {
  const { x, y, radius } = TARGET;
  for (let i = 0; i < RINGS; i++) {
    ctx.fillStyle = TARGET.rings[i % TARGET.rings.length];
    circle(ctx, x, y, radius * (1 - i / RINGS));
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 2;
  circle(ctx, x, y, radius);
  ctx.stroke();
  const zone = AIM.hitZone * radius;
  const t = trial.time;
  /** @type {import('../../systems/trials/aim.js').AimPlayer | null} */
  const s = me?.state ?? null;
  const thrown = s?.stuck && (t < s.stuck.until || me?.doneAt !== null) ? s.stuck : null;
  if (s && me?.doneAt === null) drawLine(ctx, thrown ? thrown.angle : swingAngle(s), zone);
  drawKrill(ctx, x, y, zone * TARGET.krillSize, true);
  drawRivals(ctx, trial, me, colorOf);

  if (!me || !s) return;
  const color = colorOf(me.id);
  if (thrown) {
    // Thrown: it drops onto the target and stays stuck there for a while (red if it missed).
    const k = clamp((t - thrown.at) / AIM.drop, 0, 1);
    const landed = k >= 1;
    const at = targetPoint(thrown.x, thrown.angle);
    drawKnife(ctx, at.x, at.y - TARGET.hover * (1 - k) + 4 * k, landed && !thrown.hit ? TARGET.miss : color, {
      length: TARGET.knife,
      glow: landed && thrown.hit
    });
  } else if (me.doneAt === null) {
    const across = knifeAt(s, t);
    if (across !== null) {
      const at = targetPoint(across, swingAngle(s));
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(at.x, at.y, 5, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      drawKnife(ctx, at.x, at.y - TARGET.hover, color, { length: TARGET.knife });
    }
  }
}

/**
 * The line the knife swings along, through the center at `angle`, and the edges of the krill zone.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} angle
 * @param {number} zone
 */
function drawLine(ctx, angle, zone) {
  const a = targetPoint(-1, angle);
  const b = targetPoint(1, angle);
  ctx.strokeStyle = 'rgba(20,20,30,0.45)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // Ticks across the line at the krill zone's edges.
  const nx = -Math.sin(angle) * 7;
  const ny = Math.cos(angle) * 7;
  ctx.strokeStyle = TRIALS.gold;
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    const p = targetPoint((side * zone) / TARGET.radius, angle);
    ctx.beginPath();
    ctx.moveTo(p.x - nx, p.y - ny);
    ctx.lineTo(p.x + nx, p.y + ny);
    ctx.stroke();
  }
}

/**
 * The other players' knives where they last landed (their cursors), see-through in their colors,
 * fading out after AIM.rivalShow seconds; never while they aim.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer | null} me
 * @param {(id: number) => string} colorOf
 */
function drawRivals(ctx, trial, me, colorOf) {
  let seen = landings.get(trial);
  if (!seen) landings.set(trial, (seen = new Map()));
  for (const p of trial.players) {
    if (p === me || !p.cursor) continue;
    const last = seen.get(p.id);
    if (!last || last.x !== p.cursor.x || last.y !== p.cursor.y) seen.set(p.id, { ...p.cursor, since: trial.time });
    const land = /** @type {{x: number, y: number, since: number}} */ (seen.get(p.id));
    const fade = 1 - clamp((trial.time - land.since - AIM.rivalShow) / AIM.rivalFade, 0, 1);
    if (fade <= 0) continue;
    ctx.globalAlpha = AIM.rivalAlpha * fade;
    drawKnife(ctx, land.x, land.y + 4, colorOf(p.id), { length: TARGET.knife * 0.8 });
    ctx.globalAlpha = 1;
  }
}

/**
 * Where a krill won in this trial flies from to the krill row: the krill at the center of the target.
 * @param {import('../../systems/trial.js').Trial} trial
 * @param {import('../../systems/trial.js').TrialPlayer} me
 * @returns {{x: number, y: number}[]}
 */
export const aimPrizeFrom = (trial, me) => [{ x: TARGET.x, y: TARGET.y }];
