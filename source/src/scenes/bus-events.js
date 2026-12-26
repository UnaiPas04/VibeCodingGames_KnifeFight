// Match events (systems/match.js) -> event bus names, which SOUND_EVENTS in config.js maps to
// sounds. Shared by the local and the online match scenes.

/** Match event type -> event bus name. */
const BUS_EVENTS = {
  attack: 'crab:attack',
  hit: 'crab:hit',
  pickup: 'pickup:collected',
  death: 'crab:death',
  urchin: 'urchin:sting',
  'trial-hit': 'trial:hit',
  'trial-miss': 'trial:miss',
  'trial-done': 'trial:done'
};

/** Card picks sound by the card's group (everyone hears every pick). */
const CARD_EVENTS = { food: 'card:food', punishment: 'card:punishment', upgrade: 'card:upgrade' };

/** Each player plays their own trial: only their own trial events are heard. */
const OWN_ONLY = new Set(['trial-hit', 'trial-miss', 'trial-done']);

/**
 * @param {import('../core/events.js').Events} bus
 * @param {{type: string, crab?: number, group?: string}[]} events
 * @param {number} selfId The local player's crab.
 */
export function emitMatchEvents(bus, events, selfId) {
  for (const e of events) {
    const name = e.type === 'card-pick' ? CARD_EVENTS[/** @type {keyof typeof CARD_EVENTS} */ (e.group)] : BUS_EVENTS[/** @type {keyof typeof BUS_EVENTS} */ (e.type)];
    if (name && (!OWN_ONLY.has(e.type) || e.crab === selfId)) bus.emit(name, e);
  }
}
