// Shape art: drawings built from simple shapes (circle, ellipse, box, polygon, line), each with its
// own fill, outline width and a simple texture, plus named anchor points and animation frames.
// Designed in the shape editor (npm run art) and saved as JSON in assets/art/. This module owns
// that format: defaults, checks, the saved layout and shape geometry. Pure: drawing lives in
// shape-art-draw.js.
//
// Coordinates are art units around (0, 0), the object's center; +x is the way it faces (angle 0 in
// the game) and +y is down, like the canvas. `radius` is the object's size in art units: the game
// scales the drawing so that this radius matches the object's radius in the world (a crab's body).
// A shape turns around its (x, y). Its offset moves what is drawn away from there along the shape's
// own axes, which turn with it: a link with offset 40 and rotation 90 sits 40 below its (x, y).
// Frames: key frames of a looping animation. Frame 0 is the base drawing; in a later frame a shape
// may have its own pose (position, offset, size, rotation, points), for example the legs of a walk cycle.
// Colors, outline and texture are shared. Between key frames the poses are interpolated (easing).

export const ART_VERSION = 1;
export const SHAPE_TYPES = ['circle', 'ellipse', 'rect', 'polygon', 'line'];
/** Shapes drawn from a list of points (relative to the shape's x, y); the rest are boxes of w by h. */
export const POINT_TYPES = ['polygon', 'line'];
/** Fewest points each point shape needs. */
export const MIN_POINTS = { polygon: 3, line: 2 };
export const TEXTURE_KINDS = ['none', 'stripes', 'hatch', 'dots', 'checker', 'speckle', 'waves', 'scales'];
/**
 * A color value that takes the object's own color at draw time (each crab's palette color).
 * "tint:-0.4" is that color 40% darker (towards black), "tint:0.3" 30% lighter (towards white).
 */
export const TINT = 'tint';
const TINT_SHADE = /^tint:(-?\d+(?:\.\d+)?)$/;

/**
 * The shade of a tint color value: 0 for plain "tint", -1 (black) to 1 (white), or null when the
 * value is not a tint (a fixed color or none).
 * @param {string | null} value
 * @returns {number | null}
 */
export function tintShade(value) {
  if (value === TINT) return 0;
  const m = typeof value === 'string' ? TINT_SHADE.exec(value) : null;
  return m ? Number(m[1]) : null;
}

/**
 * The tint color value for a shade (plain "tint" for 0).
 * @param {number} shade -1 (black) to 1 (white).
 */
export const tintValue = (shade) => {
  const s = Math.round(Math.max(-1, Math.min(1, shade)) * 100) / 100;
  return s === 0 ? TINT : `tint:${s}`;
};
/** The geometry a frame can change; colors, outline and texture stay the same in every frame. */
export const POSE_KEYS = ['x', 'y', 'offsetX', 'offsetY', 'w', 'h', 'rotation', 'points'];
export const MAX_FRAMES = 12;
/** How the animation goes from one key frame to the next: jump, straight, or slow-in slow-out. */
export const EASINGS = ['step', 'linear', 'smooth'];
const MAX_TEXT = 40;
const MAX_SHAPES = 500;
const MAX_POINTS = 200;
const LIMIT = 10000; // largest coordinate or size, in art units
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HEX = /^#[0-9a-f]{6}$/i;
const DEG = Math.PI / 180;

/**
 * @typedef {object} Texture
 * @property {string} kind One of TEXTURE_KINDS.
 * @property {string} color '#rrggbb' or TINT.
 * @property {number} scale Distance between stripes, dots or cells, in art units.
 * @property {number} angle Degrees.
 * @property {number} width Thickness of the texture's lines and dots, in art units.
 * @property {number} opacity 0 to 1.
 */

/**
 * @typedef {object} Pose
 * @property {number} x
 * @property {number} y
 * @property {number} offsetX
 * @property {number} offsetY
 * @property {number} w
 * @property {number} h
 * @property {number} rotation Degrees.
 * @property {number[][]} points
 */

