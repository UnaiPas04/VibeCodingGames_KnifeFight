// Shape editor: the editing rules (handles, snapping, mirroring, points, frames). Pure: no DOM,
// so tests/shape-editor.test.js can run them. The page (editor.js) only reads input and draws.
//
// A shape's geometry in a frame (see POSE_KEYS) is edited as a plain copy: take it with
// geometryAt, change it with the helpers below, then store it back with setGeometry.

import { MIN_POINTS, POINT_TYPES, POSE_KEYS, createShape, extent, nearestSegment, normalizeShape, poseOf, toArt, toLocal } from '../../source/src/core/shape-art.js';

/** Screen pixels between a shape's top and its rotate handle. */
export const ROTATE_GAP = 18;
/** A box drag shorter than this (art units) makes a shape of the default size instead. */
const MIN_DRAG = 2;

/** @typedef {import('../../source/src/core/shape-art.js').Shape} Shape */
/** @typedef {import('../../source/src/core/shape-art.js').Art} Art */
/** @typedef {{kind: 'size' | 'rotate' | 'point', index?: number, x: number, y: number}} Handle */

/** Round to the grid step (0 = no snapping). @param {number} v @param {number} step */
export const snapTo = (v, step) => (step > 0 ? Math.round(v / step) * step : v);

/** @param {number[][]} pts */
const copyPoints = (pts) => pts.map(([x, y]) => [x, y]);

/**
 * An editable copy of a shape's geometry in a frame (type, outline and the rest included).
 * @param {Shape} s
 * @param {number} frame
 * @returns {Shape}
 */
export const geometryAt = (s, frame) => {
  const g = poseOf(s, frame);
  return { ...g, points: copyPoints(g.points) };
};

/**
 * Store edited geometry back: into the shape itself in frame 0, into its pose in later frames.
 * @param {Shape} s
 * @param {number} frame
 * @param {import('../../source/src/core/shape-art.js').Pose} g
 */
export function setGeometry(s, frame, g) {
  /** @type {any} */
  const pose = {};
  for (const key of POSE_KEYS) pose[key] = key === 'points' ? copyPoints(g.points) : /** @type {any} */ (g)[key];
  if (s.type === 'circle') pose.h = pose.w;
  if (frame > 0) {
    if (!isAnimated(s)) setAnimated(s, true); // posing one frame makes every frame its own
    s.poses[frame - 1] = pose;
    return;
  }
  // An animated shape's frames are independent: the frames that showed the base drawing keep it.
  // A still shape (no poses) is the same in every frame, so it changes everywhere.
  if (isAnimated(s)) s.poses = s.poses.map((p) => p ?? geometryOf(s));
  Object.assign(s, pose);
}

/** @param {Shape} s @returns {import('../../source/src/core/shape-art.js').Pose} */
const geometryOf = (s) => ({ x: s.x, y: s.y, offsetX: s.offsetX, offsetY: s.offsetY, w: s.w, h: s.h, rotation: s.rotation, points: copyPoints(s.points) });

/**
 * Move a shape in the frame being edited (see setGeometry), or in every frame at once.
 * @param {Shape} s
 * @param {number} frame
 * @param {number} dx
 * @param {number} dy
 * @param {boolean} [allFrames] Move the whole animation (Alt).
 */
export function moveShape(s, frame, dx, dy, allFrames = false) {
  if (allFrames) {
    for (const p of [s, ...s.poses]) {
      if (!p) continue;
      p.x += dx;
      p.y += dy;
    }
    return;
  }
  const g = geometryAt(s, frame);
  setGeometry(s, frame, { ...g, x: g.x + dx, y: g.y + dy });
}

/**
 * Make a shape animated (its own pose in every frame, each one edited alone; they start as copies
 * of the base drawing) or still (the same in every frame: the poses are dropped).
 * @param {Shape} s Changed in place.
 * @param {boolean} animated
 */
export function setAnimated(s, animated) {
  s.poses = s.poses.map((p) => (animated ? p ?? geometryOf(s) : null));
}

