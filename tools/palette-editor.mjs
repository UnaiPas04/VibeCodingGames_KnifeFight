#!/usr/bin/env node
// Palette editor server (development tool, never shipped with the game).
// Serves the editor (tools/palette-editor/) and the game modules it draws the crabs with (source/), and saves the crab colors to source/assets/data/palette.json.
// The game's dev server (npm run dev) sees the file change and reloads open game tabs.
//
// Usage: node tools/palette-editor.mjs [--port 5182]   (or: npm run palette)

import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HSV_DECIMALS, paletteToHex, roundHsv } from '../source/src/core/color.js';
import { MATCH } from '../source/src/config.js';
import { HOST, portArg, readBody, saveText, sendJson, serveFile } from './editor-server.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PALETTE = join(ROOT, 'source', 'assets', 'data', 'palette.json');
const PAGE = '/tools/palette-editor/';
/** Folders the browser may read: the editor itself and the game it shares code with. */
const READABLE = [join(ROOT, 'tools', 'palette-editor'), join(ROOT, 'source')];
const PORT = portArg(5182);
const MAX_BODY = 64 * 1024; // bytes: a palette is far smaller

/** One color per line, so diffs and hand edits stay readable. @param {{h: number, s: number, v: number}[]} colors */
const formatPalette = (colors) =>
  `{\n  "colors": [\n${colors.map((c) => `    { "h": ${c.h}, "s": ${c.s}, "v": ${c.v} }`).join(',\n')}\n  ]\n}\n`;

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const { pathname } = new URL(req.url ?? '/', `http://${HOST}`);
  try {
    if (req.method === 'GET' && pathname === '/') {
      res.writeHead(302, { Location: PAGE }).end();
    } else if (req.method === 'GET' && pathname === '/palette') {
      const data = JSON.parse(await readFile(PALETTE, 'utf8'));
      sendJson(res, 200, { colors: data.colors, min: MATCH.maxCrabs });
    } else if (req.method === 'POST' && pathname === '/palette') {
      const data = JSON.parse(await readBody(req, MAX_BODY));
      paletteToHex(data, MATCH.maxCrabs); // throws a clear message if invalid
      const colors = data.colors.map((/** @type {any} */ c) => roundHsv(c, HSV_DECIMALS));
      await saveText(PALETTE, formatPalette(colors));
      sendJson(res, 200, { saved: colors.length });
    } else if (req.method === 'GET') {
      serveFile(res, pathname, ROOT, READABLE);
    } else {
      res.writeHead(405).end('Method not allowed');
    }
  } catch (err) {
    sendJson(res, 400, { error: /** @type {Error} */ (err).message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Palette editor: http://${HOST}:${PORT}/`);
  console.log(`Saves to ${PALETTE}`);
});