/**
 * @typedef {object} Shape
 * @property {string} type One of SHAPE_TYPES.
 * @property {string} name Shown in the editor's layer list.
 * @property {string} part A group the game can hide or move (claw-left, claw-right, pincer...).
 * @property {number} x
 * @property {number} y
 * @property {number} offsetX How far from (x, y) it is drawn, along its own (rotated) axes.
 * @property {number} offsetY
 * @property {number} w Width (box shapes; a circle's diameter).
 * @property {number} h Height (a circle keeps h = w).
 * @property {number} rotation Degrees, around (x, y), offset included.
 * @property {number} corner Rounded corner radius (rect).
 * @property {number[][]} points [x, y] relative to the shape's center: (x, y) plus the offset (polygon, line).
 * @property {boolean} smooth Draw the points as a smooth curve.
 * @property {string | null} fill '#rrggbb', TINT or null (none). Lines have no fill.
 * @property {string | null} stroke '#rrggbb', TINT or null (no outline).
 * @property {number} lineWidth Outline width, in art units.
 * @property {number} fillOpacity 0 to 1: the fill and the texture on it.
 * @property {number} strokeOpacity 0 to 1.
 * @property {Texture} texture
 * @property {(Pose | null)[]} poses One per frame after the first: null keeps the base drawing.
 */

/**
 * @typedef {object} Art
 * @property {number} version
 * @property {string} name The file name, without .json.
 * @property {number} radius The object's size in art units.
 * @property {number} frames How many key frames (1 = not animated).
 * @property {number} frameTime Seconds from one key frame to the next.
 * @property {string} easing One of EASINGS.
 * @property {Record<string, {x: number, y: number}>} anchors Named points (arm, wrist, grip...).
 * @property {Shape[]} shapes Drawn in order: the last one is on top.
 */

/** Lowercase letters, digits and dashes: a design's name is its file name. @param {unknown} name */
export const isArtName = (name) => typeof name === 'string' && name.length <= MAX_TEXT && NAME.test(name);

const TEXTURE_DEFAULTS = { kind: 'none', color: '#000000', scale: 8, angle: 45, width: 1.5, opacity: 0.35 };
/** @type {Record<string, any>} */
const SHAPE_DEFAULTS = { name: '', part: '', x: 0, y: 0, offsetX: 0, offsetY: 0, w: 30, h: 30, rotation: 0, corner: 0, smooth: false, fill: '#d9d9e0', stroke: '#000000', lineWidth: 2, fillOpacity: 1, strokeOpacity: 1 };
/** @type {Record<string, number[][]>} */
const DEFAULT_POINTS = { polygon: [[-15, 12], [15, 12], [0, -14]], line: [[-15, 0], [15, 0]] };

/** @param {string} path @param {string} what @returns {never} */
function fail(path, what) {
  throw new Error(`${path}: expected ${what}`);
}

/** Two decimals are plenty and keep the saved files short. @param {number} v */
const round = (v) => Math.round(v * 100) / 100;

/** @param {unknown} v @param {string} path @param {number} [min] @param {number} [max] */
function number(v, path, min = -LIMIT, max = LIMIT) {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) fail(path, `a number from ${min} to ${max}`);
  return round(v);
}

/** @param {unknown} v @param {string} path @param {boolean} nullable */
function color(v, path, nullable) {
  if (v === null && nullable) return null;
  const shade = tintShade(/** @type {any} */ (v));
  if (shade !== null && shade >= -1 && shade <= 1) return tintValue(shade);
  if (typeof v === 'string' && HEX.test(v)) return v.toLowerCase();
  return fail(path, nullable ? '"#rrggbb", "tint" (or "tint:-1" to "tint:1") or null' : '"#rrggbb" or "tint" (or "tint:-1" to "tint:1")');
}

/** @param {unknown} v @param {string} path */
function text(v, path) {
  if (typeof v !== 'string' || v.length > MAX_TEXT) fail(path, `a text of up to ${MAX_TEXT} characters`);
  return v;
}

/** @param {unknown} v @param {string[]} list @param {string} path */
function oneOf(v, list, path) {
  if (typeof v !== 'string' || !list.includes(v)) fail(path, `one of ${list.join(', ')}`);
  return v;
}

/** @param {unknown} v @param {string} path */
function point(v, path) {
  if (!Array.isArray(v) || v.length !== 2) fail(path, '[x, y]');
  return [number(v[0], `${path}[0]`), number(v[1], `${path}[1]`)];
}

