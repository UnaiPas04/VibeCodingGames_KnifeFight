// Phases B and C online: the host's phase changes as messages for guests. Trial actions, progress
// and pointers travel with systems/trial.js (trialAct, trialProgress, trialCursors), which checks
// them; card picks go one by one (pickMatchCard checks them).
// Pure: tested in tests/net.test.js. Never trust what arrives: every message is checked.

import { BOT_LEVEL_NAMES } from '../systems/bot.js';
import { isCard } from '../systems/cards.js';
import { endTrial, resumeCombat, startCards, startTrial } from '../systems/match.js';
import { TRIAL_KINDS } from '../systems/trial.js';

/**
 * @typedef {{phase: 'combat'} | {phase: 'trial', kind: string, seed: number, players: {id: number, bot: string | null}[]} | {phase: 'ranking', ranking: number[]} | {phase: 'cards', cards: import('../systems/cards.js').Card[], order: number[]}} PhaseMessage
 */

/**
 * Host: the current phase, for guests.
 * @param {import('../systems/match.js').Match} match
 * @returns {PhaseMessage}
 */
export function phaseMessage(match) {
  if (match.phase === 'trial' && match.trial) return { phase: 'trial', kind: match.trial.kind, seed: match.trial.seed, players: match.trial.players.map((p) => ({ id: p.id, bot: p.bot })) };
  if (match.phase === 'ranking') return { phase: 'ranking', ranking: [...match.ranking] };
  if (match.phase === 'cards' && match.deal) return { phase: 'cards', cards: match.deal.cards.map((c) => ({ ...c })), order: [...match.deal.order] };
  return { phase: 'combat' };
}

/**
 * Guests: follow the host into a phase. Malformed messages are ignored.
 * @param {import('../systems/match.js').Match} match
 * @param {any} msg
 * @returns {boolean} Whether the message was applied.
 */
export function applyPhaseMessage(match, msg) {
  const count = match.world.crabs.length;
  const isId = (/** @type {unknown} */ id) => Number.isInteger(id) && /** @type {number} */ (id) >= 0 && /** @type {number} */ (id) < count;
  if (msg?.phase === 'combat') {
    resumeCombat(match);
    return true;
  }
  if (msg?.phase === 'trial' && TRIAL_KINDS.includes(msg.kind) && Number.isInteger(msg.seed) && Array.isArray(msg.players)) {
    const players = msg.players.filter((/** @type {any} */ p) => isId(p?.id));
    if (!players.length) return false;
    startTrial(
      match,
      msg.kind,
      msg.seed,
      players.map((/** @type {any} */ p) => ({ id: p.id, bot: BOT_LEVEL_NAMES.includes(p.bot) ? p.bot : null }))
    );
    return true;
  }
  if (msg?.phase === 'ranking' && Array.isArray(msg.ranking)) {
    endTrial(match, msg.ranking.filter(isId));
    return true;
  }
  if (msg?.phase === 'cards' && Array.isArray(msg.cards) && Array.isArray(msg.order)) {
    const order = msg.order.filter(isId);
    if (order.length !== msg.order.length || new Set(order).size !== order.length || msg.cards.length !== order.length || !msg.cards.every(isCard)) return false;
    startCards(match, msg.cards.map((/** @type {any} */ c) => ({ kind: c.kind, count: c.count })), order);
    return true;
  }
  return false;
}

