// Versions of the game, compared in the rooms, and how they are written when publishing.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { commitOf, compareVersions } from '../source/src/net/version.js';

const read = (/** @type {string} */ path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');

test('versions: the one with fewer commits is the older; without a number there is no telling', () => {
  assert.equal(compareVersions('142-7d6be4e', '142-7d6be4e'), 'same');
  assert.equal(compareVersions('99-aaaaaaa', '142-7d6be4e'), 'older', 'as numbers, not as text');
  assert.equal(compareVersions('142-7d6be4e', '99-aaaaaaa'), 'newer');
  assert.equal(compareVersions('142-7d6be4e', '142-bbbbbbb'), 'unlike');
  assert.equal(compareVersions('', '142-7d6be4e'), 'unlike');
  assert.equal(compareVersions('142-7d6be4e', '<b>'), 'unlike');
  assert.equal(compareVersions('', ''), 'same', 'two pages in development');
  assert.deepEqual(['142-7d6be4e', '', '<b>'].map(commitOf), ['7d6be4e', '', '']);
});

test('versions: the line that publishing fills in is there, empty', () => {
  const line = "export const VERSION = '';";
  assert.ok(read('source/src/net/version.js').split('\n').includes(line));
  assert.ok(read('.github/workflows/pages.yml').includes(`s/^${line}/`));
});
