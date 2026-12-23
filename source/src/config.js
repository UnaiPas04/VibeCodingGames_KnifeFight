// Every tunable value lives here, so a retune is a one-line change.
// The crab color palette is data: source/assets/data/palette.json (edit it with npm run palette).
// Rule: exported constants, and the keys inside each of them, in alphabetical order
// (tests/config.test.js checks it).

import palette from '../assets/data/palette.json' with { type: 'json' };
import { paletteToHex } from './core/color.js';

/** Lobby limit (MATCH.maxCrabs). Declared first because CRAB_COLORS, earlier in the alphabet, needs it. */
const MAX_CRABS = 10;

export const AMMO = {
  max: 100,
  reload: 20 // ammo per second, before multipliers
};

/** Circular arena, in game units. Zones are fractions of the radius. */
export const ARENA = {
  centerColor: '#24304a',
  centerZone: 0.3, // heals and furies drop inside this fraction of the radius
  edge: '#5a6a8a',
  floor: '#1d2433',
  radius: 168,
  ringColor: '#2e2c1e',
  ringInner: 0.8, // the outer ring starts at this fraction of the radius
  ringLane: 'rgba(255,209,102,0.35)', // dashed line that marks the fast ring
  ringSpeedBonus: 0.7, // +70% of base speed while inside the outer ring
  x: 320, // center x
  y: 180 // center y
};

/** The arm and claw that hold the knife (drawing only): the arm stretches as the knife goes out. */
export const ARM = {
  mouth: 0.75, // half the opening of the claw around the knife handle, in radians
  pincer: 3.6, // claw radius
  root: 0.55, // where the arm leaves the body: radians to the side of the knife
  width: 2.6
};

/**
 * Mouse attack cooldowns: after any stab or slash, the next stab waits stab.cooldown and the next
 * slash waits slash.cooldown (both counted from the start of the last attack). Spin: mouse wheel.
 * Speed bonuses (spin, slash hit, outer ring) add up as shares of the crab's base speed.
 */
export const ATTACKS = {
  buffer: 0.25, // an attack released this many seconds before it is allowed still fires when it is
  slash: {
    arc: (120 * Math.PI) / 180, // cone swept in front of the crab: 120 degrees
    bonusTime: 0.3, // seconds the speed bonus and the shield of an uncharged slash hit last
    chargeArc: 0.5, // aiming longer (holding the button) adds up to +50% cone (120 -> 180 degrees)...
    chargeBonusTime: 1, // ...up to +100% time for the hit's speed bonus and shield (0.3 -> 0.6 s)...
    chargeReach: 0.5, // ...and up to +50% reach...
    chargeTime: 2, // ...both growing evenly until this many seconds of aiming
    cooldown: 0.48, // seconds since the last mouse attack before a slash (0.6 of the stab's)
    cost: 19.5, // ammo
    damage: 6.825, // 0.35 damage per ammo
    duration: 0.18,
    extend: 1.4, // pushes the knife out for most of the sweep: less reach than the stab
    shield: 0.5, // a hit also wraps the attacker in a bubble that takes 50% less damage, for bonusTime (does not stack with the shield card: the stronger one counts)
    speedBonus: 0.5 // +50% speed for the attacker on a hit, for bonusTime
  },
  spin: {
    costPerTurn: 4, // ammo
    damage: 1.4, // per knife contact (about one per turn on a crab in reach): 0.35 damage per ammo, the same as the slash
    minAmmo: 20, // after running dry, ammo needed before the spin starts again
    speedBonus: 1.0, // +100% speed while spinning
    turnTime: 0.1 // seconds per full turn; one ammo payment per turn
  },
  stab: {
    chargeReach: 0.75, // aiming longer (holding the button) adds up to +75% reach...
    chargeTime: 2, // ...growing evenly until this many seconds of aiming
    cooldown: 0.8, // seconds since the last mouse attack before a stab
    cost: 32.5, // ammo
    damage: 16.25, // 0.5 damage per ammo: the hardest attack to land hits hardest
    duration: 0.28, // knife out and back; the attacker cannot move meanwhile
    extend: 3.37, // travel distance, in knife lengths (so it grows with knife size); reach ~71 with the base knife, uncharged
    stun: 0.3 // the victim cannot move nor attack for this long
  }
};

