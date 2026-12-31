// Every tunable value lives here, so a retune is a one-line change.
// The crab color palette is data: source/assets/data/palette.json (edit it with npm run palette).
// So are the piles of cards: source/assets/data/cards.json (npm run cards).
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
  edge: { foamGap: 4, waves: { amp: 1.1, count: 6, speed: 1 } }, // the wall around the water: a line (lineColor, lineWidth) with waves like the shore's (drawing only: low ones, the wall itself does not move), and a fainter one outside
  floor: '#b8996a', // sand
  foam: 'rgba(235,248,255,0.6)', // foam on the water: the faint lines next to the shore and the wall, and the streaks of the current
  grains: { color: 'rgba(90,64,34,0.28)', count: 265, seed: 7 }, // specks on the sand (drawing only; the same every match)
  lineColor: '#b8c6c8', // the line where the sand meets the water and the one of the wall: one color, so they always match...
  lineWidth: 2, // ...and one thickness: a thicker line looks lighter
  radius: 168,
  ringColor: '#1f5d84', // water
  ringSpeedBonus: 0.7, // +70% of base speed while inside the outer ring (crabs and sea urchins alike)
  tide: { max: 0.95, maxLength: 600, min: 0.1 }, // limits of the tide editor (npm run tide; the tide itself is assets/data/tide.json): largest and smallest island, as a fraction of the radius, and longest loop, in seconds of combat
  view: { scale: 0.95, y: 184 }, // in combat it is drawn this much smaller, with its middle at this height of the canvas: room for the names at the top (drawing only)
  waves: { amp: 3, count: 7, foamGap: 5, speed: 1.4 }, // shoreline waves (drawing only): height, big waves around the island (small ones: twice as many plus 3), gap of the outer foam line, speed
  x: 320, // center x
  y: 180 // center y
};

