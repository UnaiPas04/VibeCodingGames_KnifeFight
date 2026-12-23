// Aim trial drawing: the target, the krill at its center, the swinging knife and the thrown one.

import { TRIALS } from '../../config.js';
import { clamp } from '../../core/math.js';
import { knifeAt } from '../../systems/trials/aim.js';
import { circle, drawKnife, drawKrill } from './kit.js';

const AIM = TRIALS.aim;
const TARGET = AIM.target;
/** Rings of the target. */
const RINGS = 5;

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
  // The knife's path across the target, and the edges of the krill zone on it.
  const zone = AIM.hitZone * radius;
  ctx.strokeStyle = 'rgba(20,20,30,0.45)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(x - radius, y);
  ctx.lineTo(x + radius, y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = TRIALS.gold;
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + side * zone, y - 7);
    ctx.lineTo(x + side * zone, y + 7);
    ctx.stroke();
  }
  drawKrill(ctx, x, y, zone * 0.8, true);

  if (!me) return;
  const color = colorOf(me.id);
  const t = trial.time;
  /** @type {import('../../systems/trials/aim.js').AimPlayer} */
  const s = me.state;
  if (s.stuck && (t < s.stuck.until || me.doneAt !== null)) {
    // Thrown: it drops onto the target and stays stuck there for a while (red if it missed).
    const k = clamp((t - s.stuck.at) / AIM.drop, 0, 1);
    const landed = k >= 1;
    drawKnife(ctx, x + s.stuck.x * radius, y - TARGET.hover * (1 - k) + 4 * k, color, {
      length: TARGET.knife,
      glow: landed && s.stuck.hit,
      blade: landed && !s.stuck.hit ? TARGET.miss : undefined
    });
  } else if (me.doneAt === null) {
    const across = knifeAt(s, t);
    if (across !== null) {
      const kx = x + across * radius;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(kx, y, 5, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      drawKnife(ctx, kx, y - TARGET.hover, color, { length: TARGET.knife });
    }
  }
}
