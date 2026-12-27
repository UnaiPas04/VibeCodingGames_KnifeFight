// Tests for scenes/sea-life.js: what moves in the sea behind the menus.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MENU_SEA } from '../source/src/config.js';
import { hexToHsv } from '../source/src/core/color.js';
import { bubbleAt, createSeaLife, floorHeight, rayLight, shoalAt, weedLine } from '../source/src/scenes/sea-life.js';

const WIDTH = 640;
const life = createSeaLife();
/** Moments over several minutes. */
const TIMES = Array.from({ length: 600 }, (_, i) => i * 0.37);

test('sea: the same seed gives the same scene, with everything the config asks for', () => {
  assert.deepEqual(createSeaLife(3), createSeaLife(3));
  assert.notDeepEqual(createSeaLife(3), createSeaLife(4));
  assert.equal(life.bubbles.length, MENU_SEA.bubbles.count);
  assert.equal(life.rays.length, MENU_SEA.rays.count);
  assert.deepEqual(life.floors.map((f) => f.weeds.length), MENU_SEA.floors.map((f) => f.weeds));
});

test('sea: bubbles only go up, and start again out of view', () => {
  for (const b of life.bubbles) {
    let last = bubbleAt(b, 0, WIDTH).y;
    for (const t of TIMES.slice(1)) {
      const { y } = bubbleAt(b, t, WIDTH);
      if (y > last) assert.ok(last < b.r * 2 + 15 && y > MENU_SEA.height - 40, `jumped from ${last} to ${y}`);
      last = y;
    }
    assert.ok(bubbleAt(b, (1 - b.phase) * b.time, WIDTH).y >= MENU_SEA.height + b.r - 1e-6, 'starts under the window');
  }
});

test('sea: a shoal enters and leaves out of view, whatever the width of the window', () => {
  for (const width of [200, WIDTH, 1500]) {
    for (const shoal of life.shoals) {
      const start = (1 - shoal.start) * shoal.time; // when it starts crossing again
      const [before, after] = [start - 1e-3, start + 1e-3].map((t) => shoalAt(shoal, t, width));
      for (const k of [...before, ...after]) assert.ok(k.x + k.r <= 0 || k.x - k.r >= width, `krill in view at ${k.x} of ${width}`);
      const middle = shoalAt(shoal, start + shoal.time / 2, width);
      assert.ok(middle.every((k) => Math.abs(k.x - width / 2) <= MENU_SEA.shoals.long / 2 + 1e-6));
    }
  }
});

test('sea: krill nod within the limit, nose up while they rise', () => {
  const [shoal] = life.shoals;
  for (const t of TIMES) {
    const [now, next] = [t, t + 1e-3].map((at) => shoalAt(shoal, at, WIDTH));
    now.forEach((k, i) => {
      assert.ok(Math.abs(k.nod) <= shoal.krill[i].nod);
      if (Math.abs(k.nod) > 0.01) assert.equal(Math.sign(next[i].y - k.y), Math.sign(k.nod));
    });
  }
  assert.ok(new Set(shoalAt(shoal, 1, WIDTH).map((k) => k.nod)).size > 1, 'not all at once');
  const most = life.shoals.flatMap((s) => s.krill.map((k) => k.nod));
  assert.ok(most.every((nod) => nod >= MENU_SEA.shoals.nod.min && nod <= MENU_SEA.shoals.nod.max));
  assert.ok(Math.max(...most) > 2 * Math.min(...most), 'some nod much more than others');
});

test('sea: each krill keeps its own color, within the range of the config', () => {
  const colors = life.shoals.flatMap((s) => s.krill.map((k) => k.color));
  assert.equal(new Set(colors).size, colors.length);
  for (const channel of /** @type {const} */ (['h', 'v'])) {
    const { max, min } = MENU_SEA.shoals.color[channel];
    const got = colors.map((c) => hexToHsv(c)[channel]);
    assert.ok(got.every((n) => n >= min - 1 && n <= max + 1), `${channel}: ${got}`);
    assert.ok(Math.max(...got) - Math.min(...got) > (max - min) / 2, `${channel}: they spread over the range`);
  }
  const [shoal] = life.shoals;
  for (const t of [0, 9]) assert.deepEqual(shoalAt(shoal, t, WIDTH).map((k) => k.color), shoal.krill.map((k) => k.color));
});

test('sea: weeds stay rooted, and light and floor within their limits', () => {
  for (const t of TIMES) {
    for (const ray of life.rays) assert.ok(rayLight(ray, t) >= 0 && rayLight(ray, t) <= 1);
    const [root, ...rest] = weedLine(life.floors[0].weeds[0], t);
    assert.ok(Math.abs(root.x) + Math.abs(root.y) < 1e-9);
    assert.ok(rest.every((p, i) => p.y < (rest[i - 1]?.y ?? 0)));
  }
  MENU_SEA.floors.forEach((floor, i) => {
    for (let x = 0; x < WIDTH; x += 7) assert.ok(floorHeight(i, 1, x) > 0 && floorHeight(i, 1, x) <= floor.up + floor.hills);
  });
});
