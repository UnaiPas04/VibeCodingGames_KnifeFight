// Shape editor page (development tool): draw an object from simple shapes, give each one a fill,
// an outline width and a texture, pose it in key frames, place its anchors and save it to
// source/assets/art/<name>.json. Thin layer: the rules live in edit.js and the game modules.

import { ARENA, CARDS, CRAB, CRAB_COLORS, TRIALS, URCHINS } from '../../source/src/config.js';
import { MAX_FRAMES, POINT_TYPES, TEXTURE_KINDS, TINT, artParts, extent, isArtName, normalizeArt, phaseAt, tintShade, tintValue, toArt, topShapeAt } from '../../source/src/core/shape-art.js';
import { drawArt, enterShape, resolveColor, tracePath } from '../../source/src/core/shape-art-draw.js';
import { CRAB_ART, CRAB_SHAPES, drawCrabArt } from '../../source/src/scenes/crab-art.js';
import { PROPS, drawChainRingArt, drawIconArt, drawKnifeArt, drawKrillArt } from '../../source/src/scenes/prop-art.js';
import { drawUrchin } from '../../source/src/scenes/urchin-art.js';
import { createAttackPreview, lookOf, startMove, stepAttackPreview } from './attack-preview.js';
import {
  MIXED,
  commonValue,
  copyFrame,
  dragHandle,
  duplicateShape,
  geometryAt,
  groupBox,
  groupHandle,
  groupTurn,
  handlesOf,
  insertPoint,
  BOX_TYPES,
  convertShape,
  isAnimated,
  mirrorCopy,
  moveShape,
  removeFrame,
  removePoint,
  reorderShapes,
  setFrameCount,
  setAnimated,
  setGeometry,
  shapeFromBox,
  shapeFromPoints,
  shapeLabel,
  snapTo,
  toggleIndex,
  turnAround,
  turnPoint
} from './edit.js';

// ---- Settings ----

const HANDLE_PX = 7; // handle size on screen, and how close a click must be to grab one
const HIT_PX = 4; // extra reach when clicking thin shapes, in screen pixels
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 60;
const HISTORY_MAX = 200;
const DUPLICATE_OFFSET = 6; // art units a duplicate is moved, so it does not hide the original
const MIXED_TEXT = '_'; // shown in the shape form when the selected shapes have different values
const ACCENT = '#f4d35e';
const ANCHOR_COLOR = '#5ad1ff';
const STAGE_BG = ARENA.floor; // the sand, so the design shows as in the game
/** Preview crabs: how much bigger than in the world each one is drawn. */
const PREVIEW_SCALES = [1, 2, 3];
const GUIDE_ALPHA = 0.35; // the crab shown under the chain ring while editing it
const PREVIEW_LEFT = 0.2; // where the crabs stand, as a share of the preview width (unless turning around)
// Player colors, the bot grey, then the krill gold and the card colors (for props).
const TINTS = [...new Set([...CRAB_COLORS, CRAB.botColor, TRIALS.gold, ...Object.values(CARDS.kinds).map((k) => k.color)])];
/** Knife lengths shown in the knife preview: a trial knife and a card knife. */
const PROP_KNIFE = { card: 20, trial: 30 };

/** The prop this design is (knife, krill, a card icon), or null: the crab or anything else. */
const propOf = () => (Object.hasOwn(PROPS, art.name) ? /** @type {keyof typeof PROPS} */ (art.name) : null);
/** The color of tint shapes: the one the game always gives this prop, or the one picked for the preview. */
const artTint = () => PROPS[/** @type {keyof typeof PROPS} */ (propOf())]?.tint ?? tint;
const BOX_TOOLS = ['circle', 'ellipse', 'rect'];
const HINTS = {
  select: 'Click a shape to select it (Ctrl+click: select several, Ctrl+A: all), drag to move it in this frame (Alt+drag: in every frame). Drag the square to resize, the round handle to rotate (Shift: 15°). Points: drag them, double click a side to add one, Alt+click to delete one. Drag the empty canvas to pan, wheel to zoom.',
  group: 'Several shapes: drag any of them to move them all, the round handle to rotate them together (Shift: 15°). Ctrl+D duplicates them, M mirrors them, Del deletes them. Ctrl+click adds or removes one, Esc clears. The panel on the right changes them all (_ = different values).',
  box: 'Drag a box to draw the shape (Shift for a square), or click to drop one of the default size.',
  points: 'Click to place points. Double click or Enter to finish, Backspace removes the last point, Esc cancels.'
};

// ---- State ----

/** @type {import('../../source/src/core/shape-art.js').Art} */
let art = normalizeArt({ name: 'new-prop' });
/** Selected shapes (their indexes, ascending) or one anchor. */
/** @type {{kind: 'shape', indexes: number[]} | {kind: 'anchor', name: string} | null} */
let selection = null;
let tool = 'select';
let frame = 0;
let tint = TINTS[0];
let savedJson = '';
let loadedName = '';
/** @type {string[]} */
let savedNames = [];
/** @type {string[]} */
let history = [];
let historyAt = -1;
const view = { zoom: 4, panX: 0, panY: 0 };
/** @type {any} */
let drag = null;
/** @type {{type: string, pts: {x: number, y: number}[]} | null} */
let draft = null;
/** @type {{x: number, y: number} | null} */
let cursor = null;
let previewTime = 0;
let previewLast = performance.now();
const attacks = createAttackPreview();

// ---- Elements ----

/** @param {string} id */
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
const stage = /** @type {HTMLCanvasElement} */ ($('stage'));
const sctx = /** @type {CanvasRenderingContext2D} */ (stage.getContext('2d'));
const preview = /** @type {HTMLCanvasElement} */ ($('preview'));
const pctx = /** @type {CanvasRenderingContext2D} */ (preview.getContext('2d'));
const ui = {
  design: /** @type {HTMLSelectElement} */ ($('design')),
  name: /** @type {HTMLInputElement} */ ($('name')),
  status: $('status'),
  hint: $('hint'),
  snap: /** @type {HTMLSelectElement} */ ($('snap')),
  frames: $('frames'),
  onion: /** @type {HTMLInputElement} */ ($('onion')),
  frameTime: /** @type {HTMLInputElement} */ ($('frame-time')),
  easing: /** @type {HTMLSelectElement} */ ($('easing')),
  radius: /** @type {HTMLInputElement} */ ($('radius')),
  props: $('props'),
  propsFrame: $('props-frame'),
  layers: $('layers'),
  anchors: $('anchors'),
  anchorName: /** @type {HTMLInputElement} */ ($('anchor-name')),
  anchorNote: $('anchor-note'),
  swatches: $('swatches'),
  play: /** @type {HTMLInputElement} */ ($('play')),
  speed: /** @type {HTMLInputElement} */ ($('speed')),
  speedOut: $('speed-out'),
  spin: /** @type {HTMLInputElement} */ ($('spin')),
  armed: /** @type {HTMLInputElement} */ ($('armed')),
  stretch: /** @type {HTMLInputElement} */ ($('stretch')),
  repeat: /** @type {HTMLInputElement} */ ($('repeat')),
  previewNote: $('preview-note')
};

// ---- Helpers ----

