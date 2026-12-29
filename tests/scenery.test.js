// The scenery of the trials: it draws every trial, in every state, without touching the trial's rules.

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SCENERY, TRIALS, VIEW } from '../source/src/config.js';
import { createRng } from '../source/src/core/rng.js';
import { openSea } from '../source/src/scenes/deep-sea.js';
import { drawTrial } from '../source/src/scenes/trial-render.js';
import { clam, hopAt } from '../source/src/scenes/trials/pieces.js';
import { reflexPhase } from '../source/src/scenes/trials/reflex-render.js';
import { litSince } from '../source/src/scenes/trials/simon-render.js';
import { setSeaExtent, takeSea } from '../source/src/scenes/window-sea.js';
import { TRIAL_KINDS, createTrial, stepTrial } from '../source/src/systems/trial.js';
import { driftAt, streamAt } from '../source/src/systems/trials/current.js';
import { nextKrill, snap } from '../source/src/systems/trials/reflex.js';

/** A canvas context that accepts everything, and counts what is painted; numbers must be numbers. */
function fakeCtx() {
  const seen = { painted: 0 };
  /** @type {Record<string, any>} */
  const state = { globalAlpha: 1 };
  const gradient = { addColorStop: (/** @type {number} */ at) => assert.ok(at >= 0 && at <= 1, `color stop at ${at}`) };
  const ctx = new Proxy(state, {
    get(target, key) {
      if (key in target) return target[/** @type {string} */ (key)];
      if (key === 'getTransform') return undefined; // pictures are drawn directly
      return (/** @type {any[]} */ ...args) => {
        for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), `${String(key)}(${args})`);
        if (key === 'fill' || key === 'stroke') seen.painted++;
        return String(key).includes('Gradient') ? gradient : undefined;
      };
    }
  });
  return { ctx: /** @type {any} */ (ctx), seen };
}

test('scenery: it draws every trial from its countdown on, played by bots, and changes nothing in it', () => {
  for (const kind of TRIAL_KINDS) {
    const trial = createTrial(kind, [{ id: 0, bot: 'hard' }, { id: 1, bot: 'easy' }], 5);
    const match = /** @type {any} */ ({ trial, world: { crabs: [] } });
    const rng = createRng(3);
    for (let i = 0; i < 16; i++) {
      for (let k = 0; k < 45; k++) stepTrial(trial, 1 / 60, rng);
      const before = JSON.stringify(trial);
      for (const self of [0, 99]) {
        const { ctx, seen } = fakeCtx(); // 99: only watching
        drawTrial(ctx, match, self, (key) => key, { x: 200, y: 180 });
        assert.ok(seen.painted > 0, `nothing drawn in ${kind}`);
      }
      assert.equal(JSON.stringify(trial), before);
    }
  }
});

test('scenery: the clam draws in every phase', () => {
  for (const phase of /** @type {const} */ (['idle', 'wait', 'go', 'early', 'caught'])) for (const since of [0, 0.05, 0.4, 2]) clam(fakeCtx().ctx, phase, since, 1 + since);
});

test('scenery: the letters of the canvas are a font of style.css, and its file is there', () => {
  const css = readFileSync(new URL('../source/style.css', import.meta.url), 'utf8');
  const letters = SCENERY.font.match(/"([^"]+)"/)?.[1];
  assert.ok(css.includes(`font-family: '${letters}'`));
  for (const [, path] of css.matchAll(/url\('\.\/([^']+)'\)/g)) assert.ok(existsSync(new URL(`../source/${path}`, import.meta.url)), path);
});

test('reflex drawing: waiting, time to click, caught, too early', () => {
  const trial = createTrial('reflex', [{ id: 0, bot: null }], 5);
  const me = trial.players[0];
  assert.equal(reflexPhase(trial, me).phase, 'idle', 'before it starts');
  assert.equal(reflexPhase(trial, null).phase, 'idle', 'only watching');
  trial.time = 0.01;
  assert.equal(reflexPhase(trial, me).phase, 'wait');
  const { at } = nextKrill(trial.seed, me.state);
  trial.time = at + 0.2;
  assert.equal(reflexPhase(trial, me).phase, 'go');
  assert.ok(Math.abs(reflexPhase(trial, me).since - 0.2) < 1e-9);
  snap(trial, me, trial.time);
  trial.time += 0.1;
  assert.equal(reflexPhase(trial, me).phase, 'caught');
  assert.ok(Math.abs(reflexPhase(trial, me).since - 0.1) < 1e-9);
  trial.time += TRIALS.reflex.next;
  assert.equal(reflexPhase(trial, me).phase, 'wait');
  snap(trial, me, trial.time);
  trial.time += 0.1;
  assert.equal(reflexPhase(trial, me).phase, 'early');
  trial.time += TRIALS.reflex.early;
  assert.equal(reflexPhase(trial, me).phase, 'wait');
});

test('current: what floats moves as fast as the stream pushes', () => {
  const { h, y } = TRIALS.current.strip;
  const dt = 1e-4;
  for (const at of [-0.5, -0.1, 0.3, 0.5]) {
    for (const t of [0.2, 1, 2.7, 9]) {
      const speed = (driftAt(y + at * h, t + dt) - driftAt(y + at * h, t - dt)) / (2 * dt);
      assert.ok(Math.abs(speed - streamAt(y + at * h, t)) < 0.01);
    }
  }
});

test('simon: a jellyfish hops from the moment it lights up, by the sequence or by a click, and lands where it was', () => {
  const { gap, hop, lit } = TRIALS.simon;
  const still = { lift: 0, wide: 1, tall: 1 };
  for (const since of [-1, hop.time, 5, Infinity]) assert.deepEqual(hopAt(since), still);
  assert.ok(Math.abs(hopAt(0).lift) < 1e-9);
  assert.ok(Math.abs(hopAt(hop.time / 2).lift - hop.height) < 1e-9, 'highest halfway');
  const player = { level: 0, showFrom: 2, step: 0, last: { shell: 3, t: 9 }, botNext: null };
  assert.ok(Math.abs(litSince(player, 1, 1, 2 + (lit + gap) + 0.1) - 0.1) < 1e-9, 'second of the sequence');
  assert.equal(litSince(player, 3, -1, 9.25), 0.25, 'clicked');
  assert.equal(litSince(player, 0, -1, 9.25), Infinity);
  assert.equal(litSince(null, 0, -1, 1), Infinity, 'only watching');
});

test('deep sea: what a trial showed is told once, for the canvas around the game; it always covers the view', () => {
  takeSea();
  openSea(fakeCtx().ctx, 3);
  assert.equal(takeSea()?.still, false);
  assert.equal(takeSea(), null);
  for (const [w, h] of [[900, VIEW.height], [100, 100]]) {
    setSeaExtent(w, h);
    const { ctx } = fakeCtx();
    /** @type {number[][]} */
    const filled = [];
    ctx.fillRect = (/** @type {number[]} */ ...box) => void filled.push(box);
    openSea(ctx, 1);
    const [x, y, width, height] = filled[0];
    assert.ok(x <= 0 && y <= 0 && x + width >= Math.max(VIEW.width, w) / 2 + VIEW.width / 2 && y + height >= VIEW.height);
  }
  setSeaExtent(VIEW.width, VIEW.height);
  takeSea();
});
