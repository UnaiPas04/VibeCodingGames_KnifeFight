#!/usr/bin/env node
// Clip recorder server (development tool, never shipped with the game): serves the recorder
// (tools/clip-recorder/) and the game modules it plays with (source/), and saves the take to
// source/assets/data/urchin-fight.json. The game's dev server sees the change and reloads open tabs.
//
// Usage: node tools/clip-recorder.mjs [--port 5187]   (or: npm run record)

import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatTake, normalizeTake, takeTime } from '../source/src/tutorial/take.js';
import { HOST, portArg, readBody, saveText, sendJson, serveFile } from './editor-server.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TAKE_FILE = join(ROOT, 'source', 'assets', 'data', 'urchin-fight.json');
const PAGE = '/tools/clip-recorder/';
/** Folders the browser may read: the recorder itself and the game. */
const READABLE = [join(ROOT, 'tools', 'clip-recorder'), join(ROOT, 'source')];
const PORT = portArg(5187);
const MAX_BODY = 256 * 1024; // bytes: the longest take stays far below

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const { pathname } = new URL(req.url ?? '/', `http://${HOST}`);
  try {
    if (pathname === '/') {
      res.writeHead(302, { Location: PAGE }).end();
    } else if (req.method === 'POST' && pathname === '/api/take') {
      const take = normalizeTake(JSON.parse(await readBody(req, MAX_BODY))); // throws a clear message if invalid
      await saveText(TAKE_FILE, formatTake(take));
      sendJson(res, 200, { saved: takeTime(take) });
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
  console.log(`Clip recorder: http://${HOST}:${PORT}/`);
  console.log(`Saves to ${TAKE_FILE}`);
});
