// Every tunable value lives here, so a retune is a one-line change.
// The crab color palette is data: source/assets/data/palette.json (edit it with npm run palette).

import palette from '../assets/data/palette.json' with { type: 'json' };
import { paletteToHex } from './core/color.js';

/** Unique id of this game: storage prefix and P2P appId. Set by the new-2d-game skill. */
export const GAME_ID = 'knife-fight-q7m2';
export const TITLE = 'Knife Fight';

export const VIEW = {
  width: 640,
  height: 360,
  pixelArt: false, // smooth scaling: crabs and knives rotate freely
  background: '#14141f'
};

export const KEYS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  confirm: ['Enter', 'Space'],
  spin: ['Space', 'ShiftLeft', 'ShiftRight'], // hold to spin (Shift is an alternative for keyboards that drop Space)
  pause: ['Escape', 'KeyP']
};

/** Mouse controls that are not plain buttons. */
export const CONTROLS = {
  wheelSpinHold: 0.25 // seconds of spin each mouse wheel movement gives: keep turning the wheel to keep spinning
};

/** Standard gamepad mapping: 0 = A, 1 = B, 9 = Start, 12-15 = d-pad. */
export const PAD = {
  left: [14],
  right: [15],
  up: [12],
  down: [13],
  confirm: [0],
  pause: [9]
};

/** Circular arena, in game units. Zones are fractions of the radius. */
export const ARENA = {
  x: 320, // center
  y: 180,
  radius: 168,
  centerZone: 0.3, // heals and furies drop inside this fraction of the radius
  ringInner: 0.8, // the outer ring starts at this fraction of the radius
  ringSpeedBonus: 0.5, // +50% of base speed while inside the outer ring
  floor: '#1d2433',
  centerColor: '#24304a',
  ringColor: '#2e2c1e',
  ringLane: 'rgba(255,209,102,0.35)', // dashed line that marks the fast ring
  edge: '#5a6a8a'
};

export const CRAB = {
  radius: 9, // body radius
  speed: 59.5, // units per second, before multipliers (calm on purpose: upgrades raise it later)
  accel: 900, // units per second squared
  botColor: '#8a8a96', // every bot is this grey (the palette is for people only)
  maxHp: 200, // much larger than any single hit: kills should be hard before upgrades
  deathFade: 0.6 // seconds a dead crab stays visible
};

export const KNIFE = {
  length: 14, // blade length at knife size 1 (cyan knife cards scale it)
  width: 3, // blade thickness, counts for hits
  gap: 1, // distance from the body edge to the knife base
  restDamage: 0.5, // walking into an idle knife still hurts a little
  color: '#d9dde6'
};

/**
 * Mouse attack cooldowns: after any stab or slash, the next stab waits stab.cooldown and the next
 * slash waits slash.cooldown (both counted from the start of the last attack). Spin: held key.
 * Speed bonuses (spin, slash hit, outer ring) add up as shares of the crab's base speed.
 */
export const ATTACKS = {
  buffer: 0.25, // an attack released this many seconds before it is allowed still fires when it is
  stab: {
    cooldown: 0.8, // seconds since the last mouse attack before a stab
    cost: 32.5, // ammo
    duration: 0.28, // knife out and back; the attacker cannot move meanwhile
    extend: 3.37, // travel distance, in knife lengths (so it grows with knife size); reach ~71 with the base knife
    damage: 16.25, // 0.5 damage per ammo: the hardest attack to land hits hardest
    stun: 0.3 // the victim cannot move nor attack for this long
  },
  slash: {
    cooldown: 0.48, // seconds since the last mouse attack before a slash (0.6 of the stab's)
    cost: 19.5,
    duration: 0.18,
    arc: (120 * Math.PI) / 180, // cone swept in front of the crab: 120 degrees
    extend: 1.4, // pushes the knife out for most of the sweep: less reach than the stab
    damage: 6.825, // 0.35 damage per ammo
    speedBonus: 0.4, // +40% speed for the attacker on a hit...
    bonusTime: 0.3 // ...for this long
  },
  spin: {
    turnTime: 0.1, // seconds per full turn; one ammo payment per turn
    costPerTurn: 4,
    minAmmo: 20, // after running dry, ammo needed before Space spins again
    speedBonus: 1.0, // +100% speed while spinning
    damage: 0.8 // per knife contact (about one per turn on a crab in reach): 0.2 damage per ammo, the spin is mostly for moving
  }
};

export const AMMO = {
  max: 100,
  reload: 20 // ammo per second, before multipliers
};

export const PICKUPS = {
  radius: 5,
  heal: { amount: 0.15, color: '#a6f2b2' }, // green krill: +15% of max health (lighter than the health bar)
  fury: { reloadBonus: 1.0, duration: 3, color: '#ff8c96' }, // red claw: +100% reload for 3 s (lighter than the ammo bar)
  glowHz: 1.25, // pulses per second of the glow around items on the floor (smooth, a sine)
  glowBlur: { heal: 8.4, fury: 10.5 }, // glow size at its brightest, per item
  centerEvery: 3.5, // seconds between center drops
  centerMax: 3, // most items waiting in the center at once
  furyChance: 0.4 // share of center drops that are furies (the rest are heals)
};