/** @param {unknown} v @param {number} min @param {string} path */
function points(v, min, path) {
  if (!Array.isArray(v) || v.length < min || v.length > MAX_POINTS) fail(path, `a list of ${min} to ${MAX_POINTS} points`);
  return v.map((p, i) => point(p, `${path}[${i}]`));
}

/** @param {any} raw @param {string} path @returns {Texture} */
function texture(raw, path) {
  if (!raw || typeof raw !== 'object') fail(path, 'an object');
  /** @param {keyof typeof TEXTURE_DEFAULTS} key */
  const get = (key) => (raw[key] === undefined ? TEXTURE_DEFAULTS[key] : raw[key]);
  return {
    kind: oneOf(get('kind'), TEXTURE_KINDS, `${path}.kind`),
    color: /** @type {string} */ (color(get('color'), `${path}.color`, false)),
    scale: number(get('scale'), `${path}.scale`, 1, 200),
    angle: number(get('angle'), `${path}.angle`, -360, 360),
    width: number(get('width'), `${path}.width`, 0.1, 100),
    opacity: number(get('opacity'), `${path}.opacity`, 0, 1)
  };
}

/**
 * A frame's pose: missing fields keep the base shape's value.
 * @param {any} raw
 * @param {Pick<Shape, 'type' | keyof Pose>} base
 * @param {string} path
 * @returns {Pose}
 */
function pose(raw, base, path) {
  if (!raw || typeof raw !== 'object') fail(path, 'an object or null');
  /** @param {string} key */
  const get = (key) => (raw[key] === undefined ? /** @type {any} */ (base)[key] : raw[key]);
  const w = number(get('w'), `${path}.w`, 0.1);
  return {
    x: number(get('x'), `${path}.x`),
    y: number(get('y'), `${path}.y`),
    offsetX: number(get('offsetX'), `${path}.offsetX`),
    offsetY: number(get('offsetY'), `${path}.offsetY`),
    w,
    h: base.type === 'circle' ? w : number(get('h'), `${path}.h`, 0.1),
    rotation: number(get('rotation'), `${path}.rotation`, -360, 360),
    points: POINT_TYPES.includes(base.type) ? points(get('points'), MIN_POINTS[/** @type {'polygon'|'line'} */ (base.type)], `${path}.points`) : []
  };
}

/**
 * Check one shape and fill in what is missing with the defaults.
 * @param {any} raw
 * @param {string} [path] Where it is, for error messages.
 * @param {number} [frames] The art's frame count: poses are padded or cut to match.
 * @returns {Shape}
 */
export function normalizeShape(raw, path = 'shape', frames = 1) {
  if (!raw || typeof raw !== 'object') fail(path, 'an object');
  const type = oneOf(raw.type, SHAPE_TYPES, `${path}.type`);
  /** @param {string} key */
  const get = (key) => (raw[key] === undefined ? SHAPE_DEFAULTS[key] : raw[key]);
  // Older designs have a single opacity, for both.
  const opacity = (/** @type {'fillOpacity' | 'strokeOpacity'} */ key) => number(raw[key] ?? raw.opacity ?? SHAPE_DEFAULTS[key], `${path}.${key}`, 0, 1);
  const isPoints = POINT_TYPES.includes(type);
  const w = number(get('w'), `${path}.w`, 0.1);
  if (typeof get('smooth') !== 'boolean') fail(`${path}.smooth`, 'true or false');
  /** @type {Shape} */
  const shape = {
    type,
    name: text(get('name'), `${path}.name`),
    part: text(get('part'), `${path}.part`),
    x: number(get('x'), `${path}.x`),
    y: number(get('y'), `${path}.y`),
    offsetX: number(get('offsetX'), `${path}.offsetX`),
    offsetY: number(get('offsetY'), `${path}.offsetY`),
    w,
    h: type === 'circle' ? w : number(get('h'), `${path}.h`, 0.1),
    rotation: number(get('rotation'), `${path}.rotation`, -360, 360),
    corner: number(get('corner'), `${path}.corner`, 0),
    points: isPoints ? points(raw.points ?? DEFAULT_POINTS[type], MIN_POINTS[/** @type {'polygon'|'line'} */ (type)], `${path}.points`) : [],
    smooth: get('smooth'),
    fill: type === 'line' ? null : color(get('fill'), `${path}.fill`, true),
    stroke: color(get('stroke'), `${path}.stroke`, true),
    lineWidth: number(get('lineWidth'), `${path}.lineWidth`, 0, 100),
    fillOpacity: opacity('fillOpacity'),
    strokeOpacity: opacity('strokeOpacity'),
    texture: texture(raw.texture ?? {}, `${path}.texture`),
    poses: []
  };
  const rawPoses = raw.poses ?? [];
  if (!Array.isArray(rawPoses)) fail(`${path}.poses`, 'a list');
  for (let f = 1; f < frames; f++) {
    const p = rawPoses[f - 1];
    shape.poses.push(p === null || p === undefined ? null : pose(p, shape, `${path}.poses[${f - 1}]`));
  }
  return shape;
}

