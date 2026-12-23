// Tests for color conversions and the palette data file.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BARS, CRAB_COLORS, MATCH } from '../source/src/config.js';
import { HSV_DECIMALS, hexToHsv, hexToRgb, hsvToHex, mixHex, paletteToHex, rgbToHex, roundHsv } from '../source/src/core/color.js';

test('HSV <-> hex for pure and mixed colors', () => {
  assert.equal(hsvToHex({ h: 0, s: 100, v: 100 }), '#ff0000');
  assert.equal(hsvToHex({ h: 120, s: 100, v: 100 }), '#00ff00');
  assert.equal(hsvToHex({ h: 240, s: 100, v: 50 }), '#000080');
  assert.equal(hsvToHex({ h: 0, s: 0, v: 100 }), '#ffffff');
  assert.equal(hsvToHex({ h: 360, s: 100, v: 100 }), '#ff0000', 'hue wraps');
  assert.deepEqual(hexToHsv('#ff0000'), { h: 0, s: 100, v: 100 });
  for (const hex of ['#4ea8de', '#9b5de5', '#2ec4b6']) {
    const back = hsvToHex(hexToHsv(hex));
    // Whole-number HSV can move each channel by a couple of units at most.
    for (const i of [1, 3, 5]) assert.ok(Math.abs(parseInt(back.slice(i, i + 2), 16) - parseInt(hex.slice(i, i + 2), 16)) <= 3);
  }
  assert.throws(() => hexToHsv('red'));
});

test('paletteToHex rejects bad files with a clear message', () => {
  assert.throws(() => paletteToHex({}, 2), /must be a list/);
  assert.throws(() => paletteToHex({ colors: [{ h: 1, s: 2 }] }, 1), /color 1/);
  assert.throws(() => paletteToHex({ colors: [{ h: 0, s: 0, v: 0 }] }, 2), /at least 2/);
  assert.throws(() => paletteToHex({ colors: [{ h: 0, s: 0, v: 0 }, { h: 90, s: 0, v: 0 }] }, 2), /twice/);
});

test('the game palette file is valid and has a color for every crab of a full room', () => {
  const data = JSON.parse(readFileSync(new URL('../source/assets/data/palette.json', import.meta.url), 'utf8'));
  assert.deepEqual(paletteToHex(data, MATCH.maxCrabs), CRAB_COLORS);
});

test('RGB <-> hex, and any RGB color survives being stored as HSV with HSV_DECIMALS', () => {
  assert.deepEqual(hexToRgb('#ff8000'), { r: 255, g: 128, b: 0 });
  assert.equal(rgbToHex({ r: 255, g: 128, b: 0 }), '#ff8000');
  assert.equal(rgbToHex({ r: 300, g: -5, b: 12.4 }), '#ff000c', 'channels are clamped and rounded');
  for (let n = 0; n < 5000; n++) {
    const hex = rgbToHex({ r: (n * 37) % 256, g: (n * 91) % 256, b: (n * 13 + n * n) % 256 });
    assert.equal(hsvToHex(hexToHsv(hex, HSV_DECIMALS)), hex);
  }
});

test('roundHsv keeps the given decimals and wraps the hue', () => {
  assert.deepEqual(roundHsv({ h: 12.345, s: 50.06, v: 99.94 }, 1), { h: 12.3, s: 50.1, v: 99.9 });
  assert.deepEqual(roundHsv({ h: 359.97, s: 1, v: 1 }, 1), { h: 0, s: 1, v: 1 });
});

test('mixHex blends two colors and clamps t', () => {
  assert.equal(mixHex('#000000', '#ffffff', 0), '#000000');
  assert.equal(mixHex('#000000', '#ffffff', 1), '#ffffff');
  assert.equal(mixHex('#000000', '#ff8000', 0.5), '#804000');
  assert.equal(mixHex('#102030', '#405060', 2), '#405060');
});

test('the fury pulse of the ammo bar stays lighter than the normal red and short of white', () => {
  const [low, high] = BARS.furyWhite;
  assert.ok(low > 0 && low < high && high < 1);
  const brightness = (/** @type {string} */ hex) => hexToHsv(hex).v + (100 - hexToHsv(hex).s);
  assert.ok(brightness(mixHex(BARS.ammo, '#ffffff', low)) > brightness(BARS.ammo));
});