const snapStep = () => Number(ui.snap.value);
const selectedIndexes = () => (selection?.kind === 'shape' ? selection.indexes : []);
const selectedShapes = () => selectedIndexes().map((i) => art.shapes[i]);
/** The selected shape when it is the only one (its own handles and points can be edited). */
const selectedShape = () => (selectedIndexes().length === 1 ? selectedShapes()[0] : null);
/** @param {number[]} indexes Ascending. */
function selectShapes(indexes) {
  selection = indexes.length ? { kind: 'shape', indexes } : null;
}
/** The box around the selected shapes when there are several, or null. */
const selectedBox = () => (selectedIndexes().length > 1 ? groupBox(selectedShapes().map((s) => geometryAt(s, frame))) : null);
const isTyping = (/** @type {EventTarget | null} */ t) => t instanceof HTMLInputElement || t instanceof HTMLSelectElement || t instanceof HTMLTextAreaElement;

/** @param {string} text @param {'ok' | 'error' | ''} [kind] */
function setStatus(text, kind = '') {
  ui.status.textContent = text;
  ui.status.className = `status ${kind}`;
}

/** Canvas center on screen (CSS pixels), where art (0, 0) is drawn. */
const origin = () => ({ x: stage.clientWidth / 2 + view.panX, y: stage.clientHeight / 2 + view.panY });

/** @param {PointerEvent | MouseEvent | WheelEvent} e */
function screenPoint(e) {
  const r = stage.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

/** @param {{x: number, y: number}} s */
function toArtPoint(s) {
  const o = origin();
  return { x: (s.x - o.x) / view.zoom, y: (s.y - o.y) / view.zoom };
}

/** @param {{x: number, y: number}} p */
function toScreen(p) {
  const o = origin();
  return { x: o.x + p.x * view.zoom, y: o.y + p.y * view.zoom };
}

/** @param {{x: number, y: number}} p */
const snapPoint = (p) => ({ x: snapTo(p.x, snapStep()), y: snapTo(p.y, snapStep()) });

// ---- History ----

const snapshot = () => JSON.stringify(art);

/** Record the current design as one undo step (only if it changed). */
function commit() {
  const json = snapshot();
  if (json === history[historyAt]) return refresh();
  history = history.slice(0, historyAt + 1);
  history.push(json);
  if (history.length > HISTORY_MAX) history.shift();
  historyAt = history.length - 1;
  refresh();
}

/** @param {number} step -1 undo, 1 redo */
function travel(step) {
  const at = historyAt + step;
  if (at < 0 || at >= history.length) return;
  historyAt = at;
  art = normalizeArt(JSON.parse(history[at]));
  if (selection?.kind === 'shape') selectShapes(selection.indexes.filter((i) => i < art.shapes.length));
  if (selection?.kind === 'anchor' && !art.anchors[selection.name]) selection = null;
  frame = Math.min(frame, art.frames - 1);
  refresh();
}

/** Start over with a design: clear the history and mark it saved. @param {typeof art} next */
function setArt(next) {
  art = next;
  selection = null;
  frame = 0;
  draft = null;
  history = [snapshot()];
  historyAt = 0;
  savedJson = history[0];
  loadedName = art.name;
  ui.name.value = art.name;
  fitView();
  refresh();
}

// ---- Shape actions ----

/** Add shapes on top and select them. @param {import('../../source/src/core/shape-art.js').Shape[]} shapes */
function addShapes(...shapes) {
  if (!shapes.length) return;
  const first = art.shapes.length;
  art.shapes.push(...shapes);
  selectShapes(shapes.map((_, i) => first + i));
  commit();
}

/** @type {Record<string, () => void>} */
const ACTIONS = {
  duplicate: () => addShapes(...selectedShapes().map((s) => duplicateShape(s, DUPLICATE_OFFSET))),
  mirror: () => addShapes(...selectedShapes().map((s) => mirrorCopy(s, art.frames))),
  up: () => reorder(1),
  down: () => reorder(-1),
  delete() {
    const gone = selectedShapes();
    if (gone.length) art.shapes = art.shapes.filter((s) => !gone.includes(s));
    else if (selection?.kind === 'anchor') delete art.anchors[selection.name];
    else return;
    selection = null;
    commit();
  },
  undo: () => travel(-1),
  redo: () => travel(1),
  fit: () => fitView(),
  'frame-add'() {
    if (art.frames >= MAX_FRAMES) return setStatus(`At most ${MAX_FRAMES} frames.`, 'error');
    setFrameCount(art, art.frames + 1);
    frame = art.frames - 1;
    commit();
  },
  'frame-remove'() {
    if (art.frames < 2) return;
    removeFrame(art, frame);
    frame = Math.min(frame, art.frames - 1);
    commit();
  },
  'frame-copy-prev'() {
    if (art.frames < 2) return;
    copyFrame(art, (frame - 1 + art.frames) % art.frames, frame);
    commit();
  },
  'anchor-add'() {
    const name = ui.anchorName.value.trim();
    if (!isArtName(name)) return setStatus('Anchor names: lowercase letters, digits and dashes.', 'error');
    art.anchors[name] ??= { x: 0, y: 0 };
    selection = { kind: 'anchor', name };
    ui.anchorName.value = '';
    commit();
  },
  'anchor-remove'() {
    const name = ui.anchorName.value.trim() || (selection?.kind === 'anchor' ? selection.name : '');
    if (!art.anchors[name]) return;
    delete art.anchors[name];
    if (selection?.kind === 'anchor') selection = null;
    ui.anchorName.value = '';
    commit();
  },
  'reset-pose'() {
    if (frame === 0) return;
    for (const s of selectedShapes()) s.poses[frame - 1] = null;
    commit();
  }
};

/** Move the selected shapes one step up (towards the top) or down the drawing order. @param {number} step */
function reorder(step) {
  if (selection?.kind !== 'shape') return;
  selectShapes(reorderShapes(art.shapes, selection.indexes, step));
  commit();
}

/** @param {string} name */
function setTool(name) {
  tool = name;
  draft = null;
  refresh();
}

function fitView() {
  const reach = Math.max(art.radius * 1.3, ...art.shapes.map((s) => Math.hypot(s.x, s.y) + Math.hypot(s.offsetX, s.offsetY) + extent(s) + s.lineWidth / 2));
  view.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, (Math.min(stage.clientWidth, stage.clientHeight) * 0.45) / reach));
  view.panX = 0;
  view.panY = 0;
}

// ---- Drafts (shapes being drawn) ----

function finishDraft() {
  if (!draft) return;
  // A double click also placed two points on the same spot: drop the repeats.
  const pts = draft.pts.filter((p, i, all) => i === 0 || Math.hypot(p.x - all[i - 1].x, p.y - all[i - 1].y) > 0.25);
  const need = draft.type === 'polygon' ? 3 : 2;
  const type = draft.type;
  draft = null;
  if (pts.length < need) {
    setStatus(`A ${type} needs at least ${need} points.`, 'error');
    return refresh();
  }
  tool = 'select';
  addShapes(shapeFromPoints(type, pts, snapStep(), art.frames));
}

// ---- Pointer input ----

/** The handle (of the selected shape or group) or anchor under a screen point. @param {{x: number, y: number}} sp */
function grabAt(sp) {
  for (const [name, a] of Object.entries(art.anchors)) {
    const s = toScreen(a);
    if (Math.hypot(s.x - sp.x, s.y - sp.y) <= HANDLE_PX + 2) return { kind: 'anchor', name };
  }
  const box = selectedBox();
  if (box) {
    const s = toScreen(groupHandle(box, view.zoom));
    return Math.hypot(s.x - sp.x, s.y - sp.y) <= HANDLE_PX + 2 ? { kind: 'turn', box } : null;
  }
  const shape = selectedShape();
  if (!shape) return null;
  for (const h of handlesOf(geometryAt(shape, frame), view.zoom)) {
    const s = toScreen(h);
    if (Math.hypot(s.x - sp.x, s.y - sp.y) <= HANDLE_PX + 2) return { kind: 'handle', handle: h };
  }
  return null;
}

