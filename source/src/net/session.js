// The current online room, shared by the lobby, match and results scenes.

import { CARDS, GAME_ID, MATCH, ROUNDS, URCHINS } from '../config.js';

/** What a room starts with, before the host's choices. */
const roomDefaults = () => ({
  /** @type {import('../systems/lineup.js').Bot[]} */ bots: [],
  /** @type {string[]} */ trials: [],
  combatTime: ROUNDS.combatTime,
  cardsPerPlayer: CARDS.perPlayer,
  urchinsOn: true,
  urchinRound: URCHINS.fromRound
});

/**
 * The room, and the bots and settings of its next match (chosen by the host, copied to guests).
 * @type {{room: import('./room.js').Room | null} & ReturnType<typeof roomDefaults>}
 */
export const session = { room: null, ...roomDefaults() };

/** Namespaced app id: rooms of different games never mix on public relays. */
export const APP_ID = `web-2d-games/${GAME_ID}`;

/**
 * Online settings. Every player connects to every other player (full mesh): 10 people is the
 * lobby limit of the design, but real networks may struggle above about 6.
 */
export const NET = {
  maxUsers: MATCH.maxCrabs, // people in a room (bots fill the rest up to MATCH.maxCrabs)
  sendHz: 20, // host snapshots per second
  urchinHz: 4, // ...the urchins go in one at least this many times per second (guests move them by themselves; changes go at once)
  pickupHz: 1, // ...and the pickups (they do not move; changes go at once)
  inputHz: 30, // guests: most input messages per second (attacks are never dropped)
  smoothing: 18, // guests: how fast drawn positions catch up with snapshots (higher = snappier)
  trialSlack: 0.25, // host: a guest's trial click may be timed this many seconds ahead of the host's clock
  cursorHz: 15, // trials that share positions (fishing pointers, current crabs, aim landings): updates per second, each way
  minWaitMs: 900 // the "creating / joining room" screen stays at least this long, even when the room opens at once
};

/** Leave the current room (if any). The only place where a room is left on purpose. */
export function leaveRoom() {
  const room = session.room;
  Object.assign(session, { room: null, ...roomDefaults() });
  room?.leave();
}
