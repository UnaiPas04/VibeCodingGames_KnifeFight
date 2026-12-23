// Tests for the configuration file's own rules.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as config from '../source/src/config.js';
import { BOT_LEVEL_NAMES } from '../source/src/systems/bot.js';

const source = readFileSync(new URL('../source/src/config.js', import.meta.url), 'utf8');
/** Alphabetical, ignoring letter case. @param {string[]} names */
const sorted = (names) => [...names].sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0));

test('config: exported constants are in alphabetical order', () => {
  const names = [...source.matchAll(/^export const (\w+)/gm)].map((m) => m[1]);
  assert.ok(names.length > 10);
  assert.deepEqual(names, sorted(names));
});

test('config: the keys inside every constant are in alphabetical order, at every depth', () => {
  /** @param {unknown} value @param {string} path */
  function check(value, path) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return;
    const keys = Object.keys(value);
    assert.deepEqual(keys, sorted(keys), `keys of ${path}`);
    for (const key of keys) check(/** @type {Record<string, unknown>} */ (value)[key], `${path}.${key}`);
  }
  for (const [name, value] of Object.entries(config)) check(value, name);
});

test('bot difficulties keep their menu order', () => {
  assert.deepEqual(BOT_LEVEL_NAMES, ['easy', 'normal', 'hard', 'static', 'unarmed']);
});