stage.addEventListener('pointerdown', (e) => {
  stage.setPointerCapture(e.pointerId);
  stage.focus();
  const sp = screenPoint(e);
  const p = toArtPoint(sp);
  if (e.button === 1 || e.button === 2) {
    drag = { mode: 'pan', start: sp, pan: { x: view.panX, y: view.panY } };
    return;
  }
  if (BOX_TOOLS.includes(tool)) {
    drag = { mode: 'box', type: tool, a: snapPoint(p), b: snapPoint(p) };
    return;
  }
  if (POINT_TYPES.includes(tool)) {
    draft ??= { type: tool, pts: [] };
    draft.pts.push(snapPoint(p));
    return refresh();
  }
  const adding = e.ctrlKey || e.metaKey; // Ctrl picks shapes, never handles
  const grab = adding ? null : grabAt(sp);
  if (grab?.kind === 'turn') {
    drag = { mode: 'turn', box: grab.box, deg: 0, from: selectedShapes().map((s) => ({ shape: s, geometry: geometryAt(s, frame) })) };
    return;
  }
  if (grab?.kind === 'anchor') {
    selection = { kind: 'anchor', name: grab.name };
    drag = { mode: 'anchor', name: grab.name };
    return refresh();
  }
  const shape = selectedShape();
  if (grab?.kind === 'handle' && shape) {
    if (e.altKey && grab.handle.kind === 'point') {
      const g = geometryAt(shape, frame);
      if (removePoint(g, /** @type {number} */ (grab.handle.index))) {
        setGeometry(shape, frame, g);
        commit();
      } else setStatus('That shape needs its points.', 'error');
      return;
    }
    drag = { mode: 'handle', handle: grab.handle };
    return;
  }
  const index = topShapeAt(art, p.x, p.y, HIT_PX / view.zoom, frame);
  if (index >= 0) {
    const inGroup = selectedIndexes().length > 1 && selectedIndexes().includes(index);
    if (adding) selectShapes(toggleIndex(selectedIndexes(), index));
    else if (!inGroup) selectShapes([index]);
    // A click (no drag) on a shape of the group selects it alone.
    if (selectedIndexes().includes(index)) drag = { mode: 'move', start: p, applied: { x: 0, y: 0 }, alone: inGroup && !adding ? index : null };
  } else {
    if (!adding) selection = null;
    drag = { mode: 'pan', start: sp, pan: { x: view.panX, y: view.panY } };
  }
  refresh();
});

stage.addEventListener('pointermove', (e) => {
  const sp = screenPoint(e);
  const p = toArtPoint(sp);
  cursor = p;
  if (!drag) {
    updateCursor(sp, p, e.ctrlKey || e.metaKey);
    if (draft) draw();
    return;
  }
  const shape = selectedShape();
  if (drag.mode === 'pan') {
    view.panX = drag.pan.x + sp.x - drag.start.x;
    view.panY = drag.pan.y + sp.y - drag.start.y;
  } else if (drag.mode === 'box') {
    let b = snapPoint(p);
    if (e.shiftKey) {
      const side = Math.max(Math.abs(b.x - drag.a.x), Math.abs(b.y - drag.a.y));
      b = { x: drag.a.x + Math.sign(b.x - drag.a.x || 1) * side, y: drag.a.y + Math.sign(b.y - drag.a.y || 1) * side };
    }
    drag.b = b;
  } else if (drag.mode === 'anchor') {
    art.anchors[drag.name] = snapPoint(p);
    syncAnchorForm();
  } else if (drag.mode === 'turn') {
    // Always from where the drag started, so small steps never add up rounding errors.
    drag.deg = groupTurn(drag.box, p.x, p.y, e.shiftKey);
    for (const { shape: s, geometry } of drag.from) setGeometry(s, frame, turnAround(geometry, drag.box, drag.deg));
    syncForm();
  } else if (drag.mode === 'move') {
    const want = { x: snapTo(p.x - drag.start.x, snapStep()), y: snapTo(p.y - drag.start.y, snapStep()) };
    const [dx, dy] = [want.x - drag.applied.x, want.y - drag.applied.y];
    if (!dx && !dy) return;
    for (const s of selectedShapes()) moveShape(s, frame, dx, dy, e.altKey);
    drag.applied = want;
    drag.alone = null;
    syncForm();
  } else if (drag.mode === 'handle' && shape) {
    const g = geometryAt(shape, frame);
    dragHandle(g, drag.handle, p.x, p.y, { snap: snapStep(), even: e.shiftKey });
    setGeometry(shape, frame, g);
    syncForm();
  }
  draw();
});

stage.addEventListener('pointerup', () => {
  if (!drag) return;
  const done = drag;
  drag = null;
  if (done.mode === 'box') {
    tool = 'select';
    return addShapes(shapeFromBox(done.type, done.a, done.b, snapStep(), art.frames));
  }
  if (done.mode === 'move' && done.alone !== null) selectShapes([done.alone]);
  if (done.mode !== 'pan') commit();
  else draw();
});

stage.addEventListener('dblclick', (e) => {
  if (draft) return finishDraft();
  const shape = selectedShape();
  if (tool !== 'select' || !shape || !POINT_TYPES.includes(shape.type)) return;
  const p = toArtPoint(screenPoint(e));
  const g = geometryAt(shape, frame);
  insertPoint(g, p.x, p.y, snapStep());
  setGeometry(shape, frame, g);
  commit();
});

stage.addEventListener('contextmenu', (e) => e.preventDefault());

stage.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const sp = screenPoint(e);
    const before = toArtPoint(sp);
    view.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, view.zoom * Math.exp(-e.deltaY * 0.0015)));
    // Keep the point under the mouse in place.
    const after = toScreen(before);
    view.panX += sp.x - after.x;
    view.panY += sp.y - after.y;
    draw();
  },
  { passive: false }
);

/** @param {{x: number, y: number}} sp @param {{x: number, y: number}} p @param {boolean} adding Ctrl held: picks shapes, not handles. */
function updateCursor(sp, p, adding) {
  if (tool !== 'select') stage.style.cursor = 'crosshair';
  else if (!adding && grabAt(sp)) stage.style.cursor = 'pointer';
  else stage.style.cursor = topShapeAt(art, p.x, p.y, HIT_PX / view.zoom, frame) >= 0 ? 'move' : 'grab';
}

// ---- Keyboard ----

/** @type {Record<string, string>} */
const TOOL_KEYS = { v: 'select', c: 'circle', e: 'ellipse', r: 'rect', p: 'polygon', l: 'line' };

