#!/usr/bin/env node
// Shape editor server (development tool, never shipped with the game).
// Serves the editor (tools/shape-editor/) and the game modules it shares (source/), and saves
// designs to source/assets/art/<name>.json. The game's dev server sees the file change and
// reloads open game tabs.
//
// Usage: node tools/shape-editor.mjs [--port 5183]   (or: npm run art)

import { existsSync } from 'node:fs';
import { mkdir, readdir, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOST, portArg, readBody, saveText, sendJson, serveFile } from './editor-server.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FORMAT_MODULE = new URL('../source/src/core/shape-art.js', import.meta.url);
/** @type {{mtime: number, module: typeof import('../source/src/core/shape-art.js') | null}} */
let format = { mtime: -1, module: null };

/**
 * The format module (checks and file layout), loaded again whenever its file changes: a server
 * left running keeps saving with the current rules instead of the ones it started with.
 * @returns {Promise<typeof import('../source/src/core/shape-art.js')>}
 */
async function shapeArt() {
  const { mtimeMs } = await stat(FORMAT_MODULE);
  if (!format.module || mtimeMs !== format.mtime) format = { mtime: mtimeMs, module: await import(`${FORMAT_MODULE.href}?v=${mtimeMs}`) };
  return format.module;
}
const ART_DIR = join(ROOT, 'source', 'assets', 'art');
const PAGE = '/tools/shape-editor/';
/** Folders the browser may read: the editor itself and the game it shares code with. */
const READABLE = [join(ROOT, 'tools', 'shape-editor'), join(ROOT, 'source')];
const PORT = portArg(5183);
const MAX_BODY = 2 * 1024 * 1024; // bytes: a design with hundreds of shapes stays far below

/** Names of the saved designs. */
async function listArt() {
  if (!existsSync(ART_DIR)) return [];
  const { isArtName } = await shapeArt();
  return (await readdir(ART_DIR)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter(isArtName).sort();
}

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const { pathname } = new URL(req.url ?? '/', `http://${HOST}`);
  try {
    if (pathname === '/') {
      res.writeHead(302, { Location: PAGE }).end();
    } else if (req.method === 'GET' && pathname === '/api/art') {
      sendJson(res, 200, { names: await listArt() });
    } else if (req.method === 'POST' && pathname.startsWith('/api/art/')) {
      const { formatArt, isArtName, normalizeArt } = await shapeArt();
      const name = pathname.slice('/api/art/'.length);
      if (!isArtName(name)) throw new Error('name: expected lowercase letters, digits and dashes');
      const art = normalizeArt({ ...JSON.parse(await readBody(req, MAX_BODY)), name }); // throws a clear message if invalid
      await mkdir(ART_DIR, { recursive: true });
      await saveText(join(ART_DIR, `${name}.json`), formatArt(art));
      sendJson(res, 200, { saved: name, shapes: art.shapes.length });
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
  console.log(`Shape editor: http://${HOST}:${PORT}/`);
  console.log(`Saves to ${ART_DIR}`);
});
