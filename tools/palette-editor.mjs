#!/usr/bin/env node
// Palette editor server (development tool, never shipped with the game).
// Serves tools/palette-editor.html and saves the crab colors to source/assets/data/palette.json.
// The game's dev server (npm run dev) sees the file change and reloads open game tabs.
//
// Usage: node tools/palette-editor.mjs [--port 5182]   (or: npm run palette)

import { readFile, rename, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HSV_DECIMALS, paletteToHex, roundHsv } from '../source/src/core/color.js';
import { ARENA, MATCH } from '../source/src/config.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const PALETTE = join(HERE, '..', 'source', 'assets', 'data', 'palette.json');
const PAGE = join(HERE, 'palette-editor.html');
const COLOR_MODULE = join(HERE, '..', 'source', 'src', 'core', 'color.js');
const HOST = '127.0.0.1';
const portArg = process.argv.indexOf('--port');
const PORT = Number(portArg >= 0 ? process.argv[portArg + 1] : 5182);
const MAX_BODY = 64 * 1024; // bytes: a palette is far smaller

/** One color per line, so diffs and hand edits stay readable. @param {{h: number, s: number, v: number}[]} colors */
const formatPalette = (colors) =>
  `{\n  "colors": [\n${colors.map((c) => `    { "h": ${c.h}, "s": ${c.s}, "v": ${c.v} }`).join(',\n')}\n  ]\n}\n`;

/** @param {import('node:http').ServerResponse} res @param {number} status @param {unknown} body */
const sendJson = (res, status, body) => res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(body));

/** @param {import('node:http').IncomingMessage} req */
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    /** @type {Buffer[]} */ const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) reject(new Error('Body too large'));
      else chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const { pathname } = new URL(req.url ?? '/', `http://${HOST}`);
  try {
    if (req.method === 'GET' && pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(await readFile(PAGE));
    } else if (req.method === 'GET' && pathname === '/color.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(await readFile(COLOR_MODULE));
    } else if (req.method === 'GET' && pathname === '/palette') {
      const data = JSON.parse(await readFile(PALETTE, 'utf8'));
      sendJson(res, 200, { colors: data.colors, min: MATCH.maxCrabs, arena: { floor: ARENA.floor, ring: ARENA.ringColor, center: ARENA.centerColor } });
    } else if (req.method === 'POST' && pathname === '/palette') {
      const data = JSON.parse(await readBody(req));
      paletteToHex(data, MATCH.maxCrabs); // throws a clear message if invalid
      const colors = data.colors.map((/** @type {any} */ c) => roundHsv(c, HSV_DECIMALS));
      // Write a temporary file and rename it: the game never reads a half-written palette.
      await writeFile(`${PALETTE}.tmp`, formatPalette(colors), 'utf8');
      await rename(`${PALETTE}.tmp`, PALETTE);
      sendJson(res, 200, { saved: colors.length });
    } else {
      res.writeHead(404).end('Not found');
    }
  } catch (err) {
    sendJson(res, 400, { error: /** @type {Error} */ (err).message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Palette editor: http://${HOST}:${PORT}/`);
  console.log(`Saves to ${PALETTE}`);
});
