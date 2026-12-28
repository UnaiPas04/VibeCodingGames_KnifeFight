// Saves the odds of the card preview (called by tools/dev-server.mjs; see its --mount option).

import { fileURLToPath } from 'node:url';
import { formatCardOdds, normalizeCardOdds } from '../../source/src/systems/card-odds.js';
import { saveText } from '../editor-server.mjs';

const FILE = fileURLToPath(new URL('../../source/assets/data/cards.json', import.meta.url));

/** @param {unknown} data Throws a clear message if the odds are not valid. */
export const save = (data) => saveText(FILE, formatCardOdds(normalizeCardOdds(data)));
