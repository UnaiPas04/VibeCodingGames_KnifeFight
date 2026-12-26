#!/usr/bin/env node
// Tide editor server (development tool, never shipped with the game).
// Serves the editor (tools/tide-editor/) and the game modules it shares (source/), and saves the
// tide to source/assets/data/tide.json. The game's dev server sees the change and reloads open tabs.
//
// Usage: node tools/tide-editor.mjs [--port 5185]   (or: npm run tide)

import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatCurve } from '../source/src/core/curve.js';
import { normalizeTide } from '../source/src/systems/tide.js';
import { HOST, portArg, readBody, saveText, sendJson, serveFile } from './editor-server.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TIDE_FILE = join(ROOT, 'source', 'assets', 'data', 'tide.json');
const PAGE = '/tools/tide-editor/';
/** Folders the browser may read: the editor itself and the game it shares code with. */
const READABLE = [join(ROOT, 'tools', 'tide-editor'), join(ROOT, 'source')];
const PORT = portArg(5185);
const MAX_BODY = 256 * 1024; // bytes: a tide with hundreds of points stays far below

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const { pathname } = new URL(req.url ?? '/', `http://${HOST}`);
  try {
    if (pathname === '/') {
      res.writeHead(302, { Location: PAGE }).end();
    } else if (req.method === 'POST' && pathname === '/api/tide') {
      const tide = normalizeTide(JSON.parse(await readBody(req, MAX_BODY))); // throws a clear message if invalid
      await saveText(TIDE_FILE, formatCurve(tide));
      sendJson(res, 200, { saved: tide.points.length });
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
  console.log(`Tide editor: http://${HOST}:${PORT}/`);
  console.log(`Saves to ${TIDE_FILE}`);
});