/**
 * Check a whole design (for example a parsed JSON file) and fill in what is missing.
 * @param {any} raw
 * @returns {Art}
 */
export function normalizeArt(raw) {
  if (!raw || typeof raw !== 'object') fail('art', 'an object');
  const version = raw.version ?? ART_VERSION;
  if (version !== ART_VERSION) fail('version', String(ART_VERSION));
  if (!isArtName(raw.name)) fail('name', 'lowercase letters, digits and dashes');
  const frames = raw.frames ?? 1;
  if (!Number.isInteger(frames) || frames < 1 || frames > MAX_FRAMES) fail('frames', `a whole number from 1 to ${MAX_FRAMES}`);
  const frameTime = number(raw.frameTime ?? 0.15, 'frameTime', 0.02, 10);
  const easing = oneOf(raw.easing ?? 'smooth', EASINGS, 'easing');
  const rawAnchors = raw.anchors ?? {};
  if (typeof rawAnchors !== 'object' || Array.isArray(rawAnchors)) fail('anchors', 'an object');
  /** @type {Record<string, {x: number, y: number}>} */
  const anchors = {};
  for (const [key, value] of Object.entries(rawAnchors)) {
    if (!isArtName(key)) fail(`anchors.${key}`, 'a name of lowercase letters, digits and dashes');
    const v = /** @type {any} */ (value);
    if (!v || typeof v !== 'object') fail(`anchors.${key}`, '{x, y}');
    anchors[key] = { x: number(v.x, `anchors.${key}.x`), y: number(v.y, `anchors.${key}.y`) };
  }
  const shapes = raw.shapes ?? [];
  if (!Array.isArray(shapes) || shapes.length > MAX_SHAPES) fail('shapes', `a list of up to ${MAX_SHAPES} shapes`);
  return {
    version,
    name: raw.name,
    radius: number(raw.radius ?? 40, 'radius', 1),
    frames,
    frameTime,
    easing,
    anchors,
    shapes: shapes.map((s, i) => normalizeShape(s, `shapes[${i}]`, frames))
  };
}

/**
 * A new shape of the given type with the default look, centered on (x, y).
 * @param {string} type One of SHAPE_TYPES.
 * @param {number} [x]
 * @param {number} [y]
 * @param {number} [frames] The art's frame count.
 */
export function createShape(type, x = 0, y = 0, frames = 1) {
  const box = type === 'ellipse' || type === 'rect' ? { w: 40, h: 24 } : {};
  const line = type === 'line' ? { fill: null, lineWidth: 3 } : {};
  return normalizeShape({ type, x, y, ...box, ...line }, 'shape', frames);
}

/**
 * The saved file: one shape per line, so diffs stay readable.
 * @param {Art} art
 */
export function formatArt(art) {
  const shapes = art.shapes.length ? `[\n${art.shapes.map((s) => `    ${JSON.stringify(s)}`).join(',\n')}\n  ]` : '[]';
  return `{\n  "version": ${art.version},\n  "name": ${JSON.stringify(art.name)},\n  "radius": ${art.radius},\n  "frames": ${art.frames},\n  "frameTime": ${art.frameTime},\n  "easing": ${JSON.stringify(art.easing)},\n  "anchors": ${JSON.stringify(art.anchors)},\n  "shapes": ${shapes}\n}\n`;
}

