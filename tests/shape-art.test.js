// Shape art: the saved format (checks, defaults, file layout), geometry, key frame interpolation,
// drawing, the crab drawn from it, and the shape editor's editing rules (tools/shape-editor/edit.js).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  artToWorld,
  createShape,
  formatArt,
  hitShape,
  isArtName,
  normalizeArt,
  normalizeShape,
  phaseAt,
  poseAtPhase,
  poseOf,
  silhouette,
  tintShade,
  tintValue,
  toArt,
  toLocal,
  topShapeAt
} from '../source/src/core/shape-art.js';
import { drawArt, resolveColor } from '../source/src/core/shape-art-draw.js';
import { CRAB_ART, drawCrabArt } from '../source/src/scenes/crab-art.js';
import {
  MIXED,
  commonValue,
  convertShape,
  copyFrame,
  duplicateShape,
  groupBox,
  groupTurn,
  reorderShapes,
  toggleIndex,
  turnAround,
  setAnimated,
  dragHandle,
  geometryAt,
  handlesOf,
  insertPoint,
  mirrorCopy,
  moveShape,
  removeFrame,
  removePoint,
  setFrameCount,
  setGeometry,
  shapeFromBox,
  shapeFromPoints
} from '../tools/shape-editor/edit.js';

/** A canvas context that records every call (and the fill and stroke colors used). */
function fakeContext() {
  /** @type {string[]} */
  const calls = [];
  /** @type {string[]} */
  const paints = [];
  const ctx = new Proxy(
    { globalAlpha: 1 },
    {
      get(target, key) {
        if (key in target) return /** @type {any} */ (target)[key];
        return (/** @type {any[]} */ ...args) => {
          calls.push(String(key));
          if (key === 'fill') paints.push(`fill ${/** @type {any} */ (target).fillStyle}`);
          if (key === 'stroke') paints.push(`stroke ${/** @type {any} */ (target).strokeStyle}`);
          return args;
        };
      },
      set(target, key, value) {
        /** @type {any} */ (target)[key] = value;
        return true;
      }
    }
  );
  return { ctx: /** @type {any} */ (ctx), calls, paints };
}