/** Box shapes can switch type and keep their size (a circle becomes an ellipse to stretch it). */
export const BOX_TYPES = ['circle', 'ellipse', 'rect'];

/**
 * Turn a box shape into another box type, in every frame. Becoming a circle makes it round (h = w).
 * @param {Shape} s Changed in place.
 * @param {string} type One of BOX_TYPES.
 */
export function convertShape(s, type) {
  if (!BOX_TYPES.includes(s.type) || !BOX_TYPES.includes(type)) throw new Error(`Cannot turn a ${s.type} into a ${type}`);
  s.type = type;
  if (type !== 'circle') return;
  for (const p of [s, ...s.poses]) if (p) p.h = p.w;
}

/**
 * The handles of a shape, in art units: one to resize (box shapes) or one per point, and one to
 * rotate, straight up from the point it turns around, clear of the shape.
 * @param {Shape} g The shape's geometry in the frame being edited.
 * @param {number} zoom Screen pixels per art unit.
 * @returns {Handle[]}
 */
export function handlesOf(g, zoom) {
  /** @type {Handle[]} */
  const list = [];
  const isPoints = POINT_TYPES.includes(g.type);
  if (isPoints) g.points.forEach(([x, y], index) => list.push({ kind: 'point', index, ...toArt(g, x, y) }));
  else list.push({ kind: 'size', ...toArt(g, g.w / 2, g.h / 2) });
  const top = isPoints ? extent(g) : g.h / 2;
  // toArt starts from the shape's center: take the offset out to stay above (x, y).
  list.push({ kind: 'rotate', ...toArt(g, -g.offsetX, Math.min(-g.offsetY, -top) - ROTATE_GAP / zoom) });
  return list;
}

/**
 * Drag a handle to a point (art units).
 * @param {Shape} g Geometry, changed in place.
 * @param {Handle} handle
 * @param {number} px
 * @param {number} py
 * @param {{snap?: number, even?: boolean}} [options] snap: grid step; even: square box sizes and
 *   15 degree turns (Shift).
 */
export function dragHandle(g, handle, px, py, { snap = 0, even = false } = {}) {
  if (handle.kind === 'rotate') {
    g.rotation = groupTurn(g, px, py, even);
    return;
  }
  const p = toLocal(g, px, py);
  if (handle.kind === 'point') {
    g.points[/** @type {number} */ (handle.index)] = [snapTo(p.x, snap), snapTo(p.y, snap)];
    return;
  }
  let w = Math.max(1, snapTo(Math.abs(p.x) * 2, snap));
  let h = Math.max(1, snapTo(Math.abs(p.y) * 2, snap));
  if (g.type === 'circle' || even) w = h = Math.max(w, h);
  g.w = w;
  g.h = h;
}

/** Degrees in [-180, 180). @param {number} deg */
const wrapDegrees = (deg) => ((((deg + 180) % 360) + 360) % 360) - 180;

/** Two decimals, as saved files keep. @param {number} v */
const round2 = (v) => Math.round(v * 100) / 100;

/**
 * The box around several shapes, in art units (outline widths left out).
 * @param {Shape[]} geometries Each shape's geometry in the frame being edited.
 * @returns {{x: number, y: number, w: number, h: number}} x, y: its center.
 */
export function groupBox(geometries) {
  const corners = geometries.flatMap((g) => {
    const pts = POINT_TYPES.includes(g.type) ? g.points : [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [(x * g.w) / 2, (y * g.h) / 2]);
    return pts.map(([x, y]) => toArt(g, x, y));
  });
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top };
}

/**
 * Where the handle that turns a group is: above its box, like a single shape's.
 * @param {{x: number, y: number, h: number}} box
 * @param {number} zoom Screen pixels per art unit.
 */
export const groupHandle = (box, zoom) => ({ x: box.x, y: box.y - box.h / 2 - ROTATE_GAP / zoom });