/**
 * The design in one flat color and grown all around: drawn under the design, it is an edge around
 * the whole picture instead of around each shape. See-through fills and outlines (a glass, a shadow) have none.
 * @param {Art} art
 * @param {number} grow Art units.
 * @param {string} color
 * @returns {Art}
 */
export const silhouette = (art, grow, color) => ({
  ...art,
  name: `${art.name} ${color} +${grow}`, // each one is kept as a picture by its name (drawStillArt)
  shapes: art.shapes
    .map((s) => ({ ...s, fill: s.fillOpacity === 1 ? s.fill : null, stroke: s.strokeOpacity === 1 ? s.stroke : null }))
    .filter((s) => s.fill || s.stroke)
    .map((s) => ({ ...s, fill: s.fill && color, stroke: color, strokeOpacity: 1, lineWidth: (s.stroke ? s.lineWidth : 0) + 2 * grow, texture: { ...s.texture, kind: 'none' } }))
});

/** Every part name used in the design, in drawing order. @param {Art} art */
export const artParts = (art) => [...new Set(art.shapes.map((s) => s.part).filter(Boolean))];

/**
 * A shape as it is in a frame: its own pose there, or the base drawing.
 * @param {Shape} s
 * @param {number} frame 0 = the base drawing.
 * @returns {Shape}
 */
export function poseOf(s, frame) {
  const p = frame > 0 ? s.poses[frame - 1] : null;
  return p ? { ...s, ...p } : s;
}

/**
 * @typedef {object} Phase Where a looping animation is: between key frame `from` and `to`, k of
 *   the way (already eased).
 * @property {number} from
 * @property {number} to
 * @property {number} k 0 to 1.
 */

/** @type {Record<string, (t: number) => number>} */
const EASE = { step: () => 0, linear: (t) => t, smooth: (t) => t * t * (3 - 2 * t) };

/**
 * Where the animation is at a time: it loops through every key frame, frameTime seconds each,
 * and from the last one back to the first.
 * @param {Art} art
 * @param {number} time Seconds since it started.
 * @param {number} [speed] Playback speed (2 = twice as fast).
 * @returns {Phase}
 */
export function phaseAt(art, time, speed = 1) {
  if (art.frames < 2) return { from: 0, to: 0, k: 0 };
  const u = (((Math.max(0, time) * speed) / art.frameTime) % art.frames + art.frames) % art.frames;
  const from = Math.floor(u) % art.frames;
  return { from, to: (from + 1) % art.frames, k: EASE[art.easing](u - Math.floor(u)) };
}

/** @param {number} a @param {number} b @param {number} k */
const lerp = (a, b, k) => a + (b - a) * k;

/**
 * A shape between two key frames. Points only blend when both frames have as many points;
 * otherwise they switch half way.
 * @param {Shape} s
 * @param {Phase} phase
 * @returns {Shape}
 */
export function poseAtPhase(s, { from, to, k }) {
  const a = poseOf(s, from);
  if (k <= 0 || from === to) return a;
  const b = poseOf(s, to);
  if (a === b) return a;
  const turn = ((((b.rotation - a.rotation) % 360) + 540) % 360) - 180; // the short way round
  const blend = a.points.length === b.points.length;
  return {
    ...a,
    x: lerp(a.x, b.x, k),
    y: lerp(a.y, b.y, k),
    offsetX: lerp(a.offsetX, b.offsetX, k),
    offsetY: lerp(a.offsetY, b.offsetY, k),
    w: lerp(a.w, b.w, k),
    h: lerp(a.h, b.h, k),
    rotation: a.rotation + turn * k,
    points: blend ? a.points.map(([x, y], i) => [lerp(x, b.points[i][0], k), lerp(y, b.points[i][1], k)]) : k < 0.5 ? a.points : b.points
  };
}

/**
 * Where a point of the art lands when the art is drawn at a place.
 * @param {Art} art
 * @param {{x: number, y: number}} p A point in art units.
 * @param {{x?: number, y?: number, angle?: number, size?: number, pivot?: {x: number, y: number}}} place
 *   x, y: where the pivot goes; angle: the facing; size: the object's radius there; pivot: the art
 *   point placed at x, y (the art's center by default).
 */