window.addEventListener('keydown', (e) => {
  const ctrl = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  if (ctrl && key === 's') {
    e.preventDefault();
    return void save();
  }
  if (isTyping(e.target)) return;
  if (ctrl && key === 'z') {
    e.preventDefault();
    return travel(e.shiftKey ? 1 : -1);
  }
  if (ctrl && key === 'y') {
    e.preventDefault();
    return travel(1);
  }
  if (ctrl && key === 'd') {
    e.preventDefault();
    return ACTIONS.duplicate();
  }
  if (ctrl && key === 'a') {
    e.preventDefault();
    selectShapes(art.shapes.map((_, i) => i));
    return refresh();
  }
  if (ctrl) return;
  if (draft) {
    if (key === 'enter') return finishDraft();
    if (key === 'escape') {
      draft = null;
      return refresh();
    }
    if (key === 'backspace') {
      draft.pts.pop();
      if (!draft.pts.length) draft = null;
      return refresh();
    }
  }
  if (TOOL_KEYS[key]) return setTool(TOOL_KEYS[key]);
  if (key === 'delete' || key === 'backspace') return ACTIONS.delete();
  if (key === 'm') return ACTIONS.mirror();
  if (key === ']') return ACTIONS.up();
  if (key === '[') return ACTIONS.down();
  if (key === 'f') return ACTIONS.fit();
  if (key === 'escape') {
    selection = null;
    return refresh();
  }
  if (key === ',' || key === '.') {
    frame = (frame + (key === '.' ? 1 : -1) + art.frames) % art.frames;
    return refresh();
  }
  const nudge = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
  if (nudge) {
    e.preventDefault();
    const step = (snapStep() || 1) * (e.shiftKey ? 10 : 1);
    const shapes = selectedShapes();
    if (shapes.length) for (const s of shapes) moveShape(s, frame, nudge[0] * step, nudge[1] * step, e.altKey);
    else if (selection?.kind === 'anchor') {
      const a = art.anchors[selection.name];
      art.anchors[selection.name] = { x: a.x + nudge[0] * step, y: a.y + nudge[1] * step };
    } else return;
    commit();
  }
});

// ---- Shape properties form ----

const isBox = (/** @type {any} */ s) => !POINT_TYPES.includes(s.type);
const hasTexture = (/** @type {any} */ s) => s.type !== 'line' && s.texture.kind !== 'none';

const OFFSET_HELP = 'Moves the shape along its own axes, which turn with its rotation. It rotates around X, Y.';

/**
 * Every field of the shape form. geo: geometry that each frame can pose (edited in the current
 * frame); the rest is shared by all frames.
 * @type {{key: string, label: string, kind: string, geo?: boolean, min?: number, max?: number, step?: number, options?: string[], title?: string, noNone?: boolean, show?: (s: any) => boolean}[]}
 */
const FIELDS = [
  { key: 'type', label: 'Type', kind: 'select', options: BOX_TYPES, show: isBox },
  { key: 'animated', label: 'Animated (own pose in each frame)', kind: 'check', show: () => art.frames > 1 },
  { key: 'name', label: 'Name', kind: 'text' },
  { key: 'part', label: 'Part', kind: 'text' },
  { key: 'x', label: 'X', kind: 'number', geo: true, step: 0.5 },
  { key: 'y', label: 'Y', kind: 'number', geo: true, step: 0.5 },
  { key: 'offsetX', label: 'Offset X', kind: 'number', geo: true, step: 0.5, title: OFFSET_HELP },
  { key: 'offsetY', label: 'Offset Y', kind: 'number', geo: true, step: 0.5, title: OFFSET_HELP },
  { key: 'w', label: 'Width', kind: 'number', geo: true, min: 1, step: 0.5, show: isBox },
  { key: 'h', label: 'Height', kind: 'number', geo: true, min: 1, step: 0.5, show: (s) => s.type === 'ellipse' || s.type === 'rect' },
  { key: 'rotation', label: 'Rotation', kind: 'range', geo: true, min: -180, max: 180, step: 1 },
  { key: 'corner', label: 'Round corners', kind: 'range', min: 0, max: 50, step: 0.5, show: (s) => s.type === 'rect' },
  { key: 'smooth', label: 'Smooth curve', kind: 'check', show: (s) => POINT_TYPES.includes(s.type) },
  { key: 'fill', label: 'Fill', kind: 'paint', show: (s) => s.type !== 'line' },
  { key: 'fillOpacity', label: 'Fill opacity', kind: 'range', min: 0, max: 1, step: 0.05, title: 'Of the fill and the texture on it', show: (s) => s.type !== 'line' },
  { key: 'stroke', label: 'Outline', kind: 'paint' },
  { key: 'strokeOpacity', label: 'Outline opacity', kind: 'range', min: 0, max: 1, step: 0.05 },
  { key: 'lineWidth', label: 'Line width', kind: 'range', min: 0, max: 20, step: 0.25 },
  { key: 'texture.kind', label: 'Texture', kind: 'select', options: TEXTURE_KINDS, show: (s) => s.type !== 'line' },
  { key: 'texture.color', label: 'Texture color', kind: 'paint', noNone: true, show: hasTexture },
  { key: 'texture.scale', label: 'Texture size', kind: 'range', min: 2, max: 40, step: 0.5, show: hasTexture },
  { key: 'texture.width', label: 'Texture line', kind: 'range', min: 0.25, max: 10, step: 0.25, show: hasTexture },
  { key: 'texture.angle', label: 'Texture angle', kind: 'range', min: -90, max: 90, step: 1, show: hasTexture },
  { key: 'texture.opacity', label: 'Texture opacity', kind: 'range', min: 0, max: 1, step: 0.05, show: hasTexture }
];

/** @param {any} obj @param {string} path */
const getPath = (obj, path) => path.split('.').reduce((o, k) => o[k], obj);
/** @param {any} obj @param {string} path @param {unknown} value */
function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = /** @type {string} */ (keys.pop());
  keys.reduce((o, k) => o[k], obj)[last] = value;
}

/** write shows a value; mixed shows MIXED_TEXT (the selected shapes differ), starting from the first one's value. */
/** @type {{field: typeof FIELDS[number], row: HTMLElement, read: () => unknown, write: (v: any) => void, mixed: (first: any) => void}[]} */
const formRows = [];

/** The entry a list shows while the selected shapes differ: it cannot be picked. */
const mixedOption = () => Object.assign(new Option(MIXED_TEXT, MIXED_TEXT), { hidden: true, disabled: true });