/**
 * Degrees a group turns when its handle (straight up from the pivot) is dragged to a point.
 * @param {{x: number, y: number}} pivot
 * @param {number} px
 * @param {number} py
 * @param {boolean} [even] 15 degree steps (Shift).
 */
export function groupTurn(pivot, px, py, even = false) {
  const deg = wrapDegrees((Math.atan2(py - pivot.y, px - pivot.x) * 180) / Math.PI + 90);
  return even ? snapTo(deg, 15) : Math.round(deg);
}

/** @param {{x: number, y: number}} p @param {{x: number, y: number}} pivot @param {number} deg */
export function turnPoint(p, pivot, deg) {
  const a = (deg * Math.PI) / 180;
  const [dx, dy] = [p.x - pivot.x, p.y - pivot.y];
  return { x: pivot.x + dx * Math.cos(a) - dy * Math.sin(a), y: pivot.y + dx * Math.sin(a) + dy * Math.cos(a) };
}

/**
 * A shape's geometry turned around a point: it goes around it and turns as much itself.
 * @param {Shape} g
 * @param {{x: number, y: number}} pivot
 * @param {number} deg
 * @returns {Shape}
 */
export function turnAround(g, pivot, deg) {
  const p = turnPoint(g, pivot, deg);
  return { ...g, x: round2(p.x), y: round2(p.y), rotation: round2(wrapDegrees(g.rotation + deg)) };
}

/**
 * Move shapes one step up or down the drawing order, keeping the order among them. Shapes already
 * at the end stay there.
 * @param {Shape[]} shapes Changed in place.
 * @param {number[]} indexes The ones to move, ascending.
 * @param {number} step 1 (towards the top) or -1.
 * @returns {number[]} Their new indexes, ascending.
 */
export function reorderShapes(shapes, indexes, step) {
  const moved = new Set(indexes);
  for (const i of step > 0 ? [...indexes].reverse() : indexes) {
    const to = i + step;
    if (to < 0 || to >= shapes.length || moved.has(to)) continue;
    [shapes[i], shapes[to]] = [shapes[to], shapes[i]];
    moved.delete(i);
    moved.add(to);
  }
  return [...moved].sort((a, b) => a - b);
}

/**
 * Add an index to a selection, or take it out if it is there.
 * @param {number[]} indexes
 * @param {number} index
 * @returns {number[]} Ascending.
 */
export const toggleIndex = (indexes, index) => (indexes.includes(index) ? indexes.filter((i) => i !== index) : [...indexes, index].sort((a, b) => a - b));

/** What commonValue gives when the selected shapes do not agree. */
export const MIXED = Symbol('mixed');

/** The value all of them share, or MIXED. @param {unknown[]} values */
export const commonValue = (values) => (values.every((v) => v === values[0]) ? values[0] : MIXED);

/**
 * A copy of the shape moved in every frame, so it does not hide the original.
 * @param {Shape} s
 * @param {number} offset
 * @returns {Shape}
 */
export function duplicateShape(s, offset) {
  const copy = structuredClone(s);
  moveShape(copy, 0, offset, offset, true);
  return copy;
}

/** Swap the words left and right, so a mirrored claw-left becomes claw-right. @param {string} text */
const swapSides = (text) => text.replace(/left|right/g, (m) => (m === 'left' ? 'right' : 'left'));

/**
 * A copy of the shape mirrored across the facing line (the x axis), in every frame: draw one
 * claw or leg, mirror it to get the other side.
 * @param {Shape} s
 * @param {number} frames
 */
export function mirrorCopy(s, frames) {
  /** @param {any} g */
  const flip = (g) => g && { ...g, y: -g.y, offsetY: -g.offsetY, rotation: -g.rotation, points: g.points.map(([x, y]) => [x, -y]) };
  return normalizeShape({ ...flip(s), name: swapSides(s.name), part: swapSides(s.part), poses: s.poses.map(flip) }, 'shape', frames);
}

