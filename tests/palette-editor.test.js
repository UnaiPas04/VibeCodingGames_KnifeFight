// Tests for the crabs of the palette editor (tools/palette-editor/crab-preview.js).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROUND_CARDS, STATES, previewCrab, previewGrid } from '../tools/palette-editor/crab-preview.js';

test('palette editor: the crabs have on only what is asked for', () => {
  assert.deepEqual(ROUND_CARDS, ['anchor', 'bubble', 'chains', 'target'], 'every one-round card');
  const plain = previewCrab(0, '#ff0000', new Set(), 0);
  assert.deepEqual([plain.stats.steady, plain.stats.bubble, plain.stats.weakness, plain.chains], [false, false, 0, 0]);
  const full = previewCrab(4, '#00ff00', new Set([...ROUND_CARDS, ...Object.keys(STATES)]), 0);
  assert.deepEqual([full.name, full.color], ['5', '#00ff00']);
  assert.ok(full.stats.steady && full.stats.bubble && full.stats.weakness > 0);
  for (const value of [full.chains, full.fury, full.stun]) assert.ok(value > 0);
  assert.ok(full.spinning);
});

test('palette editor: the crabs go in even rows that fit, whatever the width', () => {
  for (let n = 1; n <= 30; n++) {
    for (const width of [10, 60, 300, 400, 2000]) {
      const { cols, rows } = previewGrid(n, width);
      assert.ok(cols >= 1 && cols * rows >= n && cols * (rows - 1) < n, `${n} in ${width}`);
    }
  }
  assert.deepEqual(previewGrid(14, 440), { cols: 7, rows: 2 });
});