/** Build the shape form once; syncForm fills it in for the selected shapes. */
function buildForm() {
  for (const field of FIELDS) {
    const row = document.createElement('div');
    row.className = field.kind === 'check' ? 'row check' : 'row';
    const label = document.createElement('span');
    label.textContent = field.label;
    if (field.title) row.title = field.title;
    row.append(label);
    /** @type {() => unknown} */ let read;
    /** @type {(v: any) => void} */ let write;
    /** @type {(first: any) => void} */ let mixed;
    if (field.kind === 'text') {
      const input = Object.assign(document.createElement('input'), { type: 'text', spellcheck: false, maxLength: 40 });
      if (field.key === 'part') input.setAttribute('list', 'part-names');
      row.append(input);
      read = () => input.value;
      write = (v) => {
        input.value = v;
        input.placeholder = '';
      };
      mixed = () => {
        input.value = '';
        input.placeholder = MIXED_TEXT;
      };
    } else if (field.kind === 'number') {
      const input = Object.assign(document.createElement('input'), { type: 'number', step: String(field.step ?? 1) });
      if (field.min !== undefined) input.min = String(field.min);
      row.append(input);
      read = () => input.valueAsNumber;
      write = (v) => (input.value = String(Math.round(v * 100) / 100));
      mixed = () => (input.value = '');
      input.placeholder = MIXED_TEXT; // only shows while empty
    } else if (field.kind === 'range') {
      const range = Object.assign(document.createElement('input'), { type: 'range', min: String(field.min), max: String(field.max), step: String(field.step) });
      const num = Object.assign(document.createElement('input'), { type: 'number', step: String(field.step) });
      range.addEventListener('input', () => (num.value = range.value));
      num.addEventListener('input', () => (range.value = num.value));
      row.append(range, num);
      read = () => num.valueAsNumber;
      write = (v) => (range.value = num.value = String(Math.round(v * 100) / 100));
      mixed = (first) => {
        range.value = String(first);
        num.value = '';
      };
      num.placeholder = MIXED_TEXT; // only shows while empty
    } else if (field.kind === 'check') {
      const input = Object.assign(document.createElement('input'), { type: 'checkbox' });
      row.append(input);
      read = () => input.checked;
      write = (v) => {
        input.checked = v;
        input.indeterminate = false;
      };
      mixed = () => {
        input.checked = false;
        input.indeterminate = true; // drawn as a dash
      };
    } else if (field.kind === 'select') {
      const select = document.createElement('select');
      select.append(mixedOption());
      for (const o of field.options ?? []) select.append(new Option(o, o));
      row.append(select);
      read = () => select.value;
      write = (v) => (select.value = v);
      mixed = () => (select.value = MIXED_TEXT);
    } else {
      // paint: none, a color, or the object's own color (tint), darker or lighter by a shade
      const mode = document.createElement('select');
      mode.append(mixedOption());
      if (!field.noNone) mode.append(new Option('None', 'none'));
      mode.append(new Option('Color', 'color'), new Option('Crab color', TINT));
      const color = Object.assign(document.createElement('input'), { type: 'color', value: '#000000' });
      const shade = Object.assign(document.createElement('input'), { type: 'range', min: '-1', max: '1', step: '0.05', value: '0', title: 'Shade: left darker, right lighter' });
      const shadeOut = Object.assign(document.createElement('output'), { className: 'note' });
      // The shade gets its own line with a fixed-width label: a label that grows while dragging
      // would shrink the slider under the mouse and make the value jump.
      const shadeLine = Object.assign(document.createElement('div'), { className: 'shade-line' });
      shadeLine.append(shade, shadeOut);
      row.classList.add('paint');
      const show = () => {
        color.hidden = mode.value !== 'color';
        shadeLine.hidden = mode.value !== TINT;
        const s = Number(shade.value);
        shadeOut.textContent = s === 0 ? 'same' : `${Math.round(Math.abs(s) * 100)}% ${s < 0 ? 'darker' : 'lighter'}`;
      };
      mode.addEventListener('input', show);
      shade.addEventListener('input', show);
      row.append(mode, color, shadeLine);
      read = () => (mode.value === 'none' ? null : mode.value === TINT ? tintValue(Number(shade.value)) : color.value);
      write = (v) => {
        const s = tintShade(v);
        mode.value = v === null ? 'none' : s !== null ? TINT : 'color';
        if (s !== null) shade.value = String(s);
        else if (v) color.value = v;
        show();
      };
      mixed = (first) => {
        write(first); // picking Color or Crab color starts from the first shape's
        mode.value = MIXED_TEXT;
        show();
      };
    }
    row.addEventListener('input', () => applyField(field, read()));
    row.addEventListener('change', () => commit());
    ui.props.append(row);
    formRows.push({ field, row, read, write, mixed });
  }
  const reset = Object.assign(document.createElement('button'), { textContent: 'Same as frame 1', title: 'Drop this frame’s pose of the shape' });
  reset.dataset.action = 'reset-pose';
  reset.id = 'reset-pose';
  ui.props.append(reset);
}

/** Give every selected shape this value. @param {typeof FIELDS[number]} field @param {unknown} value */
function applyField(field, value) {
  const shapes = selectedShapes();
  if (!shapes.length || (typeof value === 'number' && !Number.isFinite(value))) return;
  if (field.key === 'animated') {
    for (const s of shapes) setAnimated(s, /** @type {boolean} */ (value));
    syncForm();
    renderLayers();
    renderFrames();
    return draw();
  }
  if (field.key === 'type') {
    for (const s of shapes) convertShape(s, /** @type {string} */ (value));
    syncForm();
    renderLayers();
    return draw();
  }
  for (const s of shapes) {
    if (field.geo) {
      const g = geometryAt(s, frame);
      setPath(g, field.key, value);
      setGeometry(s, frame, g);
    } else setPath(s, field.key, value);
  }
  if (field.key === 'texture.kind' || field.key === 'part') syncForm();
  draw();
  if (field.key === 'name' || field.key === 'part' || field.key === 'fill') renderLayers();
}

/** Fill the form in: only the fields every selected shape has. */
function syncForm() {
  const shapes = selectedShapes();
  ui.props.querySelectorAll('.row, button').forEach((el) => ((/** @type {HTMLElement} */ (el)).hidden = !shapes.length));
  if (!shapes.length) {
    ui.propsFrame.textContent = selection?.kind === 'anchor' ? '' : 'nothing selected';
    return;
  }
  const geometries = shapes.map((s) => geometryAt(s, frame));
  const what = shapes.length > 1 ? `${shapes.length} shapes` : shapes[0].type;
  ui.propsFrame.textContent = art.frames > 1 ? `${what} · position in frame ${frame + 1}, look in all frames` : what;
  for (const { field, row, write, mixed } of formRows) {
    const visible = shapes.every((s) => !field.show || field.show(s));
    row.hidden = !visible;
    if (!visible || row.contains(document.activeElement)) continue;
    const values = shapes.map((s, i) => (field.key === 'animated' ? isAnimated(s) : getPath(field.geo ? geometries[i] : s, field.key)));
    const value = commonValue(values);
    if (value === MIXED) mixed(values[0]);
    else write(value);
  }
  const reset = /** @type {HTMLButtonElement} */ ($('reset-pose'));
  reset.hidden = frame === 0;
  reset.disabled = !shapes.some((s) => s.poses[frame - 1]);
}

// ---- Lists ----

function renderLayers() {
  ui.layers.replaceChildren();
  if (!art.shapes.length) ui.layers.append(Object.assign(document.createElement('div'), { className: 'empty', textContent: 'No shapes yet: pick a tool on the left.' }));
  for (let i = art.shapes.length - 1; i >= 0; i--) {
    const s = art.shapes[i];
    const b = document.createElement('button');
    b.className = selectedIndexes().includes(i) ? 'on' : '';
    const dot = document.createElement('span');
    dot.className = 'dot';
    const fill = s.fill ?? s.stroke;
    dot.style.background = resolveColor(fill, artTint()) ?? 'transparent';
    const label = document.createElement('span');
    label.textContent = shapeLabel(s);
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = [s.type, s.part && s.part !== label.textContent ? s.part : ''].filter(Boolean).join(' · ');
    b.append(dot, label, tag);
    if (isAnimated(s)) b.append(Object.assign(document.createElement('span'), { className: 'anim', textContent: '~', title: 'Moves in the animation' }));
    b.addEventListener('click', (e) => {
      selectShapes(e.ctrlKey || e.metaKey ? toggleIndex(selectedIndexes(), i) : [i]);
      refresh();
    });
    ui.layers.append(b);
  }
  const parts = new Set([CRAB_ART.pincer, CRAB_ART.armPart, CRAB_ART.heldClaw, 'claw-left', 'legs', 'eyes', 'body', ...artParts(art)]);
  $('part-names').replaceChildren(...[...parts].map((p) => new Option(p)));
}

