// Tide editor page (development tool, never shipped with the game): the points of the tide on a
// timeline, over the arena as the game itself draws it at the moment of the playhead.

import { ARENA, CRAB, PICKUPS, ROUNDS, VIEW } from '/source/src/config.js';
import { normalizeTide, shoreShare } from '/source/src/systems/tide.js';
import { createWorld } from '/source/src/systems/world.js';
import { createEffects, drawWorld } from '/source/src/scenes/play-render.js';

const FILE = '/source/assets/data/tide.json';
const { max: MAX, maxLength: MAX_LENGTH, min: MIN } = ARENA.tide;
const GAP = 0.1; // least seconds between two points
const SNAP_PX = 7; // values snap when this close on screen
const SNAP_TIME = 0.5;
const DOUBLE_CLICK_MS = 400;
const PAD = { left: 46, right: 16, top: 12, bottom: 34 };
const $ = (id) => document.getElementById(id);
const svg = $('timeline');
const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), hi);
const round = (n) => Number(n.toFixed(3)) + 0;
const clone = (o) => structuredClone(o);

let tide = normalizeTide(await (await fetch(FILE, { cache: 'no-store' })).json());
let saved = JSON.stringify(tide);
let selected = 0; // point, and the stretch that starts at it
let time = 0;
let playing = false;
const undo = [];
const redo = [];
/** What is being dragged: {kind: 'point' | 'in' | 'out' | 'time', i, ghost}. */
let drag = null;

// ---- Changes -------------------------------------------------------------------------------

/** Remember the tide before a change. */
function remember(before = clone(tide)) {
  undo.push(before);
  redo.length = 0;
}

/** Change the tide in one undoable step. */
function change(fn) {
  const before = clone(tide);
  fn();
  if (JSON.stringify(before) !== JSON.stringify(tide)) remember(before);
  render();
}

function step(from, to) {
  if (!from.length) return;
  to.push(clone(tide));
  tide = from.pop();
  selected = Math.min(selected, tide.points.length - 1);
  render();
}

const spanOf = (i) => (tide.points[i + 1]?.t ?? tide.length) - tide.points[i].t;
const before = (i) => (i + tide.points.length - 1) % tide.points.length;

/** Handles for a stretch that has none yet: flat ones, a third of it long (it eases in and out). */
function giveHandles(i) {
  const a = tide.points[i];
  const b = tide.points[(i + 1) % tide.points.length];
  const third = round(spanOf(i) * 0.364);
  if (!a.out.t && !a.out.value) a.out = { t: third, value: 0 };
  if (!b.in.t && !b.in.value) b.in = { t: -third, value: 0 };
}

function setEase(i, ease) {
  tide.points[i].ease = ease;
  if (ease === 'bezier') giveHandles(i);
}

/** Move a point, never past its neighbors (the first one stays at 0). */
function movePoint(i, t, value) {
  const p = tide.points[i];
  if (i > 0) p.t = round(clamp(t, tide.points[i - 1].t + GAP, (tide.points[i + 1]?.t ?? tide.length) - GAP));
  p.value = round(clamp(value, MIN, MAX));
}

function addPoint(t, value) {
  const at = tide.points.findIndex((p) => p.t > t);
  const i = at < 0 ? tide.points.length : at;
  const prev = tide.points[i - 1];
  const next = tide.points[i]?.t ?? tide.length;
  if (t - prev.t < GAP || next - t < GAP) return;
  change(() => {
    tide.points.splice(i, 0, { t: round(t), value: round(clamp(value, MIN, MAX)), ease: prev.ease, in: { t: 0, value: 0 }, out: { t: 0, value: 0 } });
    if (prev.ease === 'bezier') {
      giveHandles(i - 1);
      giveHandles(i);
    }
    selected = i;
  });
}

function removePoint() {
  if (selected === 0) return say('The first point cannot be removed: the loop starts there.', 'error');
  change(() => {
    tide.points.splice(selected, 1);
    selected--;
  });
}

function setLength(length) {
  const last = tide.points[tide.points.length - 1].t;
  if (!(length > 0)) return render();
  change(() => {
    if ($('stretch').checked) {
      const next = clamp(length, tide.points.length, MAX_LENGTH); // at least 1 s per point
      const k = next / tide.length;
      for (const p of tide.points) {
        p.t = round(p.t * k);
        p.in.t = round(p.in.t * k);
        p.out.t = round(p.out.t * k);
      }
      tide.length = round(next);
    } else tide.length = round(clamp(length, last + GAP, MAX_LENGTH));
  });
}

