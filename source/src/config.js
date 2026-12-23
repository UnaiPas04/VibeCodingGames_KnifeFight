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

/**
 * Circular arena, in game units: a sand island in a ring of water (the fast outer ring). The
 * island grows and shrinks with the tide, so the fast ring gets narrower and wider. Zones are
 * fractions of the radius.
 */
export const ARENA = {
  centerColor: '#a8895a', // darker sand where heals and furies drop
  centerZone: 0.3, // heals and furies drop inside this fraction of the radius
  edge: '#4a5a70', // rocks around the water
  floor: '#b8996a', // sand
  foam: 'rgba(235,248,255,0.6)', // shoreline where the sand meets the water
  grains: { color: 'rgba(90,64,34,0.28)', count: 160, seed: 7 }, // specks on the sand (drawing only; the same every match)
  radius: 168,
  ringColor: '#1f5d84', // water
  ringInner: 0.8, // the outer ring (water) starts at this fraction of the radius, on average (see tide)
  ringSpeedBonus: 0.7, // +70% of base speed while inside the outer ring
  tide: { amount: 0.1, period: 18 }, // the shore moves this fraction of the radius in and out (0.7 to 0.9), once every period seconds of combat
  waves: { amp: 3, count: 7, foamGap: 5, speed: 1.4 }, // shoreline waves (drawing only): height, big waves around the island (small ones: twice as many plus 3), gap of the outer foam line, speed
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

/**
 * Phase C: after each trial ranking, one card per player is dealt (never two alike); players
 * pick one each in ranking order and the last one gets the card nobody took. Bots pick at random.
 * kinds: each card's group, how many items it can show (min-max, drawn per card), what one item
 * does (per) and its color. Upgrades are permanent, except the bubble (one round).
 */
export const CARDS = {
  artHeight: 46, // card picture size, in pixels
  artWidth: 84,
  botWaitMax: 1.6, // bots pick a random card after a random wait, in seconds
  botWaitMin: 0.7,
  doneTime: 2.5, // seconds the picked cards stay on screen before combat resumes
  groups: {
    food: { border: '#6ee07a', chance: 0.3 }, // border color, and chance of each card being of this group
    punishment: { border: '#9aa0ab', chance: 0.3 },
    upgrade: { border: '#ffd166', chance: 0.4 }
  },
  kinds: {
    bubble: { color: '#5ce1ff', group: 'upgrade', max: 1, min: 1, per: 0.5 }, // share of damage not taken until the next trial (the slash bubble does not stack: the stronger counts)
    chains: { color: '#9aa0ab', group: 'punishment', max: 1, min: 1, per: 5 }, // seconds without moving nor attacking at the start of the next combat
    'cyan-knife': { color: '#5ce1ff', group: 'upgrade', max: 3, min: 1, per: 0.15 }, // knife size (and reach) per knife
    'golden-claw': { color: '#ffd166', group: 'upgrade', max: 3, min: 1, per: 0.07 }, // move speed per claw
    'golden-krill': { color: '#ffd166', group: 'upgrade', max: 1, min: 1, per: 0.3 }, // max health (share of the base one), also healed
    'green-knife': { color: '#6ee07a', group: 'upgrade', max: 3, min: 1, per: 0.05 }, // share of the damage dealt healed, per knife
    'green-krill': { color: '#6ee07a', group: 'food', max: 5, min: 2, per: 0.1 }, // share of max health healed per krill
    'red-claw': { color: '#ff5c5c', group: 'upgrade', max: 3, min: 1, per: 0.07 }, // reload speed per claw
    'red-knife': { color: '#ff5c5c', group: 'upgrade', max: 3, min: 1, per: 0.1 }, // damage per knife
    'rotten-krill': { color: '#8a8f6a', group: 'punishment', max: 3, min: 1, per: 0.1 } // share of max health lost per krill (never kills: 1 health is left)
  },
  pickTime: 10 // seconds each player has to pick; then a random card is picked for them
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

/**
 * The match cycle: Phase A combat, then a Phase B trial (combat paused), then the trial ranking,
 * then combat again, until one crab is left (Phase C, the card pick, will go after the ranking).
 */
export const ROUNDS = {
  combatTime: 20, // seconds of combat before each trial
  rankingTime: 3.5 // seconds the trial ranking stays on screen before combat resumes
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
  'card:food': 'powerup', // anyone picks a card (everyone hears it)
  'card:punishment': 'lose',
  'card:upgrade': 'coin',
  'crab:attack': { name: 'jump', volume: 0.4 },
  'crab:death': 'explosion',
  'crab:hit': 'hit',
  'pickup:collected': 'powerup',
  'trial:done': 'powerup', // a player only hears their own trial events
  'trial:hit': 'coin',
  'trial:miss': { name: 'hit', volume: 0.5 },
  'ui:action': 'select' // any menu button
};

export const TITLE = 'Knife Fight';

/**
 * Phase B trials. Everyone plays the same one at once; reaching its goal enters the ranking
 * (the first to finish ranks first). The trial ends when all but one finished, or at maxTime.
 * Trials are drawn left of center (layout.x): the progress panel is on the right.
 */
export const TRIALS = {
  aim: {
    // A knife swings across the target, edge to edge, fast at first and slower over time; a click
    // throws it. Inside the golden krill at the center: a hit.
    botHit: { easy: 0.3, hard: 0.55, normal: 0.4, static: 0.2, unarmed: 0.2 }, // bots: chance that a throw hits, per difficulty
    botWaitMax: 0.9, // bots: seconds from their knife coming back to the throw, between min and max
    botWaitMin: 0.25,
    drop: 0.08, // seconds a thrown knife takes to reach the target (drawing only)
    goal: 4, // hits to finish
    hitPause: 0.4, // a hit knife stays in the krill this long before the next knife comes
    hitZone: 0.18, // the krill: a throw within this fraction of the target radius from the center hits
    missLock: 0.5, // a missed knife stays stuck in the target this long: no throws meanwhile
    swingEnd: 0.45, // swings per second (edge to edge and back) late in the trial...
    swingFall: 6, // ...falling from swingStart with this time constant, in seconds
    swingStart: 1.3,
    target: {
      hover: 24, // height of the swinging knife above its line
      knife: 30, // blade length, drawn
      miss: '#ff7a7a', // blade of a missed knife, while it is stuck
      radius: 105,
      rings: ['#e9e1c8', '#b8432f'], // alternating ring colors, outside in
      x: 225, // left of center: the progress panel is on the right
      y: 190
    }
  },
  countFont: '800 40px system-ui, sans-serif', // the 3-2-1 before a trial starts
  current: {
    // Cross a strip of sand (WASD) to grab the golden krill on the other side while a stream
    // pushes you sideways; touching a sea urchin sends you back to the start of that crossing.
    botFail: { easy: 0.45, hard: 0.15, normal: 0.3, static: 0.5, unarmed: 0.5 }, // bots: chance that a crossing ends on an urchin
    botTimeMax: 3.3, // bots: seconds per crossing (an urchin costs half of it), between min and max
    botTimeMin: 2.3,
    crabRadius: 7,
    goal: 4, // crossings to finish (each one goes the other way)
    speed: 95, // the crab's speed on the sand
    stream: 60, // strongest sideways push of the stream
    streamHz: 0.3, // the stream turns this many times per second; each row of sand is a bit later
    strip: { h: 210, w: 200, x: 225, y: 190 }, // the strip of sand (center and size)
    urchinRadius: 7,
    urchins: 7 // sea urchins per crossing (the same for everyone)
  },
  dim: 'rgba(8,8,16,0.72)', // over the paused arena
  fishing: {
    // Golden krill swim fast around a circle; the first to click one catches it (shared by everyone).
    // Each player sees the others' knives where their pointers are.
    botMiss: { easy: 0.6, hard: 0.25, normal: 0.4, static: 0.7, unarmed: 0.7 }, // bots: chance that a click misses
    botWaitMax: 1.3, // bots: seconds between their clicks, between min and max
    botWaitMin: 0.5,
    catchRadius: 12, // a click this close to a krill catches it
    cooldown: 0.45, // seconds between two clicks of one player
    goal: 4, // krill to finish
    krill: 5, // krill swimming at once
    pond: { lane: 88, radius: 118, water: '#1a4766', x: 225, y: 190 }, // the water, and the circle the krill swim along
    respawn: 0.9, // a caught krill is replaced by a new one after this
    ripple: 0.5, // seconds a click's ripple lasts (drawing only)
    speedMax: 2.3, // radians per second along the circle, each krill its own, either way
    speedMin: 1.2,
    stuck: 0.6 // the catcher's knife shows in the krill this long (drawing only)
  },
  gold: '#ffd166', // golden krill, the trial prize
  intro: 1.5, // seconds the trial is shown before it starts (clicks do nothing yet)
  kinds: ['fishing', 'aim', 'pairs', 'current', 'simon', 'reflex'], // every trial, in menu order (the room admin picks which ones play)
  layout: { countY: 34, prizeY: 342, x: 225 }, // countdown and won-krill row, above and below every trial
  maxTime: 30, // a trial ends after this many seconds of play even if players are missing
  pairs: {
    // A board of 8 face-down cards, 4 krill colors twice each: flip two, equal ones go away.
    // Clearing a board gives boardPrize golden krill and deals a new one (different for each player).
    boardPrize: 2,
    botMatch: { easy: 0.35, hard: 0.7, normal: 0.5, static: 0.3, unarmed: 0.3 }, // bots: chance that their two flips are a pair
    botWaitMax: 1.1, // bots: seconds between two turns, between min and max
    botWaitMin: 0.5,
    card: { gap: 8, h: 66, w: 46, x: 225, y: 190 }, // 4 columns, 2 rows, around (x, y)
    colors: ['#ff6b6b', '#4dabf7', '#69db7c', '#da77f2'], // the 4 krill colors
    goal: 4, // golden krill to finish (two boards)
    show: 0.7 // a wrong pair stays face up this long (the next flip closes it at once)
  },
  reflex: {
    // "Wait..." until a random moment, then "Click!": click as soon as it shows. Clicking before
    // it shows locks you out for a while and the wait starts again.
    bots: {
      easy: { early: 0.2, reactMax: 0.75, reactMin: 0.45 }, // chance of clicking too soon, and reaction time
      hard: { early: 0.05, reactMax: 0.36, reactMin: 0.22 },
      normal: { early: 0.1, reactMax: 0.5, reactMin: 0.3 },
      static: { early: 0.3, reactMax: 0.9, reactMin: 0.5 },
      unarmed: { early: 0.3, reactMax: 0.9, reactMin: 0.5 }
    },
    delayMax: 2.0, // the krill shows up this long after each wait starts, between min and max (the same for everyone)
    delayMin: 0.7,
    early: 1, // a click before it shows: locked out this long, then a new wait
    font: '800 30px system-ui, sans-serif', // "Wait...", "Click!" and the reaction time
    goal: 4, // krill to finish
    next: 0.5, // after a catch, the next wait starts after this
    spot: { radius: 70, x: 225, y: 190 }, // the patch of sand where "Wait..." and "Click!" show
    waitColor: '#9aa0ab' // "Wait..." (grey); "Click!" is golden
  },
  simon: {
    // A sequence of colored shells lights up; repeat it with clicks. A right sequence gives a
    // golden krill and the next one is one shell longer; a wrong click shows the same one again.
    botSlip: { easy: 0.09, hard: 0.02, normal: 0.05, static: 0.12, unarmed: 0.12 }, // bots: chance that a click is wrong
    botWaitMax: 0.5, // bots: seconds between two clicks, between min and max
    botWaitMin: 0.25,
    colors: ['#ff6b6b', '#4dabf7', '#69db7c', '#ffd43b'], // shells: up, right, down, left
    firstLength: 2, // shells in the first sequence
    gap: 0.12, // dark time between two lit shells
    goal: 4, // sequences to finish
    lit: 0.35, // seconds each shell stays lit while the sequence shows
    pause: 0.5, // after a right or wrong sequence, the next showing starts after this
    shell: { radius: 34, spread: 68, x: 225, y: 190 } // 4 shells this far from (x, y)
  }
};

export const VIEW = {
  background: '#14141f',
  height: 360,
  pixelArt: false, // smooth scaling: crabs and knives rotate freely
  width: 640
};
