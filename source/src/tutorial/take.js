// A take: a fight a person played against a bot for a tutorial video, kept as what they did with the
// controls at every step (assets/data/urchin-fight.json, recorded with `npm run record`). Played
// back through the real rules it gives the same fight, as long as the rules do not change: after
// retuning the combat, look at the video and record it again if it no longer makes sense. Pure data.

import { BOT_LEVELS, TUTORIAL } from '../config.js';

/** @typedef {import('./demos.js').DemoInput} DemoInput */
/** @typedef {{level: import('../systems/bot.js').BotLevel, seed: number, start?: number, frames: string[]}} Take  Seed: the bot's luck. Start: the video shows the take from this second on (0: all of it). Frames: one per step (frameOf). */

const FRAME = /^([wasd]*) (-?\d+) (-?\d+) ([lrs]*)$/;
/** Frames per line in the file, so it stays readable. */
const PER_LINE = 12;

/** One step of the controls as text: keys, pointer, and l, r, s for the left and right buttons and the spinning wheel. @param {DemoInput} input */
export const frameOf = (input) => `${input.keys} ${Math.round(input.cursor.x) + 0} ${Math.round(input.cursor.y) + 0} ${input.left ? 'l' : ''}${input.right ? 'r' : ''}${input.wheel ? 's' : ''}`;

/** @param {string} frame @returns {DemoInput} */
export function inputOf(frame) {
  const parts = FRAME.exec(frame);
  if (!parts) throw new Error(`frame: expected "keys x y buttons", got "${frame}"`);
  const [, keys, x, y, buttons] = parts;
  return { keys, cursor: { x: Number(x), y: Number(y) }, left: buttons.includes('l'), right: buttons.includes('r'), wheel: buttons.includes('s') };
}

/** Check a take from the file or the recorder; throws a clear message if it is not valid. @param {any} data @returns {Take} */
export function normalizeTake(data) {
  if (!Object.hasOwn(BOT_LEVELS, data?.level)) throw new Error(`level: expected one of ${Object.keys(BOT_LEVELS).join(', ')}`);
  if (!Number.isInteger(data.seed)) throw new Error('seed: expected a whole number');
  const max = TUTORIAL.take.maxTime * TUTORIAL.take.stepHz;
  if (!Array.isArray(data.frames) || !data.frames.length || data.frames.length > max) throw new Error(`frames: expected 1 to ${max}`);
  data.frames.forEach(inputOf);
  const start = data.start ?? 0;
  if (typeof start !== 'number' || !(start >= 0 && start < data.frames.length / TUTORIAL.take.stepHz)) throw new Error('start: expected seconds, before the end of the take');
  return { level: data.level, seed: data.seed, start, frames: [...data.frames] };
}

/** Seconds a take lasts, the part before its start included. @param {Take} take */
export const takeTime = (take) => take.frames.length / TUTORIAL.take.stepHz;

/** What the person was doing at each time of the clip (the last frame holds). @param {Take} take @returns {(t: number) => DemoInput} */
export function takeInput(take) {
  const inputs = take.frames.map(inputOf);
  return (t) => inputs[Math.min(Math.max(Math.round(t * TUTORIAL.take.stepHz) - 1, 0), inputs.length - 1)];
}

/** The take as JSON text. @param {Take} take */
export function formatTake({ level, seed, start = 0, frames }) {
  const lines = [];
  for (let i = 0; i < frames.length; i += PER_LINE) lines.push(`    ${frames.slice(i, i + PER_LINE).map((f) => JSON.stringify(f)).join(', ')}`);
  return `{\n  "level": ${JSON.stringify(level)},\n  "seed": ${seed},\n  "start": ${start},\n  "frames": [\n${lines.join(',\n')}\n  ]\n}\n`;
}