const close = (/** @type {number} */ a, /** @type {number} */ b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≈ ${b}`);

test('shape art: missing fields get defaults; a circle keeps h = w; lines have no fill', () => {
  const art = normalizeArt({ name: 'rock', shapes: [{ type: 'circle', w: 10, h: 99 }, { type: 'line', fill: '#ff0000' }] });
  assert.equal(art.radius, 40);
  assert.equal(art.frames, 1);
  assert.equal(art.easing, 'smooth');
  assert.deepEqual(art.anchors, {});
  assert.equal(art.shapes[0].h, 10, 'circle');
  assert.equal(art.shapes[0].texture.kind, 'none');
  assert.equal(art.shapes[1].fill, null, 'line');
  assert.equal(art.shapes[1].points.length, 2);
});

test('shape art: bad data fails with the place and what was expected', () => {
  assert.throws(() => normalizeArt({ name: 'Bad Name' }), /name: expected/);
  assert.throws(() => normalizeArt({ name: 'a', shapes: [{ type: 'star' }] }), /shapes\[0\]\.type: expected one of/);
  assert.throws(() => normalizeArt({ name: 'a', shapes: [{ type: 'rect', fill: 'red' }] }), /shapes\[0\]\.fill: expected "#rrggbb", "tint"/);
  assert.throws(() => normalizeArt({ name: 'a', shapes: [{ type: 'polygon', points: [[0, 0], [1, 1]] }] }), /points: expected a list of 3/);
  assert.throws(() => normalizeArt({ name: 'a', frames: 0 }), /frames: expected/);
  assert.throws(() => normalizeArt({ name: 'a', easing: 'bounce' }), /easing: expected one of/);
  assert.throws(() => normalizeArt({ name: 'a', anchors: { arm: { x: 'left' } } }), /anchors\.arm\.x/);
  assert.ok(isArtName('crab-pincer-2') && !isArtName('crab_pincer') && !isArtName('-crab'));
});

test('shape art: poses follow the frame count (padded with null, cut when too many)', () => {
  const art = normalizeArt({ name: 'a', frames: 3, shapes: [{ type: 'rect', x: 1, poses: [{ x: 5 }] }] });
  const [s] = art.shapes;
  assert.equal(s.poses.length, 2);
  assert.equal(s.poses[0]?.x, 5);
  assert.equal(s.poses[0]?.w, s.w, 'missing pose fields keep the base value');
  assert.equal(s.poses[1], null);
  assert.equal(poseOf(s, 2).x, 1, 'a null pose shows the base drawing');
  assert.equal(normalizeShape(s, 'shape', 1).poses.length, 0);
});

test('shape art: the saved file reads back the same, one shape per line', () => {
  const art = normalizeArt({ name: 'a', frames: 2, anchors: { grip: { x: 1, y: 2 } }, shapes: [{ type: 'circle' }, { type: 'line' }] });
  const text = formatArt(art);
  assert.deepEqual(normalizeArt(JSON.parse(text)), art);
  assert.equal(text.split('\n').filter((l) => l.trim().startsWith('{"type"')).length, 2);
  assert.deepEqual(normalizeArt(JSON.parse(formatArt(normalizeArt({ name: 'empty' })))).shapes, []);
});

test('shape art: the crab design in assets is valid', () => {
  // Only the format: which parts it has is up to the artist (missing ones are simply not drawn).
  const art = normalizeArt(JSON.parse(readFileSync(new URL('../source/assets/art/crab.json', import.meta.url), 'utf8')));
  assert.equal(art.name, 'crab');
});

test('shape art: hit tests follow rotation, outlines and lines', () => {
  const box = normalizeShape({ type: 'rect', w: 20, h: 4, rotation: 90, stroke: null });
  assert.ok(hitShape(box, 0, 9), 'rotated: tall now');
  assert.ok(!hitShape(box, 9, 0));
  const ring = normalizeShape({ type: 'circle', w: 10, lineWidth: 4 });
  assert.ok(hitShape(ring, 6.5, 0), 'the outline counts');
  const line = normalizeShape({ type: 'line', points: [[0, 0], [10, 0]], lineWidth: 2 });
  assert.ok(hitShape(line, 5, 0.8) && !hitShape(line, 5, 3));
  const tri = normalizeShape({ type: 'polygon', points: [[0, 0], [10, 0], [0, 10]], stroke: null });
  assert.ok(hitShape(tri, 2, 2) && !hitShape(tri, 8, 8));
  const art = normalizeArt({ name: 'a', shapes: [{ type: 'circle', w: 20 }, { type: 'circle', w: 4 }] });
  assert.equal(topShapeAt(art, 0, 0), 1, 'the top one wins');
  assert.equal(topShapeAt(art, 8, 0), 0);
  assert.equal(topShapeAt(art, 30, 0), -1);
});

test('shape art: art points land in the world with facing, size and pivot', () => {
  const art = normalizeArt({ name: 'a', radius: 40 });
  const p = artToWorld(art, { x: 40, y: 0 }, { x: 100, y: 50, angle: Math.PI / 2, size: 10 });
  close(p.x, 100);
  close(p.y, 60);
  const q = artToWorld(art, { x: 50, y: 0 }, { x: 0, y: 0, size: 40, pivot: { x: 46, y: 0 } });
  close(q.x, 4);
});

test('shape art: the animation loops through the key frames, blended by the easing', () => {
  const base = { name: 'a', frames: 2, frameTime: 0.5, shapes: [{ type: 'rect', x: 0, rotation: 170, poses: [{ x: 10, rotation: -170 }] }] };
  const art = normalizeArt(base);
  assert.deepEqual(phaseAt(art, 0), { from: 0, to: 1, k: 0 });
  const mid = phaseAt(normalizeArt({ ...base, easing: 'linear' }), 0.25);
  assert.equal(mid.k, 0.5);
  const s = poseAtPhase(art.shapes[0], mid);
  close(s.x, 5);
  close(((s.rotation % 360) + 360) % 360, 180); // turned the short way, through 180
  assert.equal(phaseAt(art, 0.75).from, 1, 'second half: from the last frame...');
  assert.equal(phaseAt(art, 0.75).to, 0, '...back to the first');
  assert.equal(phaseAt(normalizeArt({ ...base, easing: 'step' }), 0.4).k, 0, 'step: no blend');
  assert.equal(phaseAt(art, 0.25, 2).from, 1, 'speed 2 goes twice as fast');
  assert.deepEqual(phaseAt(normalizeArt({ name: 'a' }), 3), { from: 0, to: 0, k: 0 });
});

test('shape art: points blend only when both frames have as many', () => {
  const s = normalizeShape({ type: 'line', points: [[0, 0], [10, 0]], poses: [{ points: [[0, 0], [10, 10]] }] }, 'shape', 2);
  assert.deepEqual(poseAtPhase(s, { from: 0, to: 1, k: 0.5 }).points, [[0, 0], [10, 5]]);
  const t = normalizeShape({ type: 'line', points: [[0, 0], [10, 0]], poses: [{ points: [[0, 0], [5, 5], [10, 10]] }] }, 'shape', 2);
  assert.equal(poseAtPhase(t, { from: 0, to: 1, k: 0.4 }).points.length, 2);
  assert.equal(poseAtPhase(t, { from: 0, to: 1, k: 0.6 }).points.length, 3);
});

test('shape art: drawing fills, textures (clipped) and outlines each shape; tint, hide and only', () => {
  const art = normalizeArt({
    name: 'a',
    shapes: [
      { type: 'circle', part: 'body', fill: 'tint', stroke: '#000000', texture: { kind: 'stripes', color: '#ffffff' } },
      { type: 'rect', part: 'claw', fill: '#00ff00', stroke: null }
    ]
  });
  const all = fakeContext();
  drawArt(all.ctx, art, { tint: '#123456' });
  assert.deepEqual(all.paints, ['fill #123456', 'stroke #ffffff', 'stroke #000000', 'fill #00ff00']);
  assert.ok(all.calls.includes('clip'));
  const hidden = fakeContext();
  drawArt(hidden.ctx, art, { hide: ['claw'], tint: '#123456' });
  assert.ok(!hidden.paints.includes('fill #00ff00'));
  const only = fakeContext();
  drawArt(only.ctx, art, { only: ['claw'] });
  assert.deepEqual(only.paints, ['fill #00ff00']);
  for (const kind of ['hatch', 'dots', 'checker', 'speckle', 'waves', 'scales']) {
    const f = fakeContext();
    drawArt(f.ctx, normalizeArt({ name: 'a', shapes: [{ type: 'polygon', smooth: true, texture: { kind } }] }));
    assert.ok(f.paints.length >= 2, kind);
  }
});

test('crab art: the pincer always shows (on the arm, or resting against the body without a knife)', () => {
  const art = normalizeArt({
    name: 'crab',
    anchors: { arm: { x: 20, y: 10 }, grip: { x: 50, y: 0 } },
    shapes: [
      { type: 'circle', part: CRAB_ART.heldClaw, fill: '#aa0000' },
      { type: 'circle', part: CRAB_ART.pincer, fill: '#00aa00', x: 50 }
    ]
  });
  const look = { x: 0, y: 0, r: 9, facing: 0, tint: '#ffffff', knife: { angle: 0, x1: 10, y1: 0, x2: 24, y2: 0 } };
  const bare = fakeContext();
  drawCrabArt(bare.ctx, art, { ...look, armed: false });
  assert.deepEqual(bare.paints, ['fill #00aa00', 'stroke #000000'], 'no knife: the pincer alone (fill and outline), no arm nor blade');
  const armed = fakeContext();
  const knifeArt = normalizeArt({ name: 'knife', anchors: { base: { x: 0, y: 0 }, tip: { x: 30, y: 0 } }, shapes: [{ type: 'rect', x: 15, w: 30, h: 4, fill: '#123456', stroke: null }] });
  drawCrabArt(armed.ctx, art, { ...look, armed: true, knifeArt });
  assert.deepEqual(armed.paints.filter((p) => p.startsWith('fill')), ['fill #123456', 'fill #00aa00'], 'knife: the knife design, then the pincer over it, never the held claw');
  assert.ok(armed.paints.includes('stroke #ffffff'), 'the arm in the crab color');
});

test('shape art: tint colors can be darker or lighter than the object color', () => {
  assert.equal(tintShade('tint'), 0);
  assert.equal(tintShade('tint:-0.4'), -0.4);
  assert.equal(tintShade('#ff0000'), null);
  assert.equal(tintShade(null), null);
  assert.equal(tintValue(0), 'tint');
  assert.equal(tintValue(-0.456), 'tint:-0.46');
  assert.equal(tintValue(-3), 'tint:-1', 'clamped');
  const art = normalizeArt({ name: 'a', shapes: [{ type: 'line', stroke: 'tint:-0.5' }, { type: 'rect', fill: 'tint:0', texture: { color: 'tint:0.25' } }] });
  assert.equal(art.shapes[0].stroke, 'tint:-0.5');
  assert.equal(art.shapes[1].fill, 'tint', 'a zero shade is plain tint');
  assert.throws(() => normalizeArt({ name: 'a', shapes: [{ type: 'rect', fill: 'tint:-2' }] }), /fill: expected/);
  assert.equal(resolveColor('tint:-0.5', '#ff0000'), '#800000', 'red, half way to black');
  assert.equal(resolveColor('tint:1', '#ff0000'), '#ffffff');
  assert.equal(resolveColor('tint', '#ff0000'), '#ff0000');
  assert.equal(resolveColor('#123456', '#ff0000'), '#123456');
  const f = fakeContext();
  drawArt(f.ctx, art, { tint: '#ff0000' });
  assert.equal(f.paints[0], 'stroke #800000', 'the dark red leg');
});

test('shape editor: handles resize, rotate and move points', () => {
  const g = createShape('ellipse');
  const [size, rotate] = handlesOf(g, 1);
  assert.equal(size.kind, 'size');
  close(size.x, 20);
  dragHandle(g, size, 30, 5, { snap: 1 });
  assert.deepEqual([g.w, g.h], [60, 10]);
  dragHandle(g, size, 30, 5, { even: true });
  assert.equal(g.w, g.h, 'Shift: square');
  dragHandle(g, rotate, 10, 0);
  assert.equal(g.rotation, 90);
  dragHandle(g, rotate, 10, 1, { even: true });
  assert.equal(g.rotation, 90, 'Shift: 15 degree steps');
  const poly = createShape('polygon');
  const point = handlesOf(poly, 1).find((h) => h.kind === 'point' && h.index === 2);
  dragHandle(poly, /** @type {any} */ (point), 3.4, -20.2, { snap: 1 });
  assert.deepEqual(poly.points[2], [3, -20]);
});

test('shape editor: mirror copy flips across the facing line in every frame and swaps left/right', () => {
  const s = normalizeShape({ type: 'polygon', name: 'claw left', part: 'claw-left', y: -10, rotation: 30, points: [[0, -1], [5, -5], [1, 1]], poses: [{ y: -12 }] }, 'shape', 2);
  const m = mirrorCopy(s, 2);
  assert.equal(m.part, 'claw-right');
  assert.equal(m.name, 'claw right');
  assert.equal(m.y, 10);
  assert.equal(m.rotation, -30);
  assert.deepEqual(m.points[1], [5, 5]);
  assert.equal(m.poses[0]?.y, 12);
});

test('shape editor: points are added on the nearest side and kept above the minimum', () => {
  const g = normalizeShape({ type: 'polygon', points: [[0, 0], [10, 0], [10, 10], [0, 10]] });
  assert.equal(insertPoint(g, 5, -1, 1), 1);
  assert.deepEqual(g.points[1], [5, -1]);
  const tri = createShape('polygon');
  assert.equal(removePoint(tri, 0), false, 'a polygon keeps 3 points');
  assert.equal(removePoint(g, 1), true);
});

test('shape editor: boxes and point lists become shapes centered on what was drawn', () => {
  const box = shapeFromBox('rect', { x: 0, y: 0 }, { x: 20, y: 10 }, 1, 1);
  assert.deepEqual([box.x, box.y, box.w, box.h], [10, 5, 20, 10]);
  const click = shapeFromBox('circle', { x: 3, y: 4 }, { x: 3, y: 4 }, 1, 1);
  assert.deepEqual([click.x, click.y, click.w], [3, 4, 30], 'a click drops the default size');
  const line = shapeFromPoints('line', [{ x: 0, y: 0 }, { x: 10, y: 4 }], 1, 2);
  assert.deepEqual([line.x, line.y, line.points], [5, 2, [[-5, -2], [5, 2]]]);
  assert.equal(line.poses.length, 1);
});

test('shape editor: frames pose geometry; each frame of an animated shape moves alone (Alt: all)', () => {
  const art = normalizeArt({ name: 'a', shapes: [{ type: 'rect', x: 0 }] });
  const [s] = art.shapes;
  setFrameCount(art, 3);
  assert.equal(art.frames, 3);
  assert.deepEqual(s.poses, [null, null]);
  const g = geometryAt(s, 1);
  g.x = 7;
  setGeometry(s, 1, g);
  assert.equal(s.x, 0, 'frame 1 untouched');
  assert.equal(poseOf(s, 1).x, 7);
  // Bug: moving a leg in frame 1 also moved it in the other frames.
  moveShape(s, 0, 1, 0);
  assert.deepEqual([s.x, poseOf(s, 1).x, poseOf(s, 2).x], [1, 7, 0], 'frame 1 moves alone, frame 3 keeps the old base');
  moveShape(s, 1, 1, 0);
  assert.deepEqual([s.x, poseOf(s, 1).x], [1, 8], 'a later frame moves alone');
  moveShape(s, 0, 1, 0, true);
  assert.deepEqual([s.x, poseOf(s, 1).x, poseOf(s, 2).x], [2, 9, 1], 'Alt: every frame');
  copyFrame(art, 1, 2);
  assert.equal(poseOf(s, 2).x, 9);
  setFrameCount(art, 4);
  assert.equal(poseOf(s, 3).x, 9, 'a new frame copies the last one');
  removeFrame(art, 0);
  assert.equal(art.frames, 3);
  assert.equal(s.x, 9, 'removing frame 1 makes frame 2 the base');
  setFrameCount(art, 1);
  assert.deepEqual(s.poses, []);
});

test('shape editor: a still shape (no poses) changes in every frame; box shapes switch type', () => {
  const art = normalizeArt({ name: 'a', frames: 3, shapes: [{ type: 'circle', w: 20 }] });
  const [s] = art.shapes;
  const g = geometryAt(s, 0);
  g.w = 30;
  setGeometry(s, 0, g);
  assert.deepEqual(s.poses, [null, null], 'still: no poses made');
  assert.equal(poseOf(s, 2).w, 30);
  convertShape(s, 'ellipse');
  const e = geometryAt(s, 0);
  e.h = 10;
  setGeometry(s, 0, e);
  assert.deepEqual([s.type, s.w, s.h], ['ellipse', 30, 10], 'the body circle stretched in one axis');
  convertShape(s, 'circle');
  assert.equal(s.h, 30, 'back to round');
  assert.throws(() => convertShape(createShape('line'), 'circle'), /Cannot turn a line/);
});

test('shape editor: animated shapes keep every frame apart; posing a still shape animates it', () => {
  // Bug: legs with no pose of their own in frame 2 followed every edit made in frame 1.
  const art = normalizeArt({ name: 'a', frames: 3, shapes: [{ type: 'line', x: 0 }] });
  const [leg] = art.shapes;
  setAnimated(leg, true);
  moveShape(leg, 0, 5, 0);
  assert.deepEqual([poseOf(leg, 0).x, poseOf(leg, 1).x, poseOf(leg, 2).x], [5, 0, 0]);
  setAnimated(leg, false);
  assert.deepEqual(leg.poses, [null, null], 'still again: one pose for all');
  moveShape(leg, 2, 3, 0);
  assert.deepEqual([poseOf(leg, 0).x, poseOf(leg, 1).x, poseOf(leg, 2).x], [5, 5, 8], 'posing frame 3 made frame 2 its own too');
  moveShape(leg, 0, 1, 0);
  assert.equal(poseOf(leg, 1).x, 5, 'so frame 1 edits no longer leak into frame 2');
});

test('shape art: the offset follows the shape\'s own axes: drawing, clicks and handles agree', () => {
  const s = normalizeShape({ type: 'rect', x: 5, y: 0, offsetX: 40, w: 10, h: 4, rotation: 90, fill: '#ffffff', stroke: null });
  const center = toArt(s, 0, 0);
  close(center.x, 5);
  close(center.y, 40);
  const back = toLocal(s, center.x, center.y);
  close(back.x, 0);
  close(back.y, 0);
  assert.ok(hitShape(s, 5, 40) && !hitShape(s, 5, 0), 'touched where it is drawn, not at its x, y');
  const f = fakeContext();
  /** @type {any[]} */
  const ops = [];
  for (const op of ['translate', 'rotate']) f.ctx[op] = (/** @type {number[]} */ ...args) => ops.push([op, ...args]);
  drawArt(f.ctx, normalizeArt({ name: 'a', shapes: [s] }));
  assert.deepEqual(ops.slice(2), [['translate', 5, 0], ['rotate', Math.PI / 2], ['translate', 40, 0]]);
  assert.deepEqual([normalizeShape({ type: 'circle' }).offsetX, normalizeShape({ type: 'circle' }).offsetY], [0, 0], 'old files: none');
});

test('shape art: the offset is posed per frame and blends; mirrored and turned shapes keep it', () => {
  const s = normalizeShape({ type: 'circle', offsetX: 10, offsetY: 4, poses: [{ offsetX: 20 }] }, 'shape', 2);
  const mid = poseAtPhase(s, { from: 0, to: 1, k: 0.5 });
  assert.deepEqual([mid.offsetX, mid.offsetY], [15, 4]);
  const g = geometryAt(s, 1);
  g.offsetX = 30;
  setGeometry(s, 1, g);
  assert.deepEqual([s.offsetX, poseOf(s, 1).offsetX], [10, 30]);
  // The mirrored center is the center mirrored, whatever the rotation.
  const tilted = normalizeShape({ type: 'rect', x: 3, y: 7, offsetX: 10, offsetY: 4, rotation: 30 });
  const [a, b] = [toArt(tilted, 0, 0), toArt(mirrorCopy(tilted, 1), 0, 0)];
  close(a.x, b.x);
  close(a.y, -b.y);
  const turned = toArt(turnAround(tilted, { x: 3, y: 7 }, 90), 0, 0);
  close(turned.x - 3, -(a.y - 7));
  close(turned.y - 7, a.x - 3);
});

test('shape editor: the rotate handle stays straight above the point an offset shape turns around', () => {
  for (const offsetY of [-50, 0, 50]) {
    const g = createShape('rect');
    Object.assign(g, { x: 2, y: 3, offsetX: 25, offsetY });
    const rotate = /** @type {any} */ (handlesOf(g, 1).find((h) => h.kind === 'rotate'));
    close(rotate.x, 2);
    assert.ok(rotate.y < 3 && rotate.y < 3 + offsetY - g.h / 2);
    dragHandle(g, rotate, rotate.x, rotate.y);
    assert.equal(g.rotation, 0, 'grabbing it does not turn the shape');
  }
});

test('shape editor: a group turns around the middle of its box, each shape turning as much', () => {
  const a = normalizeShape({ type: 'rect', x: 0, y: 0, w: 10, h: 10, rotation: 170 });
  const b = normalizeShape({ type: 'line', x: 20, y: 0, points: [[-5, -5], [5, 5]] });
  const box = groupBox([normalizeShape({ ...a, rotation: 0 }), b]);
  assert.deepEqual(box, { x: 10, y: 0, w: 30, h: 10 });
  const turned = [a, b].map((s) => turnAround(s, box, 90));
  assert.deepEqual(turned.map((g) => [g.x, g.y, g.rotation]), [[10, -10, -100], [10, 10, 90]]);
  assert.deepEqual([a.x, a.rotation], [0, 170], 'the original is untouched');
  const wide = groupBox([normalizeShape({ type: 'rect', w: 20, h: 4, rotation: 90 })]);
  close(wide.w, 4);
  close(wide.h, 20);
  assert.equal(groupTurn(box, 100, 0), 90, 'handle dragged from the top to the right');
  assert.equal(groupTurn(box, 100, 5, true), 90, 'Shift: 15 degree steps');
});

test('shape editor: a group moves in the drawing order together and stops at the ends', () => {
  const shapes = ['a', 'b', 'c', 'd'].map((name) => normalizeShape({ type: 'circle', name }));
  const order = () => shapes.map((s) => s.name).join('');
  assert.deepEqual(reorderShapes(shapes, [0, 1], 1), [1, 2]);
  assert.equal(order(), 'cabd');
  assert.deepEqual(reorderShapes(shapes, [1, 2], 1), [2, 3]);
  assert.deepEqual(reorderShapes(shapes, [2, 3], 1), [2, 3], 'at the top: nothing moves');
  assert.equal(order(), 'cdab');
  assert.deepEqual(reorderShapes(shapes, [0, 2], -1), [0, 1]);
  assert.equal(order(), 'cadb');
});

test('shape editor: Ctrl+click toggles; shared values show, different ones are mixed; duplicates move in every frame', () => {
  assert.deepEqual(toggleIndex([1, 4], 2), [1, 2, 4]);
  assert.deepEqual(toggleIndex([1, 2, 4], 2), [1, 4]);
  assert.equal(commonValue([3, 3]), 3);
  assert.equal(commonValue([null, null]), null);
  assert.equal(commonValue(['#ffffff', null]), MIXED);
  const s = normalizeShape({ type: 'rect', x: 1, poses: [{ x: 5 }, null] }, 'shape', 3);
  const copy = duplicateShape(s, 6);
  assert.deepEqual([copy.x, copy.poses[0]?.x, copy.poses[1]], [7, 11, null]);
  assert.deepEqual([s.x, s.poses[0]?.x], [1, 5]);
});

test('crab art: the arm part is stretched from the arm anchor to the wrist, with its own look', () => {
  const art = normalizeArt({
    name: 'crab',
    radius: 9,
    anchors: { arm: { x: 0, y: 0 }, wrist: { x: 0, y: 0 } },
    shapes: [{ type: 'rect', part: CRAB_ART.armPart, w: 5, h: 3, fill: '#0000aa', stroke: null, texture: { kind: 'stripes', color: '#ffffff' } }]
  });
  const look = { x: 0, y: 0, r: 9, facing: 0, tint: '#ffffff', knife: { angle: 0, x1: 30, y1: 0, x2: 44, y2: 0 }, armed: true };
  const f = fakeContext();
  drawCrabArt(f.ctx, art, look);
  assert.deepEqual(f.paints.slice(0, 2), ['fill #0000aa', 'stroke #ffffff'], 'the arm box and its texture, once');
  assert.ok(f.calls.includes('rotate') && f.calls.includes('clip'));
  const bare = fakeContext();
  drawCrabArt(bare.ctx, art, { ...look, armed: false });
  assert.deepEqual(bare.paints, [], 'no knife: no arm');
});

test('shape editor: the attack preview plays the game rules: stab out and back, slash sweep, spin, repeat', async () => {
  const { createAttackPreview, lookOf, startMove, stepAttackPreview } = await import('../tools/shape-editor/attack-preview.js');
  const { ATTACKS, CRAB } = await import('../source/src/config.js');
  const dt = 1 / 120;
  const reachOf = (/** @type {any} */ look) => Math.hypot(look.knife.x1, look.knife.y1);
  const p = createAttackPreview();
  stepAttackPreview(p, 0, dt);
  const rest = reachOf(lookOf(p, CRAB.radius));
  startMove(p, 'stab');
  let far = 0;
  for (let t = 0; t < ATTACKS.stab.duration * 2; t += dt) {
    stepAttackPreview(p, 0, dt);
    far = Math.max(far, reachOf(lookOf(p, CRAB.radius)));
  }
  assert.ok(far > rest * 3, 'the stab pushes the knife far out');
  assert.equal(p.move, null, 'then it is over');
  close(reachOf(lookOf(p, CRAB.radius)), rest);

  startMove(p, 'slash');
  const angles = [];
  for (let t = 0; t < ATTACKS.slash.duration; t += dt) {
    stepAttackPreview(p, 0, dt);
    angles.push(lookOf(p, CRAB.radius).knife.angle);
  }
  assert.ok(Math.max(...angles) - Math.min(...angles) > ATTACKS.slash.arc * 0.8, 'the slash sweeps its cone');

  startMove(p, 'spin');
  const facings = new Set();
  for (let i = 0; i < 20; i++) {
    stepAttackPreview(p, 0, dt);
    facings.add(Math.round(lookOf(p, CRAB.radius).facing * 10));
  }
  assert.ok(facings.size > 5, 'the spin turns the crab');

  const q = createAttackPreview();
  startMove(q, 'stab');
  let starts = 0;
  for (let t = 0; t < 3; t += dt) {
    const before = q.crab.attack;
    stepAttackPreview(q, 0, dt, true);
    if (!before && q.crab.attack) starts++;
  }
  assert.ok(starts >= 3, `repeat keeps stabbing (${starts})`);
  assert.equal(lookOf(createAttackPreview(), CRAB.radius, 1).knife.x1 > rest, true, 'arm stretch at rest');
});

test('crab art in the match: the legs cycle while a crab moves, faster when it runs, and stop with it', async () => {
  const { legRate } = await import('../source/src/scenes/crab-art.js');
  const { createEffects } = await import('../source/src/scenes/play-render.js');
  const { CRAB } = await import('../source/src/config.js');
  assert.equal(legRate(CRAB.speed, 1), 1, 'base speed: 1x');
  assert.equal(legRate(CRAB.speed * 10, 1), CRAB.legsMaxRate, 'capped');
  assert.equal(legRate(0, 1), 0);
  const effects = createEffects();
  const crab = /** @type {any} */ ({ id: 3, x: 0, y: 0, hp: 10, maxHp: 10 });
  effects.update(0.1, [crab]);
  const still = effects.walk(3);
  crab.x += CRAB.speed * 0.1;
  effects.update(0.1, [crab]);
  const moved = effects.walk(3);
  assert.notDeepEqual(moved, still, 'moving advances the walk');
  effects.update(0.1, [crab]);
  assert.deepEqual(effects.walk(3), moved, 'standing still holds it');
});

test('crab art in the trials: each crab has its own walk clock, and without a knife the pincer rests in front', async () => {
  const { createWalkClock } = await import('../source/src/scenes/crab-art.js');
  const { CRAB } = await import('../source/src/config.js');
  const walks = createWalkClock();
  walks.step(1, 0, 0, 0.1);
  walks.step(2, 0, 0, 0.1);
  const still = walks.phase(2);
  walks.step(1, CRAB.speed * 0.1, 0, 0.1);
  walks.step(2, 0, 0, 0.1);
  assert.notDeepEqual(walks.phase(1), still, 'the moving crab walks');
  assert.deepEqual(walks.phase(2), still, 'the other one stays');
  // No knife given: the pincer is drawn just in front of the body, the way it faces.
  const art = normalizeArt({ name: 'crab', shapes: [{ type: 'circle', part: CRAB_ART.pincer, fill: '#00aa00', stroke: null }], anchors: { grip: { x: 0, y: 0 } } });
  const f = fakeContext();
  const moves = [];
  f.ctx.translate = (/** @type {number} */ x, /** @type {number} */ y) => moves.push([x, y]);
  drawCrabArt(f.ctx, art, { x: 0, y: 0, r: 9, facing: Math.PI / 2, tint: '#ffffff', armed: false });
  assert.deepEqual(f.paints, ['fill #00aa00']);
  assert.ok(moves.some(([x, y]) => Math.abs(x) < 1e-6 && y > 9), 'below the body when facing down');
});

test('prop art: every prop design loads and has its anchors; the knife stretches from base to tip', async () => {
  const { PROPS, PROP_ART, drawKnifeArt } = await import('../source/src/scenes/prop-art.js');
  for (const [name, prop] of Object.entries(PROPS)) {
    const art = PROP_ART[/** @type {keyof typeof PROP_ART} */ (name)];
    assert.ok(art.shapes.length > 0, `${name} has shapes`);
    for (const a of prop.anchors) assert.ok(art.anchors[a], `${name} has the "${a}" anchor`);
  }
  // A design 30 long (base 0, tip 30) drawn from (10, 10) to (10, 70): turned to point down, twice as big.
  const art = normalizeArt({ name: 'knife', radius: 15, anchors: { base: { x: 0, y: 0 }, tip: { x: 30, y: 0 } }, shapes: [{ type: 'rect', x: 15, w: 30, h: 4, fill: 'tint', stroke: null }] });
  const f = fakeContext();
  /** @type {any[]} */
  const ops = [];
  for (const op of ['translate', 'rotate', 'scale']) f.ctx[op] = (/** @type {number[]} */ ...args) => ops.push([op, ...args]);
  drawKnifeArt(f.ctx, { x: 10, y: 10 }, { x: 10, y: 70 }, '#ff0000', { art });
  assert.deepEqual(ops.slice(0, 3), [['translate', 10, 10], ['rotate', Math.PI / 2], ['scale', 2, 2]]);
  assert.deepEqual(f.paints, ['fill #ff0000'], 'tint shapes take the given color');
});

test('prop art: krill glow in their color or show dim; every card kind draws its picture from the designs', async () => {
  const { drawKrillArt } = await import('../source/src/scenes/prop-art.js');
  const { drawCardArt } = await import('../source/src/scenes/card-art.js');
  const { CARDS } = await import('../source/src/config.js');
  // A design of its own: the saved krill.json is the user's and changes.
  const krill = normalizeArt({ name: 'krill', shapes: [{ type: 'line', points: [[-5, 0], [5, 0]], fill: null, stroke: 'tint' }] });
  const won = fakeContext();
  drawKrillArt(won.ctx, 0, 0, 8, true, '#00ff00', krill);
  assert.deepEqual(won.paints, ['stroke #00ff00']);
  const dim = fakeContext();
  drawKrillArt(dim.ctx, 0, 0, 8, false, undefined, krill);
  assert.deepEqual(dim.paints, ['stroke #ffffff'], 'not won: plain (and see-through)');
  const { PROP_ART } = await import('../source/src/scenes/prop-art.js');
  const designOf = (/** @type {string} */ kind) => PROP_ART[/** @type {keyof typeof PROP_ART} */ (['knife', 'krill', 'claw'].find((k) => kind.endsWith(`-${k}`)) ?? kind)];
  for (const kind of Object.keys(CARDS.kinds)) {
    const f = fakeContext();
    drawCardArt(f.ctx, /** @type {any} */ ({ kind, count: 2 }), CARDS.artWidth, CARDS.artHeight);
    assert.ok(f.paints.length > 0, `${kind} draws something`);
    // The card color shows as it is wherever the (user-made) design has plain tint shapes.
    const tinted = designOf(kind).shapes.some((sh) => sh.fill === 'tint' || sh.stroke === 'tint');
    if (tinted) assert.ok(f.paints.some((p) => p.endsWith(CARDS.kinds[/** @type {keyof typeof CARDS.kinds} */ (kind)].color)), `${kind} uses its color`);
  }
});

test('card art: the halo goes once around the whole picture, not around each shape', async () => {
  // Bug: every chain link glowed by itself, so its halo covered the link drawn before it.
  const { drawCardArt } = await import('../source/src/scenes/card-art.js');
  const { CARDS } = await import('../source/src/config.js');
  for (const kind of /** @type {const} */ (['chains', 'rotten-krill', 'red-knife'])) {
    const f = fakeContext();
    /** @type {unknown[]} */
    const glowing = [];
    for (const op of ['fill', 'stroke']) f.ctx[op] = () => glowing.push(f.ctx.shadowBlur);
    drawCardArt(f.ctx, { kind, count: CARDS.kinds[kind].min }, CARDS.artWidth, CARDS.artHeight);
    assert.ok(glowing.length > 0 && glowing.every((blur) => typeof blur !== 'number' || blur === 0), `${kind}: no shape glows by itself`);
    assert.equal(f.calls.filter((c) => c === 'drawImage').length, 1, `${kind}: one halo`);
  }
});

test('card art: several items sit like the dots of a die, for every number a card can have', async () => {
  const { dieSpots } = await import('../source/src/scenes/card-art.js');
  const { CARDS } = await import('../source/src/config.js');
  for (const { min, max } of Object.values(CARDS.kinds)) for (let n = min; n <= max; n++) assert.equal(dieSpots(n).length, n);
  assert.deepEqual(dieSpots(1), [[0, 0]]);
  assert.deepEqual(dieSpots(5).filter(([x, y]) => x && y).length, 4, 'four corners and the middle');
  assert.throws(() => dieSpots(9), /no die face/);
});

test('prop art: the heal krill and fury claw on the arena floor are the krill and claw designs, in their colors', async () => {
  const { createWorld } = await import('../source/src/systems/world.js');
  const { createEffects, drawWorld } = await import('../source/src/scenes/play-render.js');
  const { PICKUPS } = await import('../source/src/config.js');
  const world = createWorld([{ id: 'p0', name: 'P0', color: '#ff0000', bot: false }]);
  world.pickups.items.push({ id: 1, kind: 'heal', x: 0, y: 0, r: PICKUPS.radius }, { id: 2, kind: 'fury', x: 20, y: 0, r: PICKUPS.radius });
  const { PROP_ART } = await import('../source/src/scenes/prop-art.js');
  const f = fakeContext();
  drawWorld(f.ctx, world, createEffects(), 0);
  // Each pickup color shows as it is wherever the (user-made) design has plain tint shapes.
  for (const [kind, art] of /** @type {const} */ ([['heal', PROP_ART.krill], ['fury', PROP_ART.claw]])) {
    const tinted = art.shapes.some((sh) => sh.fill === 'tint' || sh.stroke === 'tint');
    if (tinted) assert.ok(f.paints.some((p) => p.endsWith(PICKUPS[kind].color)), `${kind}: its design in its color`);
  }
  assert.ok(f.paints.length > 0);
});

test('prop art: a chained crab in combat wears the chain ring design, at its body size, only while chained', async () => {
  const { createWorld } = await import('../source/src/systems/world.js');
  const { createEffects, drawWorld } = await import('../source/src/scenes/play-render.js');
  const { drawChainRingArt } = await import('../source/src/scenes/prop-art.js');
  const { CARDS, CRAB } = await import('../source/src/config.js');
  const world = createWorld([{ id: 'p0', name: 'P0', color: '#ff0000', bot: false }]);
  const paintsWith = (/** @type {number} */ chains) => {
    world.crabs[0].chains = chains;
    const f = fakeContext();
    drawWorld(f.ctx, world, createEffects(), 0);
    return f.paints;
  };
  const own = fakeContext();
  drawChainRingArt(own.ctx, 0, 0, CRAB.radius, 0);
  assert.ok(own.paints.length > 0);
  assert.equal(paintsWith(1).length - paintsWith(0).length, own.paints.length);
  // A design of its own (the saved one is the user's and changes): size, color and animation.
  const art = normalizeArt({ name: 'chain-ring', radius: 36, easing: 'step', shapes: [{ type: 'rect', x: 44, fill: 'tint', stroke: null }] });
  setFrameCount(art, 2);
  setAnimated(art.shapes[0], true);
  moveShape(art.shapes[0], 1, 6, 0);
  const f = fakeContext();
  /** @type {number[][]} */
  const scales = [];
  /** @type {number[][]} */
  const moves = [];
  f.ctx.scale = (/** @type {number[]} */ ...args) => scales.push(args);
  f.ctx.translate = (/** @type {number[]} */ ...args) => moves.push(args);
  drawChainRingArt(f.ctx, 0, 0, 9, 0, { art });
  drawChainRingArt(f.ctx, 0, 0, 9, art.frameTime * 1.5, { art });
  assert.deepEqual(scales[0], [0.25, 0.25], 'the design radius is the crab body');
  assert.deepEqual(f.paints[0], `fill ${CARDS.kinds.chains.color}`);
  assert.deepEqual([moves[1], moves[3]], [[44, 0], [50, 0]], 'key frames play over time');
});

test('prop art: a crab with the target card has a target over it in combat', async () => {
  const { createWorld } = await import('../source/src/systems/world.js');
  const { applyCard, endRoundCards } = await import('../source/src/systems/cards.js');
  const { createEffects, drawWorld } = await import('../source/src/scenes/play-render.js');
  const { PROP_ART, drawMarkArt } = await import('../source/src/scenes/prop-art.js');
  const world = createWorld([{ id: 'p0', name: 'P0', color: '#ff0000', bot: false }]);
  const paints = () => {
    const f = fakeContext();
    drawWorld(f.ctx, world, createEffects(), 0);
    return f.paints.length;
  };
  const plain = paints();
  applyCard(world.crabs[0], { kind: 'target', count: 1 });
  const own = fakeContext();
  drawMarkArt(own.ctx, PROP_ART.target, 0, 0, 7, '#ffffff');
  assert.equal(paints() - plain, own.paints.length);
  endRoundCards(world.crabs[0]);
  assert.equal(paints(), plain, 'gone with the round');
});

test('shape art: the fill and the outline have their own opacity; an older design has one for both', () => {
  const [both, own] = normalizeArt({ name: 'glass', shapes: [{ type: 'circle', opacity: 0.4 }, { type: 'circle', fillOpacity: 0.25 }] }).shapes;
  assert.deepEqual([both.fillOpacity, both.strokeOpacity, 'opacity' in both], [0.4, 0.4, false]);
  assert.deepEqual([own.fillOpacity, own.strokeOpacity], [0.25, 1]);
  assert.throws(() => normalizeShape({ type: 'circle', strokeOpacity: 2 }), /shape\.strokeOpacity: expected a number from 0 to 1/);
  const f = fakeContext();
  /** @type {[string, number][]} */
  const alphas = [];
  for (const op of ['fill', 'stroke']) f.ctx[op] = () => alphas.push([op, f.ctx.globalAlpha]);
  f.ctx.globalAlpha = 0.5; // the whole drawing already see-through
  drawArt(f.ctx, normalizeArt({ name: 'glass', shapes: [{ type: 'circle', fillOpacity: 0.2, strokeOpacity: 0.8 }] }));
  assert.deepEqual(alphas, [['fill', 0.1], ['stroke', 0.4]]);
});

test('shape art: the edge around a picture leaves out only what is see-through', () => {
  const art = normalizeArt({ name: 'mix', shapes: [{ type: 'circle', fillOpacity: 0.5, lineWidth: 2 }, { type: 'circle', strokeOpacity: 0.5, lineWidth: 2 }, { type: 'circle', opacity: 0.5 }] });
  assert.deepEqual(silhouette(art, 1, '#123456').shapes.map((s) => [s.fill, s.stroke, s.strokeOpacity, s.lineWidth]), [[null, '#123456', 1, 4], ['#123456', '#123456', 1, 2]]);
});

test('prop art: the edge of a mark goes around the whole picture: all of it is under every piece', async () => {
  const { drawMarkArt } = await import('../source/src/scenes/prop-art.js');
  const { MARKS } = await import('../source/src/config.js');
  const line = { type: 'line', points: [[-5, 0], [5, 0]], stroke: 'tint', lineWidth: 3 };
  const art = normalizeArt({ name: 'mark', radius: 16, shapes: [{ type: 'circle', fill: '#111111', stroke: null, opacity: 0.5 }, line, { ...line, rotation: 90 }] });
  const f = fakeContext();
  drawMarkArt(f.ctx, art, 0, 0, 8, '#00ff00');
  const edge = `stroke ${MARKS.edge.color}`;
  assert.deepEqual(f.paints, [edge, edge, 'fill #111111', 'stroke #00ff00', 'stroke #00ff00'], 'no edge on the see-through piece');
  const [grown] = silhouette(art, 1, '#000000').shapes;
  assert.equal(grown.lineWidth, 5, 'one more on each side');
});

test('play: the anchor card draws a glowing anchor over the crab; with the bubble card both show', async () => {
  const { createWorld } = await import('../source/src/systems/world.js');
  const { applyCard } = await import('../source/src/systems/cards.js');
  const { createEffects, drawWorld } = await import('../source/src/scenes/play-render.js');
  const { drawBubbleArt } = await import('../source/src/scenes/prop-art.js');
  const { MARKS } = await import('../source/src/config.js');
  const world = createWorld([{ id: 'p0', name: 'P0', color: '#ff0000', bot: false }]);
  const none = fakeContext();
  drawWorld(none.ctx, world, createEffects(), 0);
  applyCard(world.crabs[0], { kind: 'bubble', count: 1 });
  const alone = fakeContext();
  drawWorld(alone.ctx, world, createEffects(), 0);
  const own = fakeContext();
  drawBubbleArt(own.ctx, 0, 0, 14);
  assert.ok(own.paints.length > 0);
  assert.equal(alone.paints.length - none.paints.length, own.paints.length, 'the bubble is the design of its card');
  applyCard(world.crabs[0], { kind: 'anchor', count: 1 });
  const f = fakeContext();
  drawWorld(f.ctx, world, createEffects(), 0);
  const bubble = f.paints.lastIndexOf(own.paints[own.paints.length - 1]);
  world.crabs[0].shield = 0.2; // a slash hit on top of the card
  const both = fakeContext();
  drawWorld(both.ctx, world, createEffects(), 0);
  assert.deepEqual(both.paints, f.paints, 'the same shield: never two bubbles');
  const anchor = f.paints.lastIndexOf(`stroke ${MARKS.edge.color}`); // its edge: the colors of the design are the user's and change
  assert.ok(bubble >= 0 && anchor > bubble, 'the anchor goes on top of the bubble');
});

test('play: with both the anchor and the target cards, their pictures go like the 2 of a die, smaller, on the crab', async () => {
  const { createCrab } = await import('../source/src/entities/crab.js');
  const { applyCard, endRoundCards } = await import('../source/src/systems/cards.js');
  const { marksOf } = await import('../source/src/scenes/play-render.js');
  const { MARKS } = await import('../source/src/config.js');
  const c = createCrab({ id: 0, color: '#ff0000', x: 0, y: 0 });
  const alone = (/** @type {'anchor' | 'target'} */ kind) => [{ kind, dx: 0, dy: 0, radius: MARKS[kind].radius }];
  assert.deepEqual(marksOf(c), []);
  applyCard(c, { kind: 'target', count: 1 });
  assert.deepEqual(marksOf(c), alone('target'));
  applyCard(c, { kind: 'anchor', count: 1 });
  const [target, anchor] = marksOf(c);
  assert.deepEqual([target.kind, anchor.kind], ['target', 'anchor'], 'always in the same order');
  assert.ok(target.dx > 0 && target.dy < 0 && anchor.dx < 0 && anchor.dy > 0, 'the target top right, the anchor bottom left');
  assert.ok(anchor.radius < MARKS.anchor.radius && target.radius < MARKS.target.radius);
  assert.ok(Math.hypot(anchor.dx - target.dx, anchor.dy - target.dy) >= anchor.radius + target.radius, 'they do not cover each other');
  endRoundCards(c);
  applyCard(c, { kind: 'anchor', count: 1 });
  assert.deepEqual(marksOf(c), alone('anchor'));
});

test('aim trial: the krill at the center is golden, 20% smaller, on a red center ring', async () => {
  const { drawAim } = await import('../source/src/scenes/trials/aim-render.js');
  const { createTrial } = await import('../source/src/systems/trial.js');
  const { TRIALS } = await import('../source/src/config.js');
  const { PROP_ART } = await import('../source/src/scenes/prop-art.js');
  const trial = createTrial('aim', [{ id: 0, bot: null }], 1);
  const f = fakeContext();
  drawAim(f.ctx, trial, trial.players[0], () => '#00ff00');
  const target = TRIALS.aim.target;
  assert.equal(target.krillSize, 0.64, '20% smaller than the old 0.8');
  // Five rings, outside in: the last (center) one is the red ring color.
  const rings = f.paints.filter((p) => p.startsWith('fill ')).slice(0, 5);
  assert.equal(rings[4], 'fill #b8432f', 'the center ring is red');
  assert.equal(rings[0], 'fill #b8432f', 'the outer ring too');
  if (PROP_ART.krill.shapes.some((sh) => sh.fill === 'tint' || sh.stroke === 'tint')) {
    assert.ok(f.paints.some((p) => p.endsWith(TRIALS.gold)), 'the krill is golden');
  }
});

test('urchin art: its eyes turn to the way it moves, little by little, and small shoves do not turn it', async () => {
  const { createUrchinFacings } = await import('../source/src/scenes/urchin-art.js');
  const { ARENA } = await import('../source/src/config.js');
  const facings = createUrchinFacings();
  const u = { id: 1, x: ARENA.x + 100, y: ARENA.y };
  const near = (/** @type {number} */ angle) => assert.ok(Math.cos(facings.of(u) - angle) > 0.99, `${facings.of(u)} vs ${angle}`);
  near(Math.PI); // out of the wall, towards the center
  const go = (/** @type {number} */ dx, /** @type {number} */ dy, /** @type {number} */ steps) => {
    for (let i = 0; i < steps; i++) {
      facings.update([u], 1 / 60);
      u.x += dx;
      u.y += dy;
    }
  };
  go(0, 1, 5);
  assert.ok(Math.cos(facings.of(u) - Math.PI / 2) < 0.99, 'not at once');
  go(0, 1, 60);
  near(Math.PI / 2);
  for (let i = 0; i < 60; i++) go(i % 2 ? 0.1 : -0.1, 0, 1);
  near(Math.PI / 2);
  go(0.04, 0, 120); // as slow as on the sand
  near(0);
  // Pushed back by a slash, and just after (online, what is drawn still catches up): it keeps looking.
  const pushed = Object.assign(u, { push: /** @type {any} */ ({ dx: -12, dy: 0, time: 0.2 }) });
  go(-1, 0, 12);
  near(0);
  pushed.push = null;
  go(-0.6, 0, 4);
  near(0);
  go(0, -1, 60);
  near(-Math.PI / 2); // walking again
  facings.update([], 1 / 60);
  near(Math.atan2(ARENA.y - u.y, ARENA.x - u.x)); // gone: forgotten
});

test('urchin art: in the current trial each one looks its own way, the same for everyone', async () => {
  const { urchins } = await import('../source/src/systems/trials/current.js');
  const field = urchins(7);
  assert.equal(new Set(field.map((u) => u.facing)).size, field.length);
  assert.deepEqual(urchins(7), field);
});
