// Tests for the health bar animations: heal (light green part that fills up, then settles) and
// damage (red part that stays a moment, then drains).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAMAGE_FX, HEAL_FX } from '../source/src/config.js';
import { createHpTrail, updateHpTrail } from '../source/src/scenes/hp-trail.js';

const MAX = 200;
const DT = 1 / 60;

/** Run the trail for some seconds at a fixed health. */
function run(trail, hp, seconds) {
  for (let t = 0; t < seconds - 1e-9; t += DT) updateHpTrail(trail, hp, MAX, DT);
  return trail;
}

test('no heal, no light part', () => {
  const trail = run(createHpTrail(120), 120, 1);
  assert.deepEqual([trail.settled, trail.grown], [120, 120]);
});

test('a heal fills a light part, which turns normal after the hold', () => {
  const trail = createHpTrail(100);
  updateHpTrail(trail, 120, MAX, DT);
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
  const trail = createHpTrail(100);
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
  const trail = run(createHpTrail(100), 120, 1);
  assert.equal(trail.settled, 120);
  updateHpTrail(trail, 140, MAX, DT);
  assert.equal(trail.settled, 120);
  assert.ok(trail.grown > 120);
});

test('damage while the light part shows eats it from the top', () => {
  const trail = run(createHpTrail(100), 130, 0.3);
  updateHpTrail(trail, 115, MAX, DT);
  assert.deepEqual([trail.settled, trail.grown], [100, 115]);
  updateHpTrail(trail, 90, MAX, DT);
  assert.deepEqual([trail.settled, trail.grown], [90, 90]);
});

test('healing at full health shows nothing; healing up to the cap shows only what was added', () => {
  const full = run(createHpTrail(MAX), MAX, 0.5);
  assert.deepEqual([full.settled, full.grown], [MAX, MAX]);
  const near = run(createHpTrail(195), MAX, 0.1);
  assert.deepEqual([near.settled, near.grown], [195, MAX]);
});

// ---- Damage ----

const drainTime = (amount) => amount / (DAMAGE_FX.drainSpeed * MAX);

test('a hit shows the lost part red, which drains after the hold', () => {
  const trail = run(createHpTrail(150), 150, 0.2);
  updateHpTrail(trail, 130, MAX, DT);
  assert.deepEqual([trail.grown, trail.lost], [130, 150], 'red from the new health up to the old one');
  run(trail, 130, DAMAGE_FX.hold - 0.05);
  assert.equal(trail.lost, 150, 'still red during the hold');
  run(trail, 130, 0.1);
  assert.ok(trail.lost < 150 && trail.lost > 130, 'drains, it does not vanish at once');
  run(trail, 130, drainTime(20) + 0.05);
  assert.equal(trail.lost, 130, 'gone after draining');
});

test('hits in a row join into one red part that drains after the last one', () => {
  const trail = createHpTrail(200);
  updateHpTrail(trail, 184, MAX, DT);
  run(trail, 184, 0.3);
  updateHpTrail(trail, 177, MAX, DT); // second hit during the hold
  run(trail, 177, 0.3);
  updateHpTrail(trail, 161, MAX, DT); // third hit, the hold starts again
  assert.deepEqual([trail.grown, trail.lost], [161, 200], 'one red part from the first hit down');
  run(trail, 161, DAMAGE_FX.hold - 0.05);
  assert.equal(trail.lost, 200, 'the hold counts from the last hit');
  run(trail, 161, 0.05 + drainTime(39) + 0.05);
  assert.equal(trail.lost, 161);
});

test('a hit while the red part drains keeps its current top', () => {
  const trail = createHpTrail(200);
  updateHpTrail(trail, 160, MAX, DT);
  run(trail, 160, DAMAGE_FX.hold + drainTime(20)); // about half drained
  const top = trail.lost;
  assert.ok(top > 160 && top < 200);
  updateHpTrail(trail, 150, MAX, DT);
  assert.deepEqual([trail.grown, trail.lost], [150, top], 'the red part grows down, its top does not jump back');
});

test('a hit during the heal animation turns the shown light part red', () => {
  const trail = run(createHpTrail(100), 140, 0.45); // light green 100..140 (fills in 0.4 s)
  updateHpTrail(trail, 120, MAX, DT);
  assert.deepEqual([trail.settled, trail.grown, trail.lost], [100, 120, 140]);
  updateHpTrail(trail, 90, MAX, DT);
  assert.deepEqual([trail.settled, trail.grown, trail.lost], [90, 90, 140]);
});

test('a heal while the red part shows covers it from below', () => {
  const trail = createHpTrail(150);
  updateHpTrail(trail, 120, MAX, DT); // red 120..150
  run(trail, 140, 0.15); // the light part fills into the red one
  assert.ok(trail.grown > 120 && trail.lost === 150);
  run(trail, 170, 0.5);
  assert.equal(trail.lost, trail.grown, 'no red left once the heal passes it');
});

test('a dead crab drains its whole red part', () => {
  const trail = createHpTrail(30);
  updateHpTrail(trail, 0, MAX, DT);
  assert.deepEqual([trail.grown, trail.lost], [0, 30]);
  run(trail, 0, DAMAGE_FX.hold + drainTime(30) + 0.05);
  assert.equal(trail.lost, 0);
});