/**
 * Audio files, loaded at boot (relative to index.html). A file named like a preset replaces it,
 * e.g. { coin: './assets/coin.wav' }. Music tracks are played with game.audio.music.play(name).
 * @type {Record<string, string>}
 */
export const AUDIO_FILES = {};

/** Health and ammo bars drawn above each crab. */
export const BARS = {
  ammo: '#e63946', // ammo (the fury claw is a lighter red)
  back: 'rgba(0,0,0,0.6)',
  blinkHz: 8, // the ammo bar blinks at this rate while the spin is wanted but the crab cannot spin
  furyHalo: 5, // glow around the ammo bar at the light end of the pulse (none at the dark end)
  furyPulseHz: 2, // fury pulses per second
  furyWhite: [0.5, 0.8], // ammo bar while fury is on: pulses smoothly between these blends of `ammo` with white (0 = normal red, 1 = white)
  gap: 1.5,
  height: 2.5,
  hp: '#57cc6b', // health (the heal krill is a lighter green)
  offset: 6, // gap above the body
  width: 22
};

/** Bot behaviour shared by every difficulty. */
export const BOT = {
  healBelow: 0.5, // goes for heals under this share of max health
  keepDistance: 14, // gap they try to keep from body edge to body edge
  spinMax: 1.2, // seconds a bot holds a spin: between spinMin and spinMax
  spinMin: 0.5
};

/**
 * Bot difficulty presets, picked per bot in the room.
 * order: place in the difficulty menus. thinkMin/thinkMax: seconds between decisions.
 * aimError: radians of random aim error. attackChance / spinChance: chance per decision to attack
 * when in reach / to spin when close. moves: walks around (false: stays put). armed: has a knife
 * (false: cannot hurt, spin or attack). static and unarmed are practice targets.
 */
export const BOT_LEVELS = {
  easy: { aimError: 0.6, armed: true, attackChance: 0.3, moves: true, order: 1, spinChance: 0.05, thinkMax: 0.7, thinkMin: 0.35 },
  hard: { aimError: 0.08, armed: true, attackChance: 0.8, moves: true, order: 3, spinChance: 0.2, thinkMax: 0.18, thinkMin: 0.08 },
  normal: { aimError: 0.25, armed: true, attackChance: 0.55, moves: true, order: 2, spinChance: 0.12, thinkMax: 0.35, thinkMin: 0.15 },
  static: { aimError: 0, armed: false, attackChance: 0, moves: false, order: 4, spinChance: 0, thinkMax: 1, thinkMin: 0.5 },
  unarmed: { aimError: 0, armed: false, attackChance: 0, moves: true, order: 5, spinChance: 0, thinkMax: 0.5, thinkMin: 0.25 }
};

/** Mouse controls that are not plain buttons. */
export const CONTROLS = {
  wheelSpinHold: 0.25 // seconds of spin each mouse wheel movement gives: keep turning the wheel to keep spinning
};

export const CRAB = {
  accel: 900, // units per second squared
  botColor: '#8a8a96', // every bot is this grey (the palette is for people only)
  deathFade: 0.6, // seconds a dead crab stays visible
  maxHp: 200, // much larger than any single hit: kills should be hard before upgrades
  radius: 9, // body radius
  speed: 59.5 // units per second, before multipliers (calm on purpose: upgrades raise it later)
};

/** Crab colors players choose from in the room, as '#rrggbb' (from palette.json, checked at load). */
export const CRAB_COLORS = paletteToHex(palette, MAX_CRABS);

/** Health bar damage animation (scenes/hp-trail.js): the lost part shows red, then drains away. */
export const DAMAGE_FX = {
  color: '#ff4d5e', // the part of the bar a hit just took
  drainSpeed: 0.5, // after the hold it shrinks at this speed, in max health per second
  hold: 0.5 // seconds the red part stays after the last hit
};

/** Unique id of this game: storage prefix and P2P appId. Set by the new-2d-game skill. */
export const GAME_ID = 'knife-fight-q7m2';