/** The arm and claw that hold the knife (drawing only): the arm stretches as the knife goes out. */
export const ARM = {
  width: 2.6 // the stretchy arm's thickness when the crab design has no "arm" part (scenes/crab-art.js)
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
    bonusTime: 0.3, // seconds the speed bonus and the bubble shield (the bubble card's, CARDS.kinds.bubble) of an uncharged slash hit last
    chargeArc: 0.5, // aiming longer (holding the button) adds up to +50% cone (120 -> 180 degrees)...
    chargeBonusTime: 1, // ...up to +100% time for the hit's speed bonus and shield (0.3 -> 0.6 s)...
    chargePush: 2, // ...up to +200% push distance (12 -> 36)...
    chargeReach: 0.5, // ...and up to +50% reach...
    chargeTime: 1.2, // ...all growing evenly until this many seconds of aiming (faster than the stab)
    cooldown: 0.48, // seconds since the last mouse attack before a slash (0.6 of the stab's)
    cost: 19.5, // ammo
    damage: 6.825, // 0.35 damage per ammo
    duration: 0.18,
    extend: 1.4, // pushes the knife out for most of the sweep: less reach than the stab
    push: 12, // a hit pushes the victim this far from where the attacker started the slash (a crab's body is 18 across)
    pushTime: 0.2, // seconds the push lasts, whatever its distance: the victim cannot walk meanwhile, but aims and attacks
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
  spinMin: 0.5,
  urchinGap: 22 // they steer away from urchins closer than this, from body edge to body edge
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
 * Phase C: after each trial ranking, 1 to 3 cards per player are dealt; players pick one at a time
 * in ranking order, as many rounds as cards each, and the last pick is the card nobody took. Bots
 * pick at random. The cards come from three piles, one per group; how many of each card they have
 * and how likely each pile is are data: assets/data/cards.json (edit it with npm run cards).
 * kinds: each card's group, how many items it can show (min-max, drawn per card), what one item
 * does (per), its color, and how long it lasts as the card tells it (instant, permanent or round:
 * until the next trial; the effects themselves are in systems/cards.js).
 */
export const CARDS = {
  art: {
    halo: 10, // glow around every picture, in its color (blur, in pixels)
    icon: 1.4, // cards with one picture of their own (anchor, bubble, chains, target): times their design size
    item: { claw: 1.05, knife: 23, knifeWidth: 1.7, krill: 10 }, // size of each item: claw (times its design size), knife length (and how many times wider than the knife in the game), krill radius (pixels)
    single: 2, // an item alone on its card (golden krill) is this many times bigger
    spread: { x: 27, y: 20 } // items sit like the dots of a die, this far from the middle (pixels)
  },
  artHeight: 80, // card picture size, in pixels (the card's own size: --card in style.css)
  artWidth: 104,
  back: {
    // The back of the cards: a pattern inside a frame and a "?" on a disc. Sizes are for a card this wide; others scale.
    discRadius: 14, // behind the "?"
    font: '800 21px system-ui, sans-serif', // the "?"
    frameInset: 4, // from the card's edge to the frame
    pairs: '#4fa3ff', // the color of the pairs trial's back; a prize card's is its group's border color
    patternStep: 9.5, // the width of a scale
    shares: { border: 2, bottom: 0.1, disc: 0.08, frame: 0.45, pattern: 0.3, top: 0.26 }, // dark like the front of the cards, with scales: how much of its color each part has over `face`; the border (in pixels) and the "?" have all of it
    width: 46
  },
  botWaitMax: 1.6, // bots pick a random card (a punishment only if nothing else is left) after a random wait, in seconds
  botWaitMin: 0.7,
  doneTime: 2.5, // seconds the picked cards stay on screen before combat resumes
  face: '#1b1b2a', // the front of the cards drawn on a canvas (the tutorial's and the pairs trial's; the HTML ones: --panel-solid), and the base of their back
  flip: { gap: 0.1, start: 0.4, time: 0.3 }, // the pick starts with the cards face down: after `start` s they turn over, one every `gap` s, each in `time` s; then the first turn starts
  groups: {
    food: { border: '#6ee07a' }, // border color
    punishment: { border: '#b1b8c5' },
    upgrade: { border: '#ffd166' }
  },
  hover: { maxScale: 1.6, scale: 1.12, time: 0.12 }, // the card under the pointer (prize cards and the pairs trial) grows this much, in this many seconds; prize cards made smaller to fit grow more, up to maxScale
  kinds: {
    anchor: { color: '#5ce1ff', group: 'upgrade', lasts: 'round', max: 1, min: 1, per: 1 }, // no pushes nor stuns until the next trial (on or off: per is not used)
    bubble: { color: '#5ce1ff', group: 'upgrade', lasts: 'round', max: 1, min: 1, per: 0.5 }, // share of damage not taken with the bubble shield on: until the next trial with the card, for a moment after a slash hit (the same shield: never two at once)
    chains: { color: '#b1b8c5', group: 'punishment', lasts: 'round', max: 1, min: 1, per: 5 }, // seconds without moving (attacks still work) at the start of the next combat
    'cyan-knife': { color: '#5ce1ff', group: 'upgrade', lasts: 'permanent', max: 5, min: 2, per: 0.09 }, // knife size (and reach) per knife
    'golden-claw': { color: '#ffd166', group: 'upgrade', lasts: 'permanent', max: 5, min: 2, per: 0.042 }, // move speed per claw
    'golden-krill': { color: '#ffd166', group: 'upgrade', lasts: 'permanent', max: 1, min: 1, per: 0.3 }, // max health (share of the base one), also healed
    'green-knife': { color: '#6ee07a', group: 'upgrade', lasts: 'permanent', max: 5, min: 2, per: 0.03 }, // share of the damage dealt healed, per knife
    'green-krill': { color: '#6ee07a', group: 'food', lasts: 'instant', max: 5, min: 2, per: 0.1 }, // share of max health healed per krill
    'red-claw': { color: '#ff5c5c', group: 'upgrade', lasts: 'permanent', max: 5, min: 2, per: 0.042 }, // reload speed per claw
    'red-knife': { color: '#ff5c5c', group: 'upgrade', lasts: 'permanent', max: 5, min: 2, per: 0.06 }, // damage per knife
    'rotten-krill': { color: '#b1b8c5', group: 'punishment', lasts: 'instant', max: 5, min: 2, per: 0.06 }, // share of max health lost per krill (never kills: 1 health is left)
    target: { color: '#b1b8c5', group: 'punishment', lasts: 'round', max: 1, min: 1, per: 0.25 } // share of extra damage taken until the next trial (of what the bubble shield lets through: with both, 0.5 x 1.25 = 62.5%)
  },
  maxCopies: 99, // most copies of a card in its pile
  perPlayer: 1, // cards each player picks, unless the room admin picks another of perPlayerOptions
  perPlayerOptions: [1, 2, 3],
  pickTime: 10, // seconds each player has to pick; then a random card is picked for them
  takenAlpha: 0.45, // a taken card stays in its place, this see-through
  urgentTime: 3 // your last seconds to pick: a big 3, 2, 1 and the time bar blinks in orange
};

/** Mouse controls that are not plain buttons. */
export const CONTROLS = {
  wheelSpinHold: 0.25 // seconds of spin each mouse wheel movement gives: keep turning the wheel to keep spinning
};

export const CRAB = {
  accel: 900, // units per second squared
  botColor: '#8a8a96', // every bot is this grey (the palette is for people only)
  deathFade: 0.6, // seconds a dead crab stays visible
  legsMaxRate: 2.5, // the walk animation (assets/art/crab.json) plays at 1x at base speed, faster when running, at most this
  maxHp: 200, // much larger than any single hit: kills should be hard before upgrades
  ownRing: 'rgba(255,255,255,0.7)', // ring around the local player's crab (match and trials)
  ownRingGap: 4, // ...this far outside its body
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

/** The happy face a player shows over their crab with a key (scenes/emote-art.js). Sizes in game units, times in seconds. */
export const EMOTE = {
  fade: 0.3, // it disappears over its last seconds
  hop: { by: 0.4, time: 0.26 }, // each press makes it go up and back down to its place, one hop after another: how far, as a share of the bubble's size, and how long a hop takes
  minTop: 20, // closer than this to the top of the screen it goes under the crab instead
  pop: { over: 0.35, time: 0.2 }, // it comes out growing, up to this share past its size
  radius: 11, // of the bubble
  tail: 5, // from the bubble to the tip that points at the crab
  time: 1.8 // on screen since the last press
};

/** Unique id of this game: storage prefix and P2P appId. Set by the new-2d-game skill. It keeps the game's first name: a new id would lose the players' saved settings. */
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
  emote: ['Space'], // combat: a happy face over the crab
  left: ['ArrowLeft', 'KeyA'],
  map: ['KeyM'], // card pick: open or close the map of the arena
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

/** Pictures over a crab in combat while its one-round cards last (anchor, target). With both, they go like the 2 of a die, smaller. Sizes in game units (the crab's body is 9). */
export const MARKS = {
  anchor: {
    color: '#8df0ff',
    halo: { blur: 14, color: '#00d5ff' }, // glow around its edge, as see-through as the edge (blur in screen pixels)
    radius: 7
  },
  edge: { color: '#000000', opacity: 0.5, width: 0.6 }, // around the whole picture, not each piece
  pair: { scale: 0.68, spread: 3.7 }, // with both: how much smaller each one is, and how far from the middle of the crab, across and down (like the 2 of a die: target top right, anchor bottom left)
  target: { color: '#dfe5ee', radius: 7 }
};

export const MATCH = {
  botLevel: 'normal', // difficulty of a newly added bot, a key of BOT_LEVELS
  bots: 3, // bots in the local ?scene=play shortcut
  endDelay: 1.5, // seconds between the last kill and the result screen
  maxCrabs: MAX_CRABS, // lobby limit: people plus bots in one match
  nameLength: 14, // longest player or bot name
  spawnRadius: 0.6 // crabs start on a circle of this fraction of the arena radius
};

/**
 * The animated sea behind the menus (scenes/menu-sea.js). Lengths are in units (the window is
 * `height` units tall), times in seconds; each thing gets its own value between min and max.
 */
export const MENU_SEA = {
  bubbles: { alpha: 0.4, color: '#9fd4f2', count: 26, r: { max: 5, min: 1 }, sway: { by: 5, turns: 3 }, time: { max: 26, min: 12 } }, // time: from the bottom to the top (the big ones are faster)
  // Strips of sea floor, back to front: height of the floor (up) and its hills, and its weeds.
  floors: [
    { color: '#0c2f4d', hills: 9, tall: { max: 190, min: 80 }, up: 34, weeds: 22, wide: { max: 9, min: 4 } },
    { color: '#041424', hills: 7, tall: { max: 230, min: 60 }, up: 14, weeds: 26, wide: { max: 13, min: 5 } }
  ],
  height: 360,
  maxPixels: 1600, // longest side of its picture: larger screens stretch it
  rays: { across: 640, alpha: 0.24, color: '96,178,224', count: 9, lean: { max: 0.5, min: 0.2 }, pulse: { max: 13, min: 7 }, wide: { max: 150, min: 50 } }, // light from the surface: lean is the way sideways per unit down, pulse a cycle from dim to bright; windows narrower than across dim them
  seed: 7, // where everything goes
  shoals: { bob: { by: 4, time: { max: 3.4, min: 2 } }, color: { h: { max: 221, min: 181 }, s: 64, v: { max: 86, min: 50 } }, count: 3, faces: 1, krill: 7, long: 110, nod: { max: 0.46, min: 0.08 }, r: { max: 8, min: 4 }, tall: 46, time: { max: 70, min: 45 }, y: { max: 220, min: 50 } }, // time: to cross the window; color: each krill's own, in HSV: hue and value around a sea blue (201, 64, 68); bob: up and down; nod: how far each one tilts with it, in radians; faces: 1 if the krill art looks right, -1 if left
  sway: { bend: 0.16, joints: 8, ripple: 2.2, time: 7 }, // the weeds: bend is how far the tip goes, as a share of the height; ripple how late it follows the root
  veil: 'rgba(3,16,32,0.6)', // over the frozen arena, behind the pause and result menus
  water: ['#1b5a86', '#0f3a5e', '#08223c', '#041222'] // from the surface to the bottom
};

/** Names drawn above the bars. */
export const NAMES = {
  color: '#f1f1f6',
  font: '700 9px system-ui, sans-serif',
  gap: 2, // between the name and the bars
  height: 10, // of the line, for what goes over it
  outline: 'rgba(0,0,0,0.75)', // dark edge so names read on any floor
  outlineWidth: 2.5
};

/** Standard gamepad mapping: 0 = A, 1 = B, 9 = Start, 12-15 = d-pad. */
export const PAD = {
  confirm: [0],
  down: [13],
  left: [14],
  map: [3],
  pause: [9],
  right: [15],
  up: [12]
};

export const PICKUPS = {
  dropZone: 0.8, // items drop inside this fraction of the island's radius at that moment (it follows the tide)
  every: 2.8, // seconds between drops
  fury: { color: '#ff8c96', duration: 3, reloadBonus: 1.0 }, // red claw: +100% reload for 3 s (lighter than the ammo bar)
  furyChance: 0.4, // share of drops that are furies (the rest are heals)
  glowBlur: { fury: 10.5, heal: 8.4 }, // glow size at its brightest, per item
  glowHz: 1.25, // pulses per second of the glow around items on the floor (smooth, a sine)
  heal: { amount: 0.15, color: '#a6f2b2' }, // green krill: +15% of max health (lighter than the health bar)
  max: 5, // most items waiting on the sand at once
  radius: 5,
  wetFade: { alpha: 0.35, from: 10 } // an item the water reaches is gone; it fades down to `alpha` as the shore gets closer than `from` (drawing only)
};

/** Attack preview drawn while a mouse button is held (the attack starts on release). */
export const PREVIEW = {
  blocked: 'rgba(255,255,255,0.07)', // cooldown or spinning: releasing does nothing
  color: 'rgba(255,255,255,0.22)', // ready: releasing attacks
  noAmmo: 'rgba(255,92,120,0.3)' // not enough ammo for that attack
};

/**
 * The crabs of the room list (ui/crab-avatars.js): each one walks on the spot, turns and stabs at its
 * own pace, between min and max. Sizes in page pixels, times in seconds.
 */
export const ROOM_CRABS = {
  height: 60, // of each crab's picture: taller than its row, so a stab can go over the next ones
  scale: 1.5, // pixels per game unit: a crab's body is 18 units across
  stab: { every: { max: 6, min: 2.5 }, extend: 0.6 }, // one stab in each stretch this long, at any moment of it; extend: how far the knife goes, in knife lengths (shorter than in combat, to fit)
  turn: { by: 0.5, every: { max: 4, min: 1.8 }, time: 0.4 }, // up to this far (radians) from looking right, one turn in each stretch, taking `time`
  walk: { max: 0.9, min: 0.55 }, // speed of the walk animation (1: as in combat)
  width: 74,
  x: 23 // where the crab is, from the left of its picture
};

/**
 * The match cycle: Phase A combat, then a Phase B trial (combat paused), then the trial ranking,
 * then combat again, until one crab is left (Phase C, the card pick, will go after the ranking).
 */
export const ROUNDS = {
  combatTime: 20, // seconds of combat before each trial, unless the room admin picks another of combatTimes
  combatTimes: [10, 15, 20, 30, 45, 60], // combat lengths the room admin can pick
  rankingTime: 3.5 // seconds the trial ranking stays on screen before combat resumes
};

/** The scenery of the trials and the card pick (scenes/trials/scenery.js, scenes/deep-sea.js). */
export const SCENERY = {
  colors: { cream: '#fff0d2', deep: '#04202f', gold: '#e9b95c', ink: '#3b2416', kelp: '#3f8052', waterDeep: '#136070' }, // sand and shallow water: ARENA
  font: '"Fredoka", system-ui' // of the words and numbers drawn on the canvas (its file: style.css)
};

/** The bubble around a crab while its shield is on (the bubble card's or a slash hit's: the same). Its look is the card's picture, assets/art/bubble.json. */
export const SHIELD = {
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
  'ui:action': 'select', // any menu button
  'urchin:sting': 'hit'
};

export const TITLE = 'Crab Stab';

/** Side panel of the trials and the card pick (ui/round-hud.js); its pictures are also in the results (ui/portraits.js). */
export const TRIAL_PANEL = {
  crabRadius: 10, // body radius of the crab next to each name, in pixels
  crabSize: 30 // side of its picture, in pixels (room for the claws)
};

/**
 * Phase B trials. Everyone plays the same one at once; reaching its goal enters the ranking
 * (the first to finish ranks first). The trial ends when all but one finished, or at maxTime.
 * Trials are drawn left of center (layout.x): the progress panel is on the right.
 */
export const TRIALS = {
  aim: {
    // A knife swings across the target, edge to edge along a line at a random angle (a new one per
    // knife), fast at first and slower over time; a click throws it. Inside the golden krill at the
    // center: a hit. The others' knives show where they land.
    botHit: { easy: 0.3, hard: 0.55, normal: 0.4, static: 0.2, unarmed: 0.2 }, // bots: chance that a throw hits, per difficulty
    botHitAim: 0.7, // bots: a throw meant to hit waits until the knife is within this share of the hit zone (wide enough not to be skipped between two steps)
    botMissAim: 2, // bots: a throw meant to miss waits until the knife is at least this many hit zones from the center
    botWaitMax: 0.9, // bots: seconds from their knife coming back to the throw, between min and max
    botWaitMin: 0.25,
    drop: 0.08, // seconds a thrown knife takes to reach the target (drawing only)
    goal: 4, // hits to finish
    hitPause: 0.4, // a hit knife stays in the krill this long before the next knife comes
    hitZone: 0.18, // the krill: a throw within this fraction of the target radius from the center hits
    missLock: 0.5, // a missed knife stays stuck in the target this long: no throws meanwhile
    rivalAlpha: 0.55, // the others' landed knives: see-through...
    rivalFade: 0.4, // ...then fade out over this many seconds
    rivalShow: 1.2, // ...shown fully this long after landing
    swingEnd: 0.45, // swings per second (edge to edge and back) late in the trial...
    swingFall: 6, // ...falling from swingStart with this time constant, in seconds
    swingStart: 1.3,
    target: {
      hover: 24, // height of the swinging knife above its line
      knife: 30, // blade length, drawn
      krillSize: 0.64, // its drawn radius, as a fraction of the hit zone (drawing only: hits use hitZone)
      miss: '#ff7a7a', // a missed knife takes this color (its tint shapes) while it is stuck
      radius: 105,
      rings: ['#b8432f', '#e9e1c8'], // alternating ring colors, outside in (5 rings: the center one is red, so the golden krill stands out)
      x: 225, // left of center: the progress panel is on the right
      y: 190
    }
  },
  countFont: '800 40px system-ui, sans-serif', // the 3-2-1 before a trial starts
  current: {
    // Cross a strip of sea floor (WASD) and touch the golden krill on the other side while a stream
    // pushes you sideways; touching a sea urchin sends you back to the start of that crossing.
    botAhead: 0.12, // bots counter the stream only when, this many seconds ahead, it would take them into an urchin
    botClearance: 4, // bots walk a path that keeps this far from touching any urchin
    botFail: { easy: 0.25, hard: 0.06, normal: 0.14, static: 0.3, unarmed: 0.3 }, // bots: chance that a crossing ends on an urchin
    botLook: 20, // bots walk towards their path this far ahead: the longer, the further the stream drags them off it
    botPathStep: 5, // grid size used to find that path (smaller: finer but slower)
    botPauseMax: 0.25, // bots ahead of their planned time let go of the keys now and then for this long (seconds, min to max), and drift
    botPauseMin: 0.08,
    botPauseRate: 6, // ...about this many times per second while they have time to spare
    botTimeMax: 4.2, // bots: planned seconds per crossing (a failing one half), between min and max; they move at the crab speed, so a long route can take longer
    botTimeMin: 3.3,
    crabRadius: 7,
    goal: 4, // crossings to finish (each one goes the other way)
    krillRadius: 8, // the krill of each crossing: drawn this big, and touching it (crab and krill overlap) grabs it
    speed: 95, // the crab's speed on the sea floor
    stream: 42, // strongest sideways push of the stream
    streamHz: 0.3, // the stream turns this many times per second; each row of sand is a bit later
    strip: { h: 210, w: 200, x: 225, y: 190 }, // the strip of sea floor (center and size)
    urchinRadius: 7,
    urchins: 7 // sea urchins of the trial (the same for every crossing and everyone)
  },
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
    pond: { lane: 88, radius: 118, x: 225, y: 190 }, // the water, and the circle the krill swim along
    respawn: 0.9, // a caught krill is replaced by a new one after this
    ripple: 0.5, // seconds a click's ripple lasts (drawing only)
    speedMax: 1.5, // radians per second along the circle, each krill its own, either way
    speedMin: 0.8,
    stuck: 0.6 // the catcher's knife shows in the krill this long (drawing only)
  },
  gold: '#ffd166', // golden krill, the trial prize
  intro: 1.5, // seconds the trial is shown before it starts (clicks do nothing yet)
  kinds: ['fishing', 'aim', 'pairs', 'current', 'simon', 'reflex'], // every trial, in menu order (the room admin picks which ones play)
  layout: { countY: 34, prizeGap: 21, prizeSize: 7, prizeY: 342, x: 225 }, // countdown and won-krill row (slot gap, krill radius), above and below every trial
  mapHz: 10, // card pick: the map is a kept picture of the arena, painted again at most this often, and only if something in it changed
  maxTime: 30, // a trial ends after this many seconds of play even if players are missing
  pairs: {
    // A board of 8 face-down cards, 4 krill colors twice each: flip two, equal ones go away and give
    // a golden krill (it flies from between them to the krill row).
    botMatch: { easy: 0.35, hard: 0.7, normal: 0.5, static: 0.3, unarmed: 0.3 }, // bots: chance that their two flips are a pair
    botWaitMax: 1.65, // bots: seconds between two turns, between min and max
    botWaitMin: 0.75,
    card: { gap: 8, h: 66, w: 46, x: 225, y: 190 }, // 4 columns, 2 rows, around (x, y)
    colors: ['#ff6b6b', '#4dabf7', '#69db7c', '#ffd166'], // krill colors, two cards of each
    foundColor: '#7ddc7a', // ring around a pair just found, while it shows
    foundShow: 0.5, // a pair just found stays face up this long before it goes
    goal: 4, // pairs to finish: the whole board
    show: 0.7, // a wrong pair stays face up this long (the next flip closes it at once)
    wrongColor: '#ff5d73' // ring around a wrong pair, while it shows
  },
  prizeFly: {
    // A won krill flies from where it was won to its slot in the krill row under the trial.
    arc: 30, // the flight bows up this much on its way
    labelFont: '800 18px system-ui, sans-serif', // the "+1" / "+2" next to the row...
    labelGap: 26, // ...this far right of the last slot...
    labelRise: 14, // ...rising this much...
    labelTime: 1.1, // ...and fading out over this many seconds
    size: 9, // radius of a krill as it takes off (it shrinks to the row's size)
    stagger: 0.15, // seconds between krill won together taking off
    time: 0.65 // seconds a flight takes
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
    spot: { radius: 70, x: 225, y: 190 }, // the clam (the radius: where the tutorial's hand clicks)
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
    hop: { height: 13, squash: 0.2, time: 0.38 }, // a jellyfish hops when it lights up (drawing only): how high, how much it stretches and flattens, in how many seconds
    lit: 0.35, // seconds each shell stays lit while the sequence shows
    pause: 0.5, // after a right or wrong sequence, the next showing starts after this
    shell: { radius: 34, spread: 42, x: 225, y: 190 } // 4 shells this far from (x, y) (closer than radius * 1.42: a click picks the nearest)
  }
};

/** "How to play" videos (src/tutorial/): short scripted scenes played with the real rules. */
export const TUTORIAL = {
  aim: { hitShare: 0.5, missAt: 0.6, step: 0.002, wait: 0.5 }, // the aim video: a hit goes when the knife is within hitShare of the krill, the miss when it is missAt of the radius off center; each waits `wait` s once the knife swings (searched in `step` s)
  card: { bar: { h: 3, underName: 5, w: 36, x: 13 }, crabRadius: 10, effectFont: '600 6.5px system-ui, sans-serif', groupFont: '800 8px system-ui, sans-serif', lastsFont: '800 6.5px system-ui, sans-serif', lineHeight: 8, mapCrab: 22, placeFont: '800 10px system-ui, sans-serif' }, // the card pick video: health bars (from the crab's middle), ranking crabs, crabs on the map (in the arena's units), cards (border: their group color), texts
  clickTime: 0.15, // seconds a scripted click holds the mouse button down
  cue: { color: '#f4d35e', font: '800 22px system-ui, sans-serif', outline: '#14141f' }, // the word over the drawn controls ("Hold", "Release!"...)
  cueTime: 0.7, // seconds "Release!" and "Click!" stay after it happens
  cursor: { fill: '#ffffff', outline: '#14141f', size: 16 },
  cursorMove: 0.3, // scripted trials: seconds the pointer takes to go to the next card before clicking it // the pointer drawn over the videos, in screen pixels of the video
  holdMore: 0.6, // "Hold" becomes "Keep holding" when the button is down longer than this
  key: { fill: 'rgba(241,241,246,0.16)', panel: 'rgba(16,16,28,0.78)', pressed: '#f4d35e', size: 22, text: '#f1f1f6', textPressed: '#14141f' }, // WASD and mouse drawing: idle and held colors, the panel behind them, key size
  keyMoveShare: 0.4, // trials video: a key lights when the crab moves faster than this share of its speed that way
  loopPause: 0.6, // seconds the last frame holds before a video starts again
  note: { font: '800 15px system-ui, sans-serif', gap: 10, time: 1 }, // what a hit does, in words next to the crab it happens to: this far from its body, for `time` s (colors: cue)
  pairs: { afterGood: 0.6, afterMiss: 0.9, flipGap: 0.5, start: 0.6 }, // pairs video script: first flip, seconds between the two cards of a turn, and after a pair or a wrong pair
  race: { badgeX: -112, crabRadius: 13, crabX: -80, krillGap: 34, krillSize: 10, krillX: -14, nameX: -58, pop: 0.7, popTime: 0.3 }, // the race video: each row's place badge, crab, name and krill (x from the middle, sizes in world units); a krill just won is up to `pop` bigger for popTime s
  reflex: { pointer: { x: 22, y: 30 }, reactMax: 0.4, reactMin: 0.24 }, // the reflex video: the pointer rests on the button this far from its middle (under the text), and clicks between reactMin and reactMax s after "Click!"
  scriptHold: 1.2, // scripted trials: seconds the video goes on after the last flip
  shore: 0.9, // size of the island in the scripted combat videos, as a fraction of the arena (they have no tide)
  simon: { clickGap: 0.45, firstWait: 0.5 }, // the simon video: the first click this long after a sequence was shown, then one shell every clickGap s
  take: { maxTime: 20, stepHz: 60 }, // a fight recorded for a video (npm run record): longest one in seconds, and steps per second (the game loop's)
  tapMax: 0.15, // a button held this long at most is a click ("Click!"), not a hold ("Hold", "Release!")
  tapTime: 0.1, // seconds the quick clicks of the attack videos hold the button down
  trialClip: 6 // seconds each trial's video plays before it starts again (a hard bot plays it)
};

/**
 * Sea urchins of the combat (systems/urchins.js): how often they come and what they do. One comes
 * every `every` s with no cards, and `perCard` of that rate more for each card of the living crabs,
 * all together: with C cards, one every `every` / (1 + perCard * C) s.
 */
export const URCHINS = {
  color: '#c58af0', // of the sparks of a sting and of their bars in the results
  damage: 0.2, // share of the base max health a sting takes (shields make it less)
  every: 20,
  facing: { hold: 0.15, step: 0.5, turn: 10 }, // their eyes look the way they move (drawing only): a direction counts after moving this far, and they turn to it at this rate (higher: faster); pushed by a slash they keep looking where they did, until `hold` s after it
  first: 0.5, // the first one of a match comes after this share of the wait
  fromRound: 1, // combat round they start coming in, unless the room admin picks another of fromRounds
  fromRounds: [1, 5, 10, 15, 20, 25], // rounds the room admin can pick
  max: 20, // most urchins at once; when one stings and dies another can come
  perCard: 0.2,
  radius: 6,
  random: 0.5, // each wait is the average one +-50%
  safeTime: 0.7, // seconds after landing from a sting without another one: a group of urchins cannot keep a crab in the air
  sandSpeed: 0.05, // on the sand they only crawl to the center of the arena, at this share of their base speed (0: they stay still)
  speed: CRAB.speed * 0.75, // base speed, units per second: 75% of a crab's with no upgrades; in the water, where they chase, they get ARENA.ringSpeedBonus on top, like the crabs
  stun: 0.3 // seconds in the air (a stab's)
};

export const VIEW = {
  background: '#14141f',
  height: 360,
  maxPixels: 1920, // longest side of its picture: larger screens (4K) stretch it, to save graphics memory
  pixelArt: false, // smooth scaling: crabs and knives rotate freely
  width: 640
};
