// Tests for the health bar heal animation (light green part that fills up, then settles).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HEAL_FX } from '../source/src/config.js';
import { createHealTrail, updateHealTrail } from '../source/src/scenes/heal-trail.js';

const MAX = 200;
const DT = 1 / 60;

/** Run the trail for some seconds at a fixed health. */
function run(trail, hp, seconds) {
  for (let t = 0; t < seconds - 1e-9; t += DT) updateHealTrail(trail, hp, MAX, DT);
  return trail;
}

test('no heal, no light part', () => {
  const trail = run(createHealTrail(120), 120, 1);
  assert.deepEqual([trail.settled, trail.grown], [120, 120]);
});

test('a heal fills a light part, which turns normal after the hold', () => {
  const trail = createHealTrail(100);
  updateHealTrail(trail, 120, MAX, DT);
  assert.equal(trail.settled, 100, 'the old health stays normal green');
  assert.ok(trail.grown > 100 && trail.grown < 120, 'the light part grows, it does not jump');
  const fill = 20 / (HEAL_FX.fillSpeed * MAX); // seconds to fill 20 health
  run(trail, 120, fill);
  assert.equal(trail.grown, 120);
  assert.equal(trail.settled, 100, 'still light right after filling');
  run(trail, 120, HEAL_FX.hold - 0.05);
  assert.equal(trail.settled, 100);
  run(trail, 120, 0.1);
  assert.equal(trail.settled, 120, 'normal green after the hold');
});

test('heals in a row join into one light part that settles after the last one', () => {
  const trail = createHealTrail(100);
  run(trail, 120, 0.3); // first heal filled, hold running
  assert.deepEqual([trail.settled, trail.grown], [100, 120]);
  run(trail, 140, 0.25); // second heal before the first settled (fills in 0.2 s)
  assert.equal(trail.settled, 100, 'both heals stay light together');
  assert.equal(trail.grown, 140);
  run(trail, 160, 0.1); // a third one while the second still fills
  run(trail, 160, 0.2);
  assert.deepEqual([trail.settled, trail.grown], [100, 160]);
  run(trail, 160, HEAL_FX.hold + 0.05);
  assert.deepEqual([trail.settled, trail.grown], [160, 160]);
});

test('a heal right after another settled starts a new light part from there', () => {
  const trail = run(createHealTrail(100), 120, 1);
  assert.equal(trail.settled, 120);
  updateHealTrail(trail, 140, MAX, DT);
  assert.equal(trail.settled, 120);
  assert.ok(trail.grown > 120);
});

test('damage while the light part shows eats it from the top', () => {
  const trail = run(createHealTrail(100), 130, 0.3);
  updateHealTrail(trail, 115, MAX, DT);
  assert.deepEqual([trail.settled, trail.grown], [100, 115]);
  updateHealTrail(trail, 90, MAX, DT);
  assert.deepEqual([trail.settled, trail.grown], [90, 90]);
});

test('healing at full health shows nothing; healing up to the cap shows only what was added', () => {
  const full = run(createHealTrail(MAX), MAX, 0.5);
  assert.deepEqual([full.settled, full.grown], [MAX, MAX]);
  const near = run(createHealTrail(195), MAX, 0.1);
  assert.deepEqual([near.settled, near.grown], [195, MAX]);
});
