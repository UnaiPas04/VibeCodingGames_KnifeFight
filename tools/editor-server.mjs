// What the servers of the editors share (palette, shapes, tide): JSON in and out, files whole or not
// at all, and static files from the folders each one allows. Development only.

import { createReadStream, existsSync, statSync } from 'node:fs';
import { rename, writeFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';

export const HOST = '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

/** The --port argument, or the editor's own port. @param {number} fallback */
export function portArg(fallback) {
  const i = process.argv.indexOf('--port');
  return Number(i >= 0 ? process.argv[i + 1] : fallback);
}

/** @param {import('node:http').ServerResponse} res @param {number} status @param {unknown} body */
export const sendJson = (res, status, body) => res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(body));

/** @param {import('node:http').IncomingMessage} req @param {number} maxBytes @returns {Promise<string>} */
export function readBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    let size = 0;
    /** @type {Buffer[]} */ const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) reject(new Error('Body too large'));
      else chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/** Write a temporary file and rename it: the game never reads a half-written one. @param {string} file @param {string} text */
export async function saveText(file, text) {
  await writeFile(`${file}.tmp`, text, 'utf8');
  await rename(`${file}.tmp`, file);
}

/**
 * Send a file under root, only from the readable folders.
 * @param {import('node:http').ServerResponse} res
 * @param {string} pathname
 * @param {string} root
 * @param {string[]} readable Absolute folders.
 */
export function serveFile(res, pathname, root, readable) {
  let file = normalize(join(root, decodeURIComponent(pathname)));
  if (!readable.some((dir) => file === dir || file.startsWith(dir + sep))) return res.writeHead(403).end('Forbidden');
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) return res.writeHead(404).end(`Not found: ${pathname}`);
  res.writeHead(200, { 'Content-Type': MIME[/** @type {keyof typeof MIME} */ (extname(file).toLowerCase())] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
}
