// Tests for the happy emote: who shows it, for how long, and that it changes nothing else.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMOTE } from '../source/src/config.js';
import { createCrab, idleIntent, updateCrab } from '../source/src/entities/crab.js';
import { createEmotes, emoteLook, emotePlace } from '../source/src/scenes/emote-art.js';

const DT = 1 / 60;
const newCrab = () => createCrab({ id: 2, color: '#ffffff', x: 0, y: 0 });

test('emote: a living crab shows it, even in the air, and it changes nothing else', () => {
  const [crab, other] = [newCrab(), newCrab()];
  crab.stun = other.stun = 0.3;
  /** @type {import('../source/src/entities/crab.js').GameEvent[]} */
  const events = [];
  updateCrab(crab, { ...idleIntent(), emote: true }, DT, events);
  updateCrab(other, idleIntent(), DT, []);
  assert.deepEqual(events, [{ type: 'emote', crab: 2 }]);
  assert.deepEqual(crab, other);
  crab.alive = false;
  events.length = 0;
  updateCrab(crab, { ...idleIntent(), emote: true }, DT, events);
  assert.deepEqual(events, [], 'not a dead one');
});

test('emote: it comes out in its place, goes up and back down, once per press', () => {
  const hop = (/** @type {number} */ t) => Number(emoteLook({ age: t, hop: t, idle: t })?.hop);
  const near = (/** @type {number} */ a, /** @type {number} */ b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ~ ${b}`);
  near(hop(0), 0);
  near(hop(EMOTE.hop.time / 2), EMOTE.radius * 2 * EMOTE.hop.by);
  for (const t of [EMOTE.hop.time, EMOTE.hop.time * 1.5, EMOTE.time - 0.01]) near(hop(t), 0);
});

test('emote: pressing the key again and again makes it hop, without vanishing or jerking', () => {
  for (const every of [5, 9, 14]) {
    const emotes = createEmotes();
    const top = EMOTE.radius * 2 * EMOTE.hop.by;
    const hops = [];
    for (let i = 0; i < 120; i++) {
      if (i % every === 0) emotes.start(2);
      emotes.update(DT);
      const look = emotes.of(2);
      assert.ok(look);
      if (i * DT > EMOTE.pop.time) assert.ok(look.scale > 0.99, 'it stays at its full size');
      hops.push(look.hop);
    }
    const peaks = hops.filter((h, i) => i > 0 && h > hops[i - 1] && h >= (hops[i + 1] ?? Infinity));
    assert.ok(peaks.length >= 6, `a key press every ${every} frames: ${peaks.length} hops in 2 s`);
    assert.ok(peaks.every((h) => h > top * 0.9), 'full hops');
    assert.ok(hops.every((h, i) => i === 0 || Math.abs(h - hops[i - 1]) < top * 0.3), 'smooth');
  }
});

test('emote: over the name, or under the crab at the top of the screen', () => {
  assert.deepEqual(emotePlace(200, 240), { y: 200 - EMOTE.radius - EMOTE.tail, under: false });
  assert.deepEqual(emotePlace(20, 60), { y: 60 + EMOTE.radius + EMOTE.tail, under: true });
});

test('emote: it pops out, fades and ends; another press keeps it on screen', () => {
  const at = (/** @type {number} */ t) => emoteLook({ age: t, hop: t, idle: t });
  assert.equal(at(0)?.scale, 0);
  assert.ok(Number(at(EMOTE.pop.time / 2)?.scale) > 0.5);
  assert.ok(Math.abs(Number(at(EMOTE.pop.time)?.scale) - 1) < 1e-9);
  assert.ok(Number(at(EMOTE.time - EMOTE.fade / 2)?.alpha) < 1);
  const emotes = createEmotes();
  emotes.start(2);
  assert.equal(emotes.of(1), null, 'only its crab');
  emotes.update(EMOTE.time - 0.1);
  emotes.start(2);
  emotes.update(0.2);
  assert.equal(emotes.of(2)?.alpha, 1);
  emotes.update(EMOTE.time);
  assert.equal(emotes.of(2), null);
});