function renderAnchors() {
  ui.anchors.replaceChildren();
  const names = Object.keys(art.anchors);
  if (!names.length) ui.anchors.append(Object.assign(document.createElement('div'), { className: 'empty', textContent: 'No anchors.' }));
  for (const name of names) {
    const b = document.createElement('button');
    b.className = selection?.kind === 'anchor' && selection.name === name ? 'on' : '';
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = ANCHOR_COLOR;
    const a = art.anchors[name];
    b.append(dot, Object.assign(document.createElement('span'), { textContent: name }), Object.assign(document.createElement('span'), { className: 'tag', textContent: `${a.x}, ${a.y}` }));
    b.addEventListener('click', () => {
      selection = { kind: 'anchor', name };
      ui.anchorName.value = name;
      refresh();
    });
    ui.anchors.append(b);
  }
  const prop = propOf();
  if (prop) {
    const needed = PROPS[prop].anchors;
    $('anchor-names').replaceChildren(...needed.map((n) => new Option(n)));
    const lacking = needed.filter((n) => !art.anchors[n]);
    ui.anchorNote.textContent = PROPS[prop].note + (lacking.length ? ` Missing: ${lacking.join(', ')}.` : '');
    return;
  }
  const crabAnchors = [CRAB_ART.arm, CRAB_ART.wrist, CRAB_ART.grip];
  $('anchor-names').replaceChildren(...crabAnchors.map((n) => new Option(n)));
  const missing = crabAnchors.filter((n) => !art.anchors[n]);
  ui.anchorNote.textContent =
    `Crab: "arm" is where the stretchy arm leaves the body, "wrist" where it joins the pincer, "grip" where the pincer holds the knife. ` +
    `Parts: "${CRAB_ART.pincer}" is drawn at the end of the arm, "${CRAB_ART.heldClaw}" hides while holding the knife, "${CRAB_ART.armPart}" is a box stretched from the arm anchor to the wrist (its height is the arm thickness; textures repeat along it).` +
    (missing.length ? ` Missing: ${missing.join(', ')}.` : '');
}

/** Keep the anchor list numbers current while dragging one. */
function syncAnchorForm() {
  if (selection?.kind !== 'anchor') return;
  const a = art.anchors[selection.name];
  const row = [...ui.anchors.querySelectorAll('button')].find((b) => b.classList.contains('on'));
  const tag = row?.querySelector('.tag');
  if (tag) tag.textContent = `${a.x}, ${a.y}`;
}

function renderFrames() {
  ui.frames.replaceChildren();
  for (let f = 0; f < art.frames; f++) {
    const b = document.createElement('button');
    b.textContent = String(f + 1);
    b.className = (f === frame ? 'on ' : '') + (f > 0 && art.shapes.some((s) => s.poses[f - 1]) ? 'moved' : '');
    b.title = f === 0 ? 'Frame 1: the base drawing' : `Frame ${f + 1}`;
    b.addEventListener('click', () => {
      frame = f;
      refresh();
    });
    ui.frames.append(b);
  }
  if (document.activeElement !== ui.frameTime) ui.frameTime.value = String(art.frameTime);
  ui.easing.value = art.easing;
  /** @type {HTMLButtonElement} */ (document.querySelector('[data-action=frame-remove]')).disabled = art.frames < 2;
  /** @type {HTMLButtonElement} */ (document.querySelector('[data-action=frame-copy-prev]')).disabled = art.frames < 2;
}

function renderSwatches() {
  ui.swatches.replaceChildren(
    ...TINTS.map((c) => {
      const b = document.createElement('button');
      b.style.background = c;
      b.className = c === tint ? 'on' : '';
      b.title = c === CRAB.botColor ? `${c} (bots)` : c;
      b.addEventListener('click', () => {
        tint = c;
        renderSwatches();
        renderLayers();
        draw();
      });
      return b;
    })
  );
}

/** Update every panel and redraw. */
function refresh() {
  document.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', /** @type {HTMLElement} */ (b).dataset.tool === tool));
  const count = selectedIndexes().length;
  for (const a of ['duplicate', 'mirror', 'up', 'down']) /** @type {HTMLButtonElement} */ (document.querySelector(`[data-action=${a}]`)).disabled = !count;
  /** @type {HTMLButtonElement} */ (document.querySelector('[data-action=delete]')).disabled = !selection;
  /** @type {HTMLButtonElement} */ (document.querySelector('[data-action=undo]')).disabled = historyAt <= 0;
  /** @type {HTMLButtonElement} */ (document.querySelector('[data-action=redo]')).disabled = historyAt >= history.length - 1;
  ui.hint.textContent = tool === 'select' ? (count > 1 ? HINTS.group : HINTS.select) : BOX_TOOLS.includes(tool) ? HINTS.box : HINTS.points;
  if (document.activeElement !== ui.radius) ui.radius.value = String(art.radius);
  const dirty = snapshot() !== savedJson;
  document.title = `${dirty ? '• ' : ''}${art.name} - Shape editor`;
  syncForm();
  renderLayers();
  renderAnchors();
  renderFrames();
  draw();
}

// ---- Drawing the stage ----

function resizeCanvas(/** @type {HTMLCanvasElement} */ c) {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(c.clientWidth * dpr);
  const h = Math.round(c.clientHeight * dpr);
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return dpr;
}

function drawGrid() {
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  const o = origin();
  let step = 10;
  while (step * view.zoom < 12) step *= 2;
  while (step * view.zoom > 60 && step > 1) step /= 2;
  sctx.lineWidth = 1;
  for (const [s, color] of [
    [step, 'rgba(255,255,255,0.05)'],
    [step * 5, 'rgba(255,255,255,0.1)']
  ]) {
    const px = /** @type {number} */ (s) * view.zoom;
    sctx.strokeStyle = /** @type {string} */ (color);
    sctx.beginPath();
    for (let x = o.x % px; x < w; x += px) {
      sctx.moveTo(Math.round(x) + 0.5, 0);
      sctx.lineTo(Math.round(x) + 0.5, h);
    }
    for (let y = o.y % px; y < h; y += px) {
      sctx.moveTo(0, Math.round(y) + 0.5);
      sctx.lineTo(w, Math.round(y) + 0.5);
    }
    sctx.stroke();
  }
  // Axes, the body radius and the facing arrow.
  sctx.strokeStyle = 'rgba(255,255,255,0.22)';
  sctx.beginPath();
  sctx.moveTo(0, Math.round(o.y) + 0.5);
  sctx.lineTo(w, Math.round(o.y) + 0.5);
  sctx.moveTo(Math.round(o.x) + 0.5, 0);
  sctx.lineTo(Math.round(o.x) + 0.5, h);
  sctx.stroke();
  sctx.setLineDash([6, 5]);
  sctx.beginPath();
  sctx.arc(o.x, o.y, art.radius * view.zoom, 0, Math.PI * 2);
  sctx.stroke();
  sctx.setLineDash([]);
  const tip = o.x + art.radius * view.zoom * 1.35;
  sctx.fillStyle = 'rgba(255,255,255,0.3)';
  sctx.beginPath();
  sctx.moveTo(tip + 10, o.y);
  sctx.lineTo(tip, o.y - 6);
  sctx.lineTo(tip, o.y + 6);
  sctx.fill();
  sctx.font = '11px system-ui, sans-serif';
  sctx.fillText('facing', tip - 4, o.y - 10);
  sctx.fillText(`radius ${art.radius}`, o.x + 4, o.y - art.radius * view.zoom - 4);
}

/** @param {number} f @param {number} alpha */
function drawFrame(f, alpha) {
  const o = origin();
  sctx.globalAlpha = alpha;
  drawArt(sctx, art, { x: o.x, y: o.y, size: art.radius * view.zoom, tint: artTint(), frame: f });
  sctx.globalAlpha = 1;
}