// ---- Timeline ------------------------------------------------------------------------------

const size = () => ({ w: svg.clientWidth, h: svg.clientHeight });
const plotW = () => size().w - PAD.left - PAD.right;
const plotH = () => size().h - PAD.top - PAD.bottom;
const xOf = (t) => PAD.left + (t / tide.length) * plotW();
const yOf = (v) => PAD.top + (1 - v) * plotH(); // the whole arena, 0 to 100%
const tOf = (x) => ((x - PAD.left) / plotW()) * tide.length;
const vOf = (y) => 1 - (y - PAD.top) / plotH();

/** Points of the curve from t0 to t1, as the game reads it, or a share of it. */
function path(t0, t1, share = 1) {
  const n = Math.max(2, Math.ceil(((t1 - t0) / tide.length) * plotW() / 3));
  return Array.from({ length: n + 1 }, (_, k) => {
    const t = t0 + ((t1 - t0) * k) / n;
    // The end of the loop is its start: look just before it.
    return `${xOf(t).toFixed(1)},${yOf(shoreShare(tide, Math.min(t, tide.length - 1e-6)) * share).toFixed(1)}`;
  }).join(' ');
}

/** A round step for the ruler, about 70 px apart. */
const rulerStep = () => [1, 2, 5, 10, 20, 30, 60, 120].find((s) => (s / tide.length) * plotW() >= 45) ?? 120;

function drawTimeline() {
  const { w, h } = size();
  const bottom = h - PAD.bottom;
  const right = w - PAD.right;
  const all = path(0, tide.length);
  const out = [];
  out.push(`<rect class="water" x="${PAD.left}" y="${PAD.top}" width="${plotW()}" height="${plotH()}"/>`);
  out.push(`<polygon class="sand" points="${PAD.left},${bottom} ${all} ${right},${bottom}"/>`);
  for (let v = 0; v <= 100; v += 20) out.push(`<line class="grid" x1="${PAD.left}" x2="${right}" y1="${yOf(v / 100)}" y2="${yOf(v / 100)}"/><text x="${PAD.left - 6}" y="${yOf(v / 100) + 4}" text-anchor="end">${v}%</text>`);
  // Where the rounds of a match with the default combat time end.
  for (let r = 1; r * ROUNDS.combatTime < tide.length; r++) {
    const x = xOf(r * ROUNDS.combatTime);
    out.push(`<line class="round" x1="${x}" x2="${x}" y1="${PAD.top}" y2="${bottom}"/><text class="on-plot" x="${x + 4}" y="${PAD.top + 13}">trial ${r}</text>`);
  }
  // Items drop below this line: it follows the shore.
  out.push(`<polyline class="drops" points="${path(0, tide.length, PICKUPS.dropZone)}"/><text class="on-plot" x="${PAD.left + 14}" y="${bottom - 10}">dashed line: items drop below it</text>`);
  out.push(`<polyline class="curve" points="${all}"/>`);
  out.push(`<polyline class="picked" points="${path(tide.points[selected].t, tide.points[selected].t + spanOf(selected))}"/>`);
  tide.points.forEach((p, i) => out.push(`<polyline class="hit" data-stretch="${i}" points="${path(p.t, p.t + spanOf(i))}"/>`));
  out.push(`<rect class="ruler" data-kind="time" x="${PAD.left}" y="${bottom}" width="${plotW()}" height="${PAD.bottom}"/>`);
  for (let t = 0; t <= tide.length; t += rulerStep()) out.push(`<text x="${xOf(t)}" y="${bottom + 24}" text-anchor="middle" pointer-events="none">${t}s</text>`);
  out.push(`<line class="playhead" x1="${xOf(time)}" x2="${xOf(time)}" y1="${PAD.top}" y2="${bottom}" pointer-events="none"/><circle class="playknob" cx="${xOf(time)}" cy="${bottom + 6}" r="6" pointer-events="none"/>`);
  // Handles of the selected stretch and of the selected point.
  const n = tide.points.length;
  const next = (selected + 1) % n;
  const handles = [];
  if (tide.points[selected].ease === 'bezier') handles.push(['out', selected, false], ['in', next, next === 0]);
  if (tide.points[before(selected)].ease === 'bezier' && !handles.some(([side, i]) => side === 'in' && i === selected)) handles.push(['in', selected, selected === 0]);
  for (const [side, i, ghost] of handles) {
    const p = tide.points[i];
    const x = xOf(ghost ? tide.length : p.t);
    const hx = x + (p[side].t / tide.length) * plotW();
    const hy = yOf(p.value + p[side].value);
    out.push(`<line class="arm" x1="${x}" y1="${yOf(p.value)}" x2="${hx}" y2="${hy}"/><circle class="handle" data-kind="${side}" data-i="${i}" ${ghost ? 'data-ghost="1"' : ''} cx="${hx}" cy="${hy}" r="6"/>`);
  }
  tide.points.forEach((p, i) => out.push(`<circle class="point ${i === selected ? 'selected' : ''}" data-kind="point" data-i="${i}" cx="${xOf(p.t)}" cy="${yOf(p.value)}" r="8"/>`));
  // The loop ends where it starts: the first point again.
  out.push(`<circle class="point ghost ${selected === 0 ? 'selected' : ''}" data-kind="point" data-i="0" data-ghost="1" cx="${xOf(tide.length)}" cy="${yOf(tide.points[0].value)}" r="8"/>`);
  svg.innerHTML = out.join('');
}