/** Bot behaviour shared by every difficulty (stand-ins for other players until the online lobby exists). */
export const BOT = {
  keepDistance: 14, // gap they try to keep from body edge to body edge
  spinMin: 0.5, // seconds a bot holds a spin
  spinMax: 1.2,
  healBelow: 0.5 // goes for heals under this share of max health
};

/**
 * Bot difficulty presets, picked per bot in the room, in this order.
 * thinkMin/thinkMax: seconds between decisions. aimError: radians of random aim error.
 * attackChance / spinChance: chance per decision to attack when in reach / to spin when close.
 * moves: walks around (false: stays put). armed: has a knife (false: cannot hurt, spin or attack).
 * static and unarmed are practice targets.
 */
export const BOT_LEVELS = {
  easy: { thinkMin: 0.35, thinkMax: 0.7, aimError: 0.6, attackChance: 0.3, spinChance: 0.05, moves: true, armed: true },
  normal: { thinkMin: 0.15, thinkMax: 0.35, aimError: 0.25, attackChance: 0.55, spinChance: 0.12, moves: true, armed: true },
  hard: { thinkMin: 0.08, thinkMax: 0.18, aimError: 0.08, attackChance: 0.8, spinChance: 0.2, moves: true, armed: true },
  static: { thinkMin: 0.5, thinkMax: 1, aimError: 0, attackChance: 0, spinChance: 0, moves: false, armed: false },
  unarmed: { thinkMin: 0.25, thinkMax: 0.5, aimError: 0, attackChance: 0, spinChance: 0, moves: true, armed: false }
};

export const MATCH = {
  bots: 3, // bots in the local ?scene=play shortcut
  botLevel: 'normal', // difficulty of a newly added bot, a key of BOT_LEVELS
  maxCrabs: 10, // lobby limit: people plus bots in one match
  nameLength: 14, // longest player or bot name
  spawnRadius: 0.6, // crabs start on a circle of this fraction of the arena radius
  endDelay: 1.5 // seconds between the last kill and the result screen
};

/** Crab colors players choose from in the room, as '#rrggbb' (from palette.json, checked at load). */
export const CRAB_COLORS = paletteToHex(palette, MATCH.maxCrabs);

/** Names drawn above the bars. */
export const NAMES = {
  font: '700 9px system-ui, sans-serif',
  color: '#f1f1f6',
  outline: 'rgba(0,0,0,0.75)', // dark edge so names read on any floor
  outlineWidth: 2.5,
  gap: 2 // between the name and the bars
};

/** Health and ammo bars drawn above each crab. */
export const BARS = {
  width: 22,
  height: 2.5,
  gap: 1.5,
  offset: 6, // gap above the body
  hp: '#57cc6b', // health (the heal krill is a lighter green)
  ammo: '#e63946', // ammo (the fury claw is a lighter red)
  furyWhite: [0.5, 0.8], // ammo bar while fury is on: pulses smoothly between these blends of `ammo` with white (0 = normal red, 1 = white)
  furyPulseHz: 2, // fury pulses per second
  furyHalo: 5, // glow around the ammo bar at the light end of the pulse (none at the dark end)
  back: 'rgba(0,0,0,0.6)',
  blinkHz: 8 // the ammo bar blinks at this rate while Space is held but the crab cannot spin
};

/** Health bar heal animation (scenes/heal-trail.js): the healed part shows light green, then settles. */
export const HEAL_FX = {
  color: '#b8f7c2', // the newly healed part of the bar
  shine: 'rgba(255,255,255,0.75)', // highlight sweeping along that part while it is light
  shineHz: 2.5, // sweeps per second
  fillSpeed: 0.5, // refill speed, in max health per second (a 10% heal fills in 0.2 s)
  hold: 0.5 // seconds the healed part stays light green after it filled up
};

/** Attack preview drawn while a mouse button is held (the attack starts on release). */
export const PREVIEW = {
  color: 'rgba(255,255,255,0.22)', // ready: releasing attacks
  blocked: 'rgba(255,255,255,0.07)', // cooldown or spinning: releasing does nothing
  noAmmo: 'rgba(255,92,120,0.3)' // not enough ammo for that attack
};

/** A stabbed crab is lifted off the ground for the whole stun and regains control on landing. */
export const LIFT = {
  height: 28, // peak height of the jump, in game units
  scale: 0.35, // extra size at the peak (+35%): the crab seems to come towards the camera
  shadow: 'rgba(0,0,0,0.45)'
};

/**
 * What each game event sounds like: the only place that links gameplay to sound.
 * Values are sound names: a procedural preset from core/sfx.js, or a file from AUDIO_FILES.
 * Use { name, volume } to adjust one sound. Gameplay code only emits the events.
 * @type {Record<string, import('./core/audio.js').SoundRef>}
 */
export const SOUND_EVENTS = {
  'ui:action': 'select', // any menu button
  'crab:attack': { name: 'jump', volume: 0.4 },
  'crab:hit': 'hit',
  'pickup:collected': 'powerup',
  'crab:death': 'explosion'
};

/**
 * Audio files, loaded at boot (relative to index.html). A file named like a preset replaces it,
 * e.g. { coin: './assets/coin.wav' }. Music tracks are played with game.audio.music.play(name).
 * @type {Record<string, string>}
 */
export const AUDIO_FILES = {};
