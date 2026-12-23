// Tests for the crab entity: movement, attacks, spin, ammo and knife pose.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AMMO, ARENA, ATTACKS, CRAB, KNIFE, PICKUPS } from '../source/src/config.js';
import { attackReach, canAttack, cooldownLeft, crabSpeed, createCrab, damageCrab, healCrab, idleIntent, knifeLength, knifePose, knifeSegment, liftHeight, reloadRate, spinBlockReason, stunCrab, updateCrab } from '../source/src/entities/crab.js';

const DT = 1 / 60;
const crab = () => createCrab({ id: 0, color: '#fff', x: 0, y: 0 });
/** @param {Partial<import('../source/src/entities/crab.js').Intent>} over */
const intent = (over = {}) => ({ ...idleIntent(), ...over });
/** @param {ReturnType<typeof crab>} c @param {Partial<import('../source/src/entities/crab.js').Intent>} over @param {number} steps */
function run(c, over, steps, events = []) {
  for (let i = 0; i < steps; i++) updateCrab(c, intent(over), DT, events);
  return events;
}

test('crab moves with the input and diagonals are not faster', () => {
  const c = crab();
  run(c, { moveX: 1, moveY: 1 }, 60);
  assert.ok(c.x > 0 && c.y > 0);
  assert.ok(Math.hypot(c.vx, c.vy) <= CRAB.speed + 1e-9);
});

test('stab costs ammo, starts the cooldown and freezes movement', () => {
  const c = crab();
  const events = run(c, { stab: true, moveX: 1 }, 1);
  assert.equal(c.attack?.kind, 'stab');
  assert.equal(events[0].type, 'attack');
  assert.equal(c.vx, 0);
  assert.ok(Math.abs(c.ammo - (AMMO.max - ATTACKS.stab.cost)) < 1);
  // When the stab ends, the cooldown still blocks the next attack; a slash comes once it allows.
  run(c, {}, Math.ceil(ATTACKS.stab.duration / DT) + 1);
  assert.equal(c.attack, null);
  assert.equal(canAttack(c, 'slash'), false);
  while (!canAttack(c, 'slash')) run(c, {}, 1);
  run(c, { slash: true }, 1);
  assert.equal(c.attack?.kind, 'slash');
});

test('each attack waits its own cooldown after any attack: the slash is the quicker one', () => {
  assert.ok(Math.abs(ATTACKS.slash.cooldown / ATTACKS.stab.cooldown - 0.6) < 0.01);
  /** Frames from a first attack until a second one can start. */
  const wait = (/** @type {'stab' | 'slash'} */ first, /** @type {'stab' | 'slash'} */ second) => {
    const c = crab();
    run(c, { [first]: true }, 1);
    let frames = 1;
    while (!canAttack(c, second) || c.attack) {
      run(c, {}, 1);
      frames++;
    }
    return frames * DT;
  };
  const near = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs(a - b) <= 2 * DT;
  assert.ok(near(wait('stab', 'slash'), ATTACKS.slash.cooldown), 'stab -> slash: slash cooldown');
  assert.ok(near(wait('slash', 'stab'), ATTACKS.stab.cooldown), 'slash -> stab: stab cooldown');
  assert.ok(near(wait('slash', 'slash'), ATTACKS.slash.cooldown), 'slash -> slash');
  assert.ok(near(wait('stab', 'stab'), ATTACKS.stab.cooldown), 'stab -> stab');
  const c = crab();
  run(c, { stab: true }, 1);
  assert.ok(cooldownLeft(c, 'slash') < cooldownLeft(c, 'stab'));
});

test('no attack without enough ammo', () => {
  const c = crab();
  c.ammo = ATTACKS.stab.cost - 5;
  run(c, { stab: true }, 1);
  assert.equal(c.attack, null);
});

test('the stab pushes the knife out in proportion to the knife size', () => {
  const small = crab();
  const big = crab();
  big.stats.knifeScale = 2;
  for (const c of [small, big]) c.attack = { kind: 'stab', t: ATTACKS.stab.duration / 2 };
  assert.ok(Math.abs(knifePose(big).offset - 2 * knifePose(small).offset) < 1e-9);
  const tip = knifeSegment(small, knifePose(small)).x2;
  assert.ok(Math.abs(tip - (CRAB.radius + KNIFE.gap + KNIFE.length * (1 + ATTACKS.stab.extend))) < 1e-9);
});

