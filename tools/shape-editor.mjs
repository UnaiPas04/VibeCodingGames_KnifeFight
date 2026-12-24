#!/usr/bin/env node
// Shape editor server (development tool, never shipped with the game).
// Serves the editor (tools/shape-editor/) and the game modules it shares (source/), and saves
// designs to source/assets/art/<name>.json. The game's dev server sees the file change and
// reloads open game tabs.
//
// Usage: node tools/shape-editor.mjs [--port 5183]   (or: npm run art)

import { createReadStream, existsSync, statSync } from 'node:fs';
import { mkdir, readdir, rename, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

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
const HOST = '127.0.0.1';
const portArg = process.argv.indexOf('--port');
const PORT = Number(portArg >= 0 ? process.argv[portArg + 1] : 5183);
const MAX_BODY = 2 * 1024 * 1024; // bytes: a design with hundreds of shapes stays far below
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

/** @param {import('node:http').ServerResponse} res @param {number} status @param {unknown} body */
const sendJson = (res, status, body) => res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(body));

/** @param {import('node:http').IncomingMessage} req @returns {Promise<string>} */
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

/** Names of the saved designs. */
async function listArt() {
  if (!existsSync(ART_DIR)) return [];
  const { isArtName } = await shapeArt();
  return (await readdir(ART_DIR)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter(isArtName).sort();
}

/** @param {import('node:http').ServerResponse} res @param {string} pathname */
function serveFile(res, pathname) {
  let file = normalize(join(ROOT, decodeURIComponent(pathname)));
  if (!READABLE.some((dir) => file === dir || file.startsWith(dir + sep))) return res.writeHead(403).end('Forbidden');
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) return res.writeHead(404).end(`Not found: ${pathname}`);
  res.writeHead(200, { 'Content-Type': MIME[/** @type {keyof typeof MIME} */ (extname(file).toLowerCase())] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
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
      const art = normalizeArt({ ...JSON.parse(await readBody(req)), name }); // throws a clear message if invalid
      await mkdir(ART_DIR, { recursive: true });
      const file = join(ART_DIR, `${name}.json`);
      // Write a temporary file and rename it: the game never reads a half-written design.
      await writeFile(`${file}.tmp`, formatArt(art), 'utf8');
      await rename(`${file}.tmp`, file);
      sendJson(res, 200, { saved: name, shapes: art.shapes.length });
    } else if (req.method === 'GET') {
      serveFile(res, pathname);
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
