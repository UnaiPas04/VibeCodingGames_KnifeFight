// Lists of percentages with one decimal that add up to exactly 100. Pure functions.

/** Percentages are compared and shared out in tenths, so they add up exactly. */
export const TENTHS = 10;

/**
 * Change one percentage of a list that adds up to 100: the others share the rest, keeping their
 * proportions, except the locked ones, which do not move (so the new value may fall short).
 * @param {Record<string, number>} values
 * @param {string} key
 * @param {number} value
 * @param {string[]} [locked]
 * @returns {Record<string, number>}
 */
export function rebalance(values, key, value, locked = []) {
  const tenths = (/** @type {number} */ v) => Math.round(v * TENTHS);
  const others = Object.keys(values).filter((k) => k !== key && !locked.includes(k));
  const held = Object.keys(values).filter((k) => k !== key && locked.includes(k)).reduce((sum, k) => sum + tenths(values[k]), 0);
  const room = 100 * TENTHS - held;
  const mine = others.length ? Math.min(Math.max(tenths(value) || 0, 0), room) : room;
  const rest = room - mine;
  const before = others.reduce((sum, k) => sum + tenths(values[k]), 0);
  const exact = others.map((k) => (before ? (tenths(values[k]) * rest) / before : rest / others.length));
  const shares = exact.map(Math.floor);
  // The tenths lost by rounding go to the largest remainders, so the total stays exact.
  const byRemainder = exact.map((_, i) => i).sort((a, b) => exact[b] - shares[b] - (exact[a] - shares[a]));
  const lost = rest - shares.reduce((sum, v) => sum + v, 0);
  for (const i of byRemainder.slice(0, lost)) shares[i]++;
  const result = { ...values, [key]: mine / TENTHS };
  others.forEach((k, i) => (result[k] = shares[i] / TENTHS));
  return result;
}