test('spinning doubles speed, blocks mouse attacks and pays ammo every turn', () => {
  const c = crab();
  run(c, { spin: true }, 1);
  assert.equal(c.spinning, true);
  assert.equal(crabSpeed(c), CRAB.speed * (1 + ATTACKS.spin.speedBonus));
  run(c, { spin: true, stab: true }, 1);
  assert.equal(c.attack, null);
  const before = c.ammo;
  run(c, { spin: true }, Math.round(ATTACKS.spin.turnTime / DT) * 2);
  const reloaded = AMMO.reload * ATTACKS.spin.turnTime * 2;
  assert.ok(Math.abs(before - c.ammo - (2 * ATTACKS.spin.costPerTurn - reloaded)) < 1.5);
});

test('spin stops when ammo runs dry and needs minAmmo to restart', () => {
  const c = crab();
  c.ammo = ATTACKS.spin.costPerTurn + 1;
  run(c, { spin: true }, Math.round((ATTACKS.spin.turnTime * 2) / DT));
  assert.equal(c.spinning, false);
  c.ammo = ATTACKS.spin.minAmmo - 1;
  run(c, { spin: true }, 1);
  assert.equal(c.spinning, false);
  c.ammo = ATTACKS.spin.minAmmo;
  run(c, { spin: true }, 1);
  assert.equal(c.spinning, true);
});

test('fury doubles reload and ammo never exceeds the max', () => {
  const c = crab();
  const base = reloadRate(c);
  c.fury = 1;
  assert.equal(reloadRate(c), base * (1 + PICKUPS.fury.reloadBonus));
  run(c, {}, 120);
  assert.equal(c.ammo, AMMO.max);
});

test('a stunned crab cannot move nor attack', () => {
  const c = crab();
  c.stun = 0.3;
  run(c, { moveX: 1, stab: true }, 5);
  assert.equal(c.x, 0);
  assert.equal(c.attack, null);
});

test('damage kills at zero health; heal is capped; shield reduces damage', () => {
  const c = crab();
  c.stats.damageTakenMul = 0.2;
  assert.equal(damageCrab(c, 10), 2);
  healCrab(c, 50);
  assert.equal(c.hp, c.maxHp);
  c.stats.damageTakenMul = 1;
  damageCrab(c, c.maxHp + 5);
  assert.equal(c.hp, 0);
  assert.equal(c.alive, false);
});

test('a stun pauses the spin; it resumes without waiting for minAmmo', () => {
  const c = crab();
  run(c, { spin: true }, 1);
  c.ammo = ATTACKS.spin.minAmmo - 5; // below minAmmo, enough for a few turns
  c.stun = 0.1;
  run(c, { spin: true }, 1);
  assert.equal(c.spinning, false);
  run(c, { spin: true }, Math.ceil(0.1 / DT) + 1);
  assert.equal(c.spinning, true);
});

test('the outer ring adds +50% of base speed, and bonuses add up', () => {
  const c = crab();
  c.inRing = true;
  assert.equal(crabSpeed(c), CRAB.speed * (1 + ARENA.ringSpeedBonus));
  c.spinning = true;
  assert.equal(crabSpeed(c), CRAB.speed * (1 + ARENA.ringSpeedBonus + ATTACKS.spin.speedBonus));
});

test('attack reach: the stab goes farther than the slash, both scale with knife size', () => {
  const c = crab();
  assert.ok(attackReach(c, 'stab') > attackReach(c, 'slash'));
  const base = attackReach(c, 'stab') - c.r - KNIFE.gap;
  c.stats.knifeScale = 2;
  assert.ok(Math.abs(attackReach(c, 'stab') - c.r - KNIFE.gap - 2 * base) < 1e-9);
});