const pointerAt = (e) => {
  const box = svg.getBoundingClientRect();
  return { x: e.clientX - box.left, y: e.clientY - box.top };
};

/** The last click off any point. The page redraws at every click, so the browser never sees a double click. */
let lastClick = { at: -Infinity, x: 0, y: 0 };
function isSecondClick(e) {
  const second = e.timeStamp - lastClick.at < DOUBLE_CLICK_MS && Math.hypot(e.clientX - lastClick.x, e.clientY - lastClick.y) < SNAP_PX;
  lastClick = { at: second ? -Infinity : e.timeStamp, x: e.clientX, y: e.clientY };
  return second;
}

svg.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const { kind, i, ghost, stretch } = e.target.dataset;
  if (!kind && isSecondClick(e)) {
    const { x, y } = pointerAt(e);
    addPoint(Math.round(tOf(x) / SNAP_TIME) * SNAP_TIME, snapValue(vOf(y), -1));
    return;
  }
  if (kind) {
    drag = { kind, i: Number(i), ghost: Boolean(ghost), before: clone(tide) };
    if (kind === 'point') selected = drag.i;
    svg.setPointerCapture(e.pointerId);
    if (kind === 'time') scrub(e);
    e.preventDefault();
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
  } else if (stretch !== undefined) selected = Number(stretch);
  render();
});

function scrub(e) {
  time = clamp(tOf(pointerAt(e).x), 0, tide.length - 1e-3);
}

/** The value, or another point's when it is close. */
function snapValue(value, except) {
  const near = tide.points.filter((_, i) => i !== except).map((p) => p.value).find((v) => Math.abs(yOf(v) - yOf(value)) < SNAP_PX);
  return near ?? Math.round(value * 200) / 200; // else, half a percent
}

svg.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const { x, y } = pointerAt(e);
  const { kind, i, ghost } = drag;
  if (kind === 'time') scrub(e);
  else if (kind === 'point') {
    const t = tOf(x);
    movePoint(i, e.altKey ? t : Math.round(t / SNAP_TIME) * SNAP_TIME, e.altKey ? vOf(y) : snapValue(vOf(y), i));
    time = ghost ? tide.length - 1e-3 : tide.points[i].t; // see the arena at this point while it moves
  } else moveHandle(i, kind, tOf(x) - (ghost ? tide.length : tide.points[i].t), vOf(y), e.altKey);
  render();
});

/** Move a bezier handle; its pair turns with it, so the curve has no corner there (unless alone). */
function moveHandle(i, side, dt, value, alone) {
  const p = tide.points[i];
  const span = side === 'out' ? spanOf(i) : spanOf(before(i));
  const flat = !alone && Math.abs(yOf(value) - yOf(p.value)) < SNAP_PX;
  p[side] = { t: round(side === 'out' ? clamp(dt, 0, span) : clamp(dt, -span, 0)), value: flat ? 0 : round(clamp(value, 0, 1) - p.value) };
  if (alone) return;
  const other = side === 'out' ? 'in' : 'out';
  const slope = p[side].t ? p[side].value / p[side].t : 0;
  p[other].value = round(slope * p[other].t);
}

function endDrag() {
  if (!drag) return;
  if (JSON.stringify(drag.before) !== JSON.stringify(tide)) remember(drag.before);
  drag = null;
  render();
}
svg.addEventListener('pointerup', endDrag);
svg.addEventListener('pointercancel', endDrag);

// ---- Arena ---------------------------------------------------------------------------------

