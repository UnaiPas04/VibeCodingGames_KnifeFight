// Saves the piles of the card preview (called by tools/dev-server.mjs; see its --mount option).

import { fileURLToPath } from 'node:url';
import { formatPiles, normalizePiles } from '../../source/src/systems/card-piles.js';
import { saveText } from '../editor-server.mjs';

const FILE = fileURLToPath(new URL('../../source/assets/data/cards.json', import.meta.url));

/** @param {unknown} data Throws a clear message if the piles are not valid. */
export const save = (data) => saveText(FILE, formatPiles(normalizePiles(data)));