/**
 * Add a point on the side of a point shape closest to (px, py).
 * @param {Shape} g Geometry, changed in place.
 * @param {number} px
 * @param {number} py
 * @param {number} [snap]
 * @returns {number} The new point's index.
 */
export function insertPoint(g, px, py, snap = 0) {
  const p = toLocal(g, px, py);
  const { index } = nearestSegment(g.points, p, g.type === 'polygon');
  g.points.splice(index + 1, 0, [snapTo(p.x, snap), snapTo(p.y, snap)]);
  return index + 1;
}

/**
 * Remove a point unless the shape would have too few.
 * @param {Shape} g Geometry, changed in place.
 * @param {number} index
 * @returns {boolean} Whether it was removed.
 */
export function removePoint(g, index) {
  if (g.points.length <= MIN_POINTS[/** @type {'polygon' | 'line'} */ (g.type)]) return false;
  g.points.splice(index, 1);
  return true;
}

/**
 * A box shape dragged from one corner to the other (a click makes the default size there).
 * @param {string} type circle, ellipse or rect.
 * @param {{x: number, y: number}} a
 * @param {{x: number, y: number}} b
 * @param {number} snap
 * @param {number} frames
 */
export function shapeFromBox(type, a, b, snap, frames) {
  const w = Math.abs(b.x - a.x);
  const h = Math.abs(b.y - a.y);
  if (w < MIN_DRAG && h < MIN_DRAG) return createShape(type, snapTo(a.x, snap), snapTo(a.y, snap), frames);
  const size = type === 'circle' ? { w: Math.max(w, h), h: Math.max(w, h) } : { w: Math.max(1, w), h: Math.max(1, h) };
  return normalizeShape({ ...createShape(type, 0, 0, frames), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, ...size }, 'shape', frames);
}

/**
 * A polygon or line through points placed in art units: centered on their middle.
 * @param {string} type polygon or line.
 * @param {{x: number, y: number}[]} pts
 * @param {number} snap
 * @param {number} frames
 */
export function shapeFromPoints(type, pts, snap, frames) {
  const cx = snapTo(pts.reduce((sum, p) => sum + p.x, 0) / pts.length, snap);
  const cy = snapTo(pts.reduce((sum, p) => sum + p.y, 0) / pts.length, snap);
  return normalizeShape({ ...createShape(type, cx, cy, frames), points: pts.map((p) => [p.x - cx, p.y - cy]) }, 'shape', frames);
}

/**
 * Change the number of key frames. New frames start as copies of the last one, so the loop does
 * not jump; fewer frames drop the last ones.
 * @param {Art} art
 * @param {number} count
 */
export function setFrameCount(art, count) {
  const last = art.frames - 1;
  for (const s of art.shapes) {
    const copy = last > 0 ? s.poses[last - 1] : null;
    while (s.poses.length < count - 1) s.poses.push(copy && { ...copy, points: copyPoints(copy.points) });
    s.poses.length = count - 1;
  }
  art.frames = count;
}

/**
 * Remove one key frame. Removing frame 0 makes the next frame the base drawing.
 * @param {Art} art
 * @param {number} frame
 */
export function removeFrame(art, frame) {
  if (art.frames < 2) return;
  for (const s of art.shapes) {
    if (frame === 0) setGeometry(s, 0, geometryAt(s, 1));
    s.poses.splice(Math.max(0, frame - 1), 1);
  }
  art.frames--;
}

/**
 * Copy every shape's pose of one frame into another.
 * @param {Art} art
 * @param {number} from
 * @param {number} to
 */
export function copyFrame(art, from, to) {
  // Still shapes look the same in every frame already: copying them would only animate them.
  for (const s of art.shapes) if (isAnimated(s)) setGeometry(s, to, geometryAt(s, from));
}

/** Whether a shape moves in the animation. @param {Shape} s */
export const isAnimated = (s) => s.poses.some(Boolean);

/** The name shown in the layer list. @param {Shape} s */
export const shapeLabel = (s) => s.name || s.part || s.type;