/** Health bar heal animation (scenes/hp-trail.js): the healed part shows light green, then settles. */
export const HEAL_FX = {
  color: '#b8f7c2', // the newly healed part of the bar
  fillSpeed: 0.5, // refill speed, in max health per second (a 10% heal fills in 0.2 s)
  hold: 0.5, // seconds the healed part stays light green after it filled up
  shine: 'rgba(255,255,255,0.75)', // highlight sweeping along that part while it is light
  shineHz: 2.5 // sweeps per second
};

export const KEYS = {
  confirm: ['Enter', 'Space'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  pause: ['Escape', 'KeyP'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW']
};

export const KNIFE = {
  color: '#d9dde6',
  gap: 1, // distance from the body edge to the knife base
  length: 14, // blade length at knife size 1 (cyan knife cards scale it)
  restDamage: 0.5, // walking into an idle knife still hurts a little
  width: 3 // blade thickness, counts for hits
};

/** A stabbed crab is lifted off the ground for the whole stun and regains control on landing. */
export const LIFT = {
  height: 28, // peak height of the jump, in game units
  scale: 0.35, // extra size at the peak (+35%): the crab seems to come towards the camera
  shadow: 'rgba(0,0,0,0.45)'
};

export const MATCH = {
  botLevel: 'normal', // difficulty of a newly added bot, a key of BOT_LEVELS
  bots: 3, // bots in the local ?scene=play shortcut
  endDelay: 1.5, // seconds between the last kill and the result screen
  maxCrabs: MAX_CRABS, // lobby limit: people plus bots in one match
  nameLength: 14, // longest player or bot name
  spawnRadius: 0.6 // crabs start on a circle of this fraction of the arena radius
};

/** Names drawn above the bars. */
export const NAMES = {
  color: '#f1f1f6',
  font: '700 9px system-ui, sans-serif',
  gap: 2, // between the name and the bars
  outline: 'rgba(0,0,0,0.75)', // dark edge so names read on any floor
  outlineWidth: 2.5
};

/** Standard gamepad mapping: 0 = A, 1 = B, 9 = Start, 12-15 = d-pad. */
export const PAD = {
  confirm: [0],
  down: [13],
  left: [14],
  pause: [9],
  right: [15],
  up: [12]
};

export const PICKUPS = {
  centerEvery: 3.5, // seconds between center drops
  centerMax: 3, // most items waiting in the center at once
  fury: { color: '#ff8c96', duration: 3, reloadBonus: 1.0 }, // red claw: +100% reload for 3 s (lighter than the ammo bar)
  furyChance: 0.4, // share of center drops that are furies (the rest are heals)
  glowBlur: { fury: 10.5, heal: 8.4 }, // glow size at its brightest, per item
  glowHz: 1.25, // pulses per second of the glow around items on the floor (smooth, a sine)
  heal: { amount: 0.15, color: '#a6f2b2' }, // green krill: +15% of max health (lighter than the health bar)
  radius: 5
};

/** Attack preview drawn while a mouse button is held (the attack starts on release). */
export const PREVIEW = {
  blocked: 'rgba(255,255,255,0.07)', // cooldown or spinning: releasing does nothing
  color: 'rgba(255,255,255,0.22)', // ready: releasing attacks
  noAmmo: 'rgba(255,92,120,0.3)' // not enough ammo for that attack
};

/** Bubble drawn around a crab while a shield is on (slash hit). */
export const SHIELD = {
  edge: 'rgba(150,240,255,0.75)',
  fill: 'rgba(80,220,255,0.25)', // cyan, see-through
  pad: 5 // gap between the body and the bubble
};

/**
 * What each game event sounds like: the only place that links gameplay to sound.
 * Values are sound names: a procedural preset from core/sfx.js, or a file from AUDIO_FILES.
 * Use { name, volume } to adjust one sound. Gameplay code only emits the events.
 * @type {Record<string, import('./core/audio.js').SoundRef>}
 */
export const SOUND_EVENTS = {
  'crab:attack': { name: 'jump', volume: 0.4 },
  'crab:death': 'explosion',
  'crab:hit': 'hit',
  'pickup:collected': 'powerup',
  'ui:action': 'select' // any menu button
};

export const TITLE = 'Knife Fight';

export const VIEW = {
  background: '#14141f',
  height: 360,
  pixelArt: false, // smooth scaling: crabs and knives rotate freely
  width: 640
};
