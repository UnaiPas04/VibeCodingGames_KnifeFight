// The sea urchin's drawing, shared by the combat (play-render.js) and the current trial.

const TAU = Math.PI * 2;
const SPINES = 12;

/**
 * A dark ball with spines.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x @param {number} y
 * @param {number} r The radius that stings.
 * @param {number} [turn] Radians the spines are turned.
 */
export function drawUrchin(ctx, x, y, r, turn = 0) {
  ctx.strokeStyle = '#3d2152';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < SPINES; i++) {
    const a = turn + (i / SPINES) * TAU;
    ctx.moveTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6);
    ctx.lineTo(x + Math.cos(a) * r * 1.35, y + Math.sin(a) * r * 1.35);
  }
  ctx.stroke();
  ctx.fillStyle = '#5b2f7a';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.75, 0, TAU);
  ctx.fill();
}