/** The chain ring goes around the crab: show it faintly under the design, at the size it has there. */
function drawCrabGuide() {
  if (propOf() !== 'chain-ring') return;
  const o = origin();
  sctx.globalAlpha = GUIDE_ALPHA;
  drawCrabArt(sctx, CRAB_SHAPES, { x: o.x, y: o.y, r: art.radius * view.zoom, facing: 0, tint, armed: false });
  sctx.globalAlpha = 1;
}

function drawSelection() {
  for (const s of selectedShapes()) drawOutline(geometryAt(s, frame));
  const shape = selectedShape();
  if (shape) for (const h of handlesOf(geometryAt(shape, frame), view.zoom)) drawHandle(h);
  if (shape) drawPivot(geometryAt(shape, frame));
  // While turning, the box turns with the shapes.
  const box = drag?.mode === 'turn' ? drag.box : selectedBox();
  if (box) drawGroupBox(box, drag?.mode === 'turn' ? drag.deg : 0);
}

/** With an offset: the point the shape turns around, joined to its center. @param {import('../../source/src/core/shape-art.js').Shape} g */
function drawPivot(g) {
  if (!g.offsetX && !g.offsetY) return;
  const p = toScreen(g);
  const c = toScreen(toArt(g, 0, 0));
  sctx.strokeStyle = ACCENT;
  sctx.lineWidth = 1;
  sctx.beginPath();
  sctx.moveTo(c.x, c.y);
  sctx.lineTo(p.x, p.y);
  sctx.moveTo(p.x - HANDLE_PX, p.y);
  sctx.lineTo(p.x + HANDLE_PX, p.y);
  sctx.moveTo(p.x, p.y - HANDLE_PX);
  sctx.lineTo(p.x, p.y + HANDLE_PX);
  sctx.stroke();
}

/** The box around a group and its rotate handle. @param {ReturnType<typeof groupBox>} box @param {number} deg */
function drawGroupBox(box, deg) {
  const c = toScreen(box);
  sctx.save();
  sctx.translate(c.x, c.y);
  sctx.rotate((deg * Math.PI) / 180);
  sctx.strokeStyle = ACCENT;
  sctx.lineWidth = 1;
  sctx.strokeRect((-box.w * view.zoom) / 2, (-box.h * view.zoom) / 2, box.w * view.zoom, box.h * view.zoom);
  sctx.restore();
  drawHandle({ kind: 'rotate', ...turnPoint(groupHandle(box, view.zoom), box, deg) });
}

/** @param {import('../../source/src/core/shape-art.js').Shape} g */
function drawOutline(g) {
  const o = origin();
  sctx.save();
  sctx.translate(o.x, o.y);
  sctx.scale(view.zoom, view.zoom);
  enterShape(sctx, g);
  tracePath(sctx, g);
  sctx.restore();
  sctx.strokeStyle = ACCENT;
  sctx.lineWidth = 1.5;
  sctx.setLineDash([5, 4]);
  sctx.stroke();
  sctx.setLineDash([]);
}

/** @param {import('./edit.js').Handle} h */
function drawHandle(h) {
  const s = toScreen(h);
  sctx.fillStyle = h.kind === 'rotate' ? STAGE_BG : ACCENT;
  sctx.strokeStyle = ACCENT;
  sctx.lineWidth = 1.5;
  sctx.beginPath();
  if (h.kind === 'size') sctx.rect(s.x - HANDLE_PX / 2, s.y - HANDLE_PX / 2, HANDLE_PX, HANDLE_PX);
  else sctx.arc(s.x, s.y, HANDLE_PX / 2 + (h.kind === 'rotate' ? 1 : 0), 0, Math.PI * 2);
  sctx.fill();
  sctx.stroke();
}

function drawAnchors() {
  sctx.font = '11px system-ui, sans-serif';
  for (const [name, a] of Object.entries(art.anchors)) {
    const s = toScreen(a);
    const on = selection?.kind === 'anchor' && selection.name === name;
    sctx.strokeStyle = on ? ACCENT : ANCHOR_COLOR;
    sctx.lineWidth = 1.5;
    sctx.beginPath();
    sctx.arc(s.x, s.y, HANDLE_PX - 1, 0, Math.PI * 2);
    sctx.moveTo(s.x - HANDLE_PX - 3, s.y);
    sctx.lineTo(s.x + HANDLE_PX + 3, s.y);
    sctx.moveTo(s.x, s.y - HANDLE_PX - 3);
    sctx.lineTo(s.x, s.y + HANDLE_PX + 3);
    sctx.stroke();
    sctx.fillStyle = on ? ACCENT : ANCHOR_COLOR;
    sctx.fillText(name, s.x + HANDLE_PX + 4, s.y - HANDLE_PX);
  }
}

function drawDrafts() {
  sctx.strokeStyle = ACCENT;
  sctx.lineWidth = 1.5;
  sctx.setLineDash([4, 4]);
  if (drag?.mode === 'box') {
    const a = toScreen(drag.a);
    const b = toScreen(drag.b);
    sctx.beginPath();
    if (drag.type === 'rect') sctx.rect(a.x, a.y, b.x - a.x, b.y - a.y);
    else sctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2);
    sctx.stroke();
  }
  if (draft) {
    const pts = [...draft.pts, ...(cursor ? [snapPoint(cursor)] : [])].map(toScreen);
    sctx.beginPath();
    pts.forEach((p, i) => (i ? sctx.lineTo(p.x, p.y) : sctx.moveTo(p.x, p.y)));
    if (draft.type === 'polygon') sctx.closePath();
    sctx.stroke();
    sctx.fillStyle = ACCENT;
    for (const p of pts.slice(0, draft.pts.length)) sctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
  }
  sctx.setLineDash([]);
}

function draw() {
  const dpr = resizeCanvas(stage);
  sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  sctx.fillStyle = STAGE_BG;
  sctx.fillRect(0, 0, stage.clientWidth, stage.clientHeight);
  drawGrid();
  drawCrabGuide();
  if (art.frames > 1 && ui.onion.checked) drawFrame((frame - 1 + art.frames) % art.frames, 0.25);
  drawFrame(frame, 1);
  drawSelection();
  drawAnchors();
  drawDrafts();
}

// ---- Preview (the crab as the game draws it) ----

