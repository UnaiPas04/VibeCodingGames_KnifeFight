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
  speed: 85, // units per second, before multipliers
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
 * Mouse attacks share one cooldown; the spin is held with Space.
 * Speed bonuses (spin, slash hit, outer ring) add up as shares of the crab's base speed.
 */
export const ATTACKS = {
  cooldown: 0.8, // seconds between any two mouse attacks
  buffer: 0.25, // an attack released this many seconds before it is allowed still fires when it is
  stab: {
    cost: 25, // ammo
    duration: 0.28, // knife out and back; the attacker cannot move meanwhile
    extend: 2.2, // travel distance, in knife lengths (so it grows with knife size)
    damage: 8,
    stun: 0.3 // the victim cannot move nor attack for this long
  },
  slash: {
    cost: 15,
    duration: 0.18,
    arc: 2.2, // radians swept in front of the crab
    extend: 0.8, // pushes the knife out: less reach than the stab
    damage: 5,
    speedBonus: 0.4, // +40% speed for the attacker on a hit...
    bonusTime: 0.3 // ...for this long
  },
  spin: {
    turnTime: 0.1, // seconds per full turn; one ammo payment per turn
    costPerTurn: 4,
    minAmmo: 20, // after running dry, ammo needed before Space spins again
    speedBonus: 1.0, // +100% speed while spinning
    damage: 1 // per knife contact (about one per turn on a crab in reach)
  }
};

export const AMMO = {
  max: 100,
  reload: 20 // ammo per second, before multipliers
};

export const PICKUPS = {
  radius: 5,
  heal: { amount: 0.1, color: '#57cc6b' }, // green krill: +10% of max health
  fury: { reloadBonus: 1.0, duration: 3, color: '#e63946' }, // red claw: +100% reload for 3 s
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
 * Bot difficulty presets, picked in the title menu. The first one listed comes first in the menu.
 * thinkMin/thinkMax: seconds between decisions. aimError: radians of random aim error.
 * attackChance / spinChance: chance per decision to attack when in reach / to spin when close.
 */
export const BOT_LEVELS = {
  easy: { thinkMin: 0.35, thinkMax: 0.7, aimError: 0.6, attackChance: 0.3, spinChance: 0.05 },
  normal: { thinkMin: 0.15, thinkMax: 0.35, aimError: 0.25, attackChance: 0.55, spinChance: 0.12 },
  hard: { thinkMin: 0.08, thinkMax: 0.18, aimError: 0.08, attackChance: 0.8, spinChance: 0.2 }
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
  hp: '#57cc6b', // same green as the heal krill
  ammo: '#e63946', // same red as the fury claw
  back: 'rgba(0,0,0,0.6)',
  blinkHz: 8 // the ammo bar blinks at this rate while Space is held but the crab cannot spin
};

/** Attack preview drawn while a mouse button is held (the attack starts on release). */
export const PREVIEW = {
  color: 'rgba(255,255,255,0.22)', // ready: releasing attacks
  blocked: 'rgba(255,255,255,0.07)' // cooldown, not enough ammo or spinning: releasing does nothing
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
