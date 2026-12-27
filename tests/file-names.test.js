// Names of the published files: ad blockers block some by name alone, and one blocked module stops the whole game.

import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';

/** Address parts that public blocking lists reject anywhere (EasyPrivacy's "/urchin.js", old Google Analytics, also matches "/urchin.json"). */
const BLOCKED = ['/urchin.js'];

test('file names: none is blocked by ad blockers', () => {
  const files = readdirSync(new URL('../source/', import.meta.url), { recursive: true }).map((f) => `/${String(f).replaceAll('\\', '/')}`);
  assert.ok(files.includes('/index.html'));
  assert.deepEqual(files.filter((f) => BLOCKED.some((b) => f.toLowerCase().includes(b))), []);
});