export function artToWorld(art, p, { x = 0, y = 0, angle = 0, size = art.radius, pivot = { x: 0, y: 0 } } = {}) {
  const k = size / art.radius;
  const dx = (p.x - pivot.x) * k;
  const dy = (p.y - pivot.y) * k;
  return { x: x + dx * Math.cos(angle) - dy * Math.sin(angle), y: y + dx * Math.sin(angle) + dy * Math.cos(angle) };
}

/**
 * A point in the shape's own frame (centered on it, offset included, unrotated).
 * @param {Pick<Shape, 'x' | 'y' | 'offsetX' | 'offsetY' | 'rotation'>} s
 * @param {number} px
 * @param {number} py
 */
export function toLocal(s, px, py) {
  const a = -s.rotation * DEG;
  const dx = px - s.x;
  const dy = py - s.y;
  return { x: dx * Math.cos(a) - dy * Math.sin(a) - s.offsetX, y: dx * Math.sin(a) + dy * Math.cos(a) - s.offsetY };
}

/**
 * A point of the shape's own frame back in art units.
 * @param {Pick<Shape, 'x' | 'y' | 'offsetX' | 'offsetY' | 'rotation'>} s
 * @param {number} lx
 * @param {number} ly
 */
export function toArt(s, lx, ly) {
  const a = s.rotation * DEG;
  const x = lx + s.offsetX;
  const y = ly + s.offsetY;
  return { x: s.x + x * Math.cos(a) - y * Math.sin(a), y: s.y + x * Math.sin(a) + y * Math.cos(a) };
}

/** How far the shape reaches from its center, in its own frame. @param {Shape} s */
export function extent(s) {
  if (POINT_TYPES.includes(s.type)) return Math.max(1, ...s.points.map(([x, y]) => Math.hypot(x, y)));
  return s.type === 'rect' ? Math.hypot(s.w, s.h) / 2 : Math.max(s.w, s.h) / 2;
}

/**
 * The closest segment of a polyline to a point.
 * @param {number[][]} pts
 * @param {{x: number, y: number}} p
 * @param {boolean} closed Also check the segment from the last point back to the first.
 * @returns {{index: number, distance: number}} index: the segment from pts[index] to the next point.
 */
export function nearestSegment(pts, p, closed) {
  let best = { index: 0, distance: Infinity };
  const count = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < count; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % pts.length];
    const len2 = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - ax) * (bx - ax) + (p.y - ay) * (by - ay)) / len2)) : 0;
    const d = Math.hypot(p.x - (ax + t * (bx - ax)), p.y - (ay + t * (by - ay)));
    if (d < best.distance) best = { index: i, distance: d };
  }
  return best;
}

/** Even-odd point in polygon. @param {number[][]} pts @param {{x: number, y: number}} p */
function insidePolygon(pts, p) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Whether a point (art units) touches the shape, outline included.
 * @param {Shape} s
 * @param {number} px
 * @param {number} py
 * @param {number} [tolerance] Extra reach, in art units.
 */
export function hitShape(s, px, py, tolerance = 0) {
  const p = toLocal(s, px, py);
  const pad = tolerance + (s.stroke ? s.lineWidth / 2 : 0);
  if (s.type === 'circle' || s.type === 'ellipse') return (p.x / (s.w / 2 + pad)) ** 2 + (p.y / (s.h / 2 + pad)) ** 2 <= 1;
  if (s.type === 'rect') return Math.abs(p.x) <= s.w / 2 + pad && Math.abs(p.y) <= s.h / 2 + pad;
  if (s.type === 'polygon') return insidePolygon(s.points, p) || nearestSegment(s.points, p, true).distance <= pad;
  return nearestSegment(s.points, p, false).distance <= Math.max(pad, s.lineWidth / 2 + tolerance);
}

/**
 * The index of the topmost shape under a point in a frame, or -1.
 * @param {Art} art
 * @param {number} px
 * @param {number} py
 * @param {number} [tolerance]
 * @param {number} [frame]
 */
export function topShapeAt(art, px, py, tolerance = 0, frame = 0) {
  for (let i = art.shapes.length - 1; i >= 0; i--) if (hitShape(poseOf(art.shapes[i], frame), px, py, tolerance)) return i;
  return -1;
}