test('canAttack is false during cooldown, without ammo or while spinning', () => {
  const c = crab();
  assert.equal(canAttack(c, 'stab'), true);
  c.cooldown = 0.1;
  assert.equal(canAttack(c, 'stab'), false);
  c.cooldown = 0;
  c.spinning = true;
  assert.equal(canAttack(c, 'slash'), false);
  c.spinning = false;
  c.ammo = 0;
  assert.equal(canAttack(c, 'slash'), false);
});

test('a stab lift peaks mid-stun and lands when the stun ends', () => {
  const c = crab();
  stunCrab(c, 0.3);
  assert.equal(liftHeight(c, 10), 0);
  c.stun = 0.15;
  assert.ok(Math.abs(liftHeight(c, 10) - 10) < 1e-9);
  run(c, { moveX: 1 }, Math.ceil(0.15 / DT) + 1);
  assert.equal(liftHeight(c, 10), 0);
  run(c, { moveX: 1 }, 5);
  assert.ok(c.vx > 0, 'control is back after landing');
});

test('an attack released just before the cooldown ends still fires; one released long before is dropped', () => {
  const c = crab();
  run(c, { stab: true }, 1);
  // Release again shortly before the slash cooldown is over.
  run(c, {}, Math.round((ATTACKS.slash.cooldown - ATTACKS.buffer / 2) / DT));
  run(c, { slash: true }, 1);
  assert.equal(c.attack, null, 'still cooling down');
  run(c, {}, Math.ceil(ATTACKS.buffer / DT));
  assert.equal(c.attack?.kind, 'slash');

  const d = crab();
  run(d, { stab: true }, 1);
  run(d, { slash: true }, 2); // far too early
  run(d, {}, Math.ceil(ATTACKS.stab.cooldown / DT) + 1);
  assert.equal(d.attack, null);
});

test('spinBlockReason tells why Space does not spin', () => {
  const c = crab();
  assert.equal(spinBlockReason(c), null);
  run(c, { spin: true }, 1);
  assert.equal(spinBlockReason(c), null, 'spinning');
  c.ammo = 0;
  run(c, { spin: true }, Math.round((ATTACKS.spin.turnTime * 2) / DT));
  assert.equal(spinBlockReason(c), 'no-ammo');
  c.stun = 0.2;
  assert.equal(spinBlockReason(c), 'stunned');
});

test('spinDir sets the turn direction', () => {
  const cw = crab();
  const ccw = crab();
  run(cw, { spin: true, spinDir: 1 }, 3);
  run(ccw, { spin: true, spinDir: -1 }, 3);
  assert.ok(Math.abs(cw.spinAngle + ccw.spinAngle) < 1e-9, 'same turn, opposite directions');
  assert.ok(cw.spinAngle > 0);
});

test('the slash holds the knife far out across most of its 120 degree cone, short of the stab', () => {
  const c = createCrab({ id: 0, x: 0, y: 0 });
  const full = ATTACKS.slash.extend * knifeLength(c);
  for (const p of [0.2, 0.5, 0.8]) {
    c.attack = { kind: 'slash', t: p * ATTACKS.slash.duration };
    assert.ok(knifePose(c).offset >= 0.75 * full, `out at ${p}`);
  }
  assert.ok(Math.abs(ATTACKS.slash.arc - (2 * Math.PI) / 3) < 1e-9);
  assert.ok(attackReach(c, 'slash') < attackReach(c, 'stab'));
});

test('a crab lifted by a stab cannot be stunned again until it lands', () => {
  const c = crab();
  stunCrab(c, ATTACKS.stab.stun);
  run(c, {}, Math.round(ATTACKS.stab.stun / 2 / DT));
  const left = c.stun;
  stunCrab(c, ATTACKS.stab.stun); // stabbed again in the air
  assert.equal(c.stun, left, 'the stun is not restarted nor made longer');
  assert.equal(c.stunTotal, ATTACKS.stab.stun, 'the lift keeps its arc');
  run(c, {}, Math.ceil(left / DT) + 1);
  assert.equal(c.stun, 0, 'landed');
  stunCrab(c, ATTACKS.stab.stun);
  assert.equal(c.stun, ATTACKS.stab.stun, 'on the ground a stab stuns again');
});