function drawPreview() {
  const dpr = resizeCanvas(preview);
  const w = preview.clientWidth;
  const h = preview.clientHeight;
  pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  pctx.fillStyle = ARENA.floor;
  pctx.fillRect(0, 0, w, h);
  // The preview's own clock runs at the chosen speed (slow motion shows the fast attacks).
  const now = performance.now();
  const dt = Math.min(0.1, (now - previewLast) / 1000) * Number(ui.speed.value);
  previewLast = now;
  previewTime += dt;
  const phase = ui.play.checked ? phaseAt(art, previewTime) : { from: frame, to: frame, k: 0 };
  stepAttackPreview(attacks, ui.spin.checked ? previewTime * 0.8 : 0, dt, ui.repeat.checked);
  const r = CRAB.radius;
  const prop = propOf();
  const armed = ui.armed.checked || prop === 'knife';
  const look = lookOf(attacks, r, armed ? Number(ui.stretch.value) * 1.5 : 0);
  document.querySelectorAll('[data-move]').forEach((b) => b.classList.toggle('on', /** @type {HTMLElement} */ (b).dataset.move === attacks.move));
  // One row per size. The crab (or, for the knife and the chain ring, the game's crab with it) on the left facing
  // right: room for the stab to reach out. Other props: the prop itself as the game draws it.
  const total = PREVIEW_SCALES.reduce((sum, s) => sum + s, 0);
  const x = ui.spin.checked ? w / 2 : w * PREVIEW_LEFT;
  let y = 0;
  for (const scale of PREVIEW_SCALES) {
    const row = (h * scale) / total;
    pctx.save();
    pctx.translate(x, y + row / 2); // the crab's knife is worked out around (0, 0)
    pctx.scale(scale, scale);
    if (!prop || prop === 'knife' || prop === 'chain-ring') {
      const crab = prop ? CRAB_SHAPES : art;
      drawCrabArt(pctx, crab, { x: 0, y: 0, r, facing: look.facing, tint, knife: look.knife, armed, phase: prop === 'chain-ring' ? undefined : phase, knifeArt: prop === 'knife' ? art : undefined });
    }
    if (prop === 'knife') {
      // As in the trials (pointing down) and on a card.
      const kx = (w * 0.72 - x) / scale;
      drawKnifeArt(pctx, { x: kx, y: -PROP_KNIFE.trial / 2 }, { x: kx, y: PROP_KNIFE.trial / 2 }, tint, { art });
      drawKnifeArt(pctx, { x: kx + 26, y: -PROP_KNIFE.card / 2 }, { x: kx + 26, y: PROP_KNIFE.card / 2 }, tint, { art });
    } else if (prop === 'chain-ring') {
      drawChainRingArt(pctx, 0, 0, r, previewTime, { art, phase });
    } else if (prop === 'krill') {
      drawKrillArt(pctx, (w * 0.3 - x) / scale, 0, 9, true, tint, art);
      drawKrillArt(pctx, (w * 0.55 - x) / scale, 0, 9, false, tint, art);
    } else if (prop === 'sea-urchin') {
      // Looking right, and turning around.
      drawUrchin(pctx, (w * 0.3 - x) / scale, 0, URCHINS.radius, 0, art);
      drawUrchin(pctx, (w * 0.55 - x) / scale, 0, URCHINS.radius, previewTime, art);
    } else if (prop) {
      drawIconArt(pctx, art, (w * 0.4 - x) / scale, 0, tint);
    }
    pctx.restore();
    y += row;
  }
  const sizes = PREVIEW_SCALES.map((s) => `×${s}`).join(' ');
  ui.previewNote.textContent = art.frames > 1 ? `${art.frames} frames · ${(art.frames * art.frameTime).toFixed(2)} s loop · ${sizes}` : `game size ${sizes}`;
  requestAnimationFrame(drawPreview);
}

// ---- Files ----

async function loadList() {
  const res = await fetch('/api/art');
  savedNames = (await res.json()).names;
  ui.design.replaceChildren(new Option('Open…', ''), ...savedNames.map((n) => new Option(n, n)));
}

/** @param {string} name */
async function load(name) {
  const res = await fetch(`/source/assets/art/${name}.json`);
  if (!res.ok) throw new Error(`Could not open ${name} (${res.status})`);
  setArt(normalizeArt(await res.json()));
  setStatus(`Opened ${name}.`, 'ok');
}

async function save() {
  const name = ui.name.value.trim();
  if (!isArtName(name)) return setStatus('Name: lowercase letters, digits and dashes (it is the file name).', 'error');
  if (name !== loadedName && savedNames.includes(name) && !confirm(`Replace the saved design "${name}"?`)) return;
  const disk = name === loadedName ? await diskVersion(name) : null;
  if (disk && disk !== savedJson && !confirm(`${name}.json changed on disk since you opened it (another tool or person saved it). Replace it with this version?`)) return;
  art.name = name;
  const res = await fetch(`/api/art/${name}`, { method: 'POST', body: JSON.stringify(art) });
  const body = await res.json();
  if (!res.ok) return setStatus(`Not saved: ${body.error}`, 'error');
  savedJson = snapshot();
  loadedName = name;
  history[historyAt] = savedJson;
  await loadList();
  setStatus(`Saved source/assets/art/${name}.json (${body.shapes} shapes).`, 'ok');
  refresh();
}

/** Ask before dropping unsaved changes. */
const canDrop = () => snapshot() === savedJson || confirm('Drop the unsaved changes?');

/** The saved file as the editor would hold it (to compare with savedJson), or null if missing. @param {string} name */
async function diskVersion(name) {
  const res = await fetch(`/source/assets/art/${name}.json`);
  return res.ok ? JSON.stringify(normalizeArt(await res.json())) : null;
}

// Back to this tab with nothing unsaved: pick up changes saved from elsewhere, so a later save
// never writes an old copy over them.
window.addEventListener('focus', async () => {
  if (!loadedName || snapshot() !== savedJson || !savedNames.includes(loadedName)) return;
  try {
    const disk = await diskVersion(loadedName);
    if (!disk || disk === savedJson) return;
    setArt(normalizeArt(JSON.parse(disk)));
    setStatus(`Reloaded ${loadedName}: the file changed on disk.`, 'ok');
  } catch (err) {
    setStatus(`Could not reload: ${/** @type {Error} */ (err).message}`, 'error');
  }
});

ui.design.addEventListener('change', async () => {
  const name = ui.design.value;
  ui.design.value = '';
  if (!name || !canDrop()) return;
  try {
    await load(name);
  } catch (err) {
    setStatus(/** @type {Error} */ (err).message, 'error');
  }
});
$('new').addEventListener('click', () => {
  if (!canDrop()) return;
  setArt(normalizeArt({ name: 'new-prop' }));
  setStatus('New design: name it before saving.');
});
$('save').addEventListener('click', () => void save());
window.addEventListener('beforeunload', (e) => {
  if (snapshot() !== savedJson) e.preventDefault();
});

// ---- Wiring ----

document.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => setTool(/** @type {string} */ (/** @type {HTMLElement} */ (b).dataset.tool))));
document.addEventListener('click', (e) => {
  const action = /** @type {HTMLElement} */ (e.target).closest?.('[data-action]');
  if (action instanceof HTMLButtonElement && !action.disabled) ACTIONS[/** @type {string} */ (action.dataset.action)]?.();
});
ui.snap.addEventListener('change', () => stage.focus());
ui.onion.addEventListener('change', draw);
ui.radius.addEventListener('change', () => {
  const v = ui.radius.valueAsNumber;
  if (Number.isFinite(v) && v >= 1) art.radius = v;
  commit();
});
ui.frameTime.addEventListener('change', () => {
  const v = ui.frameTime.valueAsNumber;
  if (Number.isFinite(v) && v >= 0.02 && v <= 10) art.frameTime = Math.round(v * 100) / 100;
  commit();
});
ui.easing.addEventListener('change', () => {
  art.easing = ui.easing.value;
  commit();
});
ui.speed.addEventListener('input', () => (ui.speedOut.textContent = `${ui.speed.value}x`));
document.querySelectorAll('[data-move]').forEach((b) =>
  b.addEventListener('click', () => {
    ui.armed.checked = true; // attacks need the knife
    startMove(attacks, /** @type {string} */ (/** @type {HTMLElement} */ (b).dataset.move));
  })
);
stage.tabIndex = 0;
new ResizeObserver(() => draw()).observe(stage);

buildForm();
renderSwatches();
try {
  await loadList();
  if (savedNames.includes('crab')) await load('crab');
  else setArt(normalizeArt({ name: 'crab' }));
} catch (err) {
  setStatus(/** @type {Error} */ (err).message, 'error');
  setArt(normalizeArt({ name: 'crab' }));
}
requestAnimationFrame(drawPreview);
// Exposed for automated checks (playwright): read-only use.
Object.assign(window, { __editor: { get art() { return art; }, get selection() { return selection; }, get frame() { return frame; }, get attacks() { return attacks; } } });