const canvas = $('arena');
const SCALE = 2;
const SIDE = ARENA.radius * 2 + 12;
canvas.width = VIEW.width * SCALE;
canvas.height = SIDE * SCALE;
const ctx = canvas.getContext('2d');
// Four crabs where a match starts them, to see sizes and who gets wet.
const world = createWorld(Array.from({ length: 4 }, (_, i) => ({ id: String(i), name: '', color: CRAB.botColor, bot: true })));
const effects = createEffects();

function drawArena() {
  world.tide = tide;
  world.time = time;
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, (SIDE / 2 - ARENA.y) * SCALE);
  ctx.fillStyle = VIEW.background;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawWorld(ctx, world, effects, -1);
}

// ---- Page ----------------------------------------------------------------------------------

function say(text, className = '') {
  $('status').textContent = text;
  $('status').className = `status ${className}`;
}

/** Set an input, unless the user is typing in it. */
const fill = (id, value) => {
  if (document.activeElement !== $(id)) $(id).value = value;
};

const isDirty = () => JSON.stringify(tide) !== saved;

function render() {
  time = Math.min(time, tide.length - 1e-3);
  const p = tide.points[selected];
  drawTimeline();
  drawArena();
  $('selected-title').textContent = `Point ${selected + 1} of ${tide.points.length}`;
  fill('point-time', p.t);
  $('point-time').disabled = selected === 0;
  fill('point-value', round(p.value * 100));
  fill('length', tide.length);
  $('delete').disabled = selected === 0;
  for (const b of document.querySelectorAll('[data-ease]')) b.setAttribute('aria-pressed', String(b.dataset.ease === p.ease));
  $('undo').disabled = !undo.length;
  $('redo').disabled = !redo.length;
  $('revert').disabled = $('save').disabled = !isDirty();
  $('clock').textContent = `${time.toFixed(1)} s · island ${(shoreShare(tide, time) * 100).toFixed(1)}%`;
  $('play').textContent = playing ? 'Pause' : 'Play';
  if (isDirty()) say('Not saved yet');
  else if ($('status').textContent === 'Not saved yet') say('');
}

async function save() {
  if (!isDirty()) return;
  const sent = JSON.stringify(tide);
  try {
    const res = await fetch('/api/tide', { method: 'POST', body: sent });
    const answer = await res.json();
    if (!res.ok) throw new Error(answer.error);
    saved = sent;
    render();
    say('Saved: open game tabs reload with it', 'ok');
  } catch (err) {
    say(`Not saved: ${err.message}`, 'error');
  }
}

const typed = (id, fn) =>
  $(id).addEventListener('change', () => {
    const n = $(id).valueAsNumber;
    $(id).blur();
    if (Number.isFinite(n)) fn(n);
    else render();
  });
typed('point-time', (n) => change(() => movePoint(selected, n, tide.points[selected].value)));
typed('point-value', (n) => change(() => movePoint(selected, tide.points[selected].t, n / 100)));
typed('length', setLength);
$('delete').addEventListener('click', removePoint);
for (const b of document.querySelectorAll('[data-ease]')) b.addEventListener('click', () => change(() => setEase(selected, b.dataset.ease)));
$('ease-all').addEventListener('click', () => change(() => tide.points.forEach((_, i) => setEase(i, tide.points[selected].ease))));
$('undo').addEventListener('click', () => step(undo, redo));
$('redo').addEventListener('click', () => step(redo, undo));
$('revert').addEventListener('click', () => {
  change(() => (tide = JSON.parse(saved)));
  selected = Math.min(selected, tide.points.length - 1);
  render();
});
$('save').addEventListener('click', save);

function togglePlay() {
  playing = !playing;
  render();
}
$('play').addEventListener('click', togglePlay);

window.addEventListener('keydown', (e) => {
  const ctrl = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  if (ctrl && key === 's') {
    e.preventDefault();
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur(); // take what is being typed
    save();
    return;
  }
  if (e.target instanceof HTMLInputElement && e.target.type === 'number') return;
  if (e.key === 'Alt') e.preventDefault(); // it must not open the browser's menu while dragging
  if (ctrl && key === 'z') step(...(e.shiftKey ? [redo, undo] : [undo, redo]));
  else if (ctrl && key === 'y') step(redo, undo);
  else if (e.key === 'Delete' || e.key === 'Backspace') removePoint();
  else if (e.key === ' ') togglePlay();
  else return;
  e.preventDefault();
});
window.addEventListener('beforeunload', (e) => {
  if (isDirty()) e.preventDefault();
});
window.addEventListener('resize', render);

let last = performance.now();
requestAnimationFrame(function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (playing && !drag) {
    time = (time + dt * Number($('speed').value)) % tide.length;
    render();
  }
  requestAnimationFrame(frame);
});
render();
