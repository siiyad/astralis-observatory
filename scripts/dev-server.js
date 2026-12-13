/**
 * ASTRALIS — zero-dependency local development server.
 *
 *   node scripts/dev-server.js
 *
 * Serves the static observatory with correct MIME types and mounts every
 * ./api/*.js handler exactly as Vercel does. Reads .env / .env.local with a
 * tiny built-in parser — no npm packages, no build step, no frontend bundler.
 */
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// This file lives in scripts/, but it serves the project root and mounts the
// root-level api/ directory, so every path below resolves one level up.
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';

/* ------------------------------------------------------------------ *
 *  .env loader — KEY=value, quotes, comments, export prefix
 * ------------------------------------------------------------------ */
function loadEnvFile(file) {
  let raw;
  try { raw = fs.readFileSync(file, 'utf8'); } catch { return; }
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(trimmed);
    if (!match) continue;
    const [, key, rest] = match;
    let value = rest;
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    } else {
      const hash = value.indexOf(' #');
      if (hash >= 0) value = value.slice(0, hash);
    }
    value = value.replace(/\\n/g, '\n').trim();
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile(path.join(ROOT, '.env'));
loadEnvFile(path.join(ROOT, '.env.local'));

/* ------------------------------------------------------------------ *
 *  MIME table
 * ------------------------------------------------------------------ */
const MIME = new Map(Object.entries({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.hdr': 'application/octet-stream',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm'
}));

function cacheControlFor(extname, pathname) {
  if (pathname.startsWith('/textures/')) return 'public, max-age=31536000, immutable';
  if (extname === '.html' || pathname === '/' || pathname === '') return 'no-cache';
  // Dev server: always revalidate code so an edit is never masked by a stale
  // module graph or stylesheet.
  if (extname === '.js' || extname === '.css') return 'no-cache';
  return 'public, max-age=86400';
}

/* ------------------------------------------------------------------ *
 *  API bridge — mount the Vercel handler unchanged
 * ------------------------------------------------------------------ */
const apiHandlers = new Map();
function getApiHandler(name) {
  if (!/^[a-z0-9-]+$/i.test(name)) return Promise.reject(new Error('Invalid API route'));
  if (!apiHandlers.has(name)) {
    const file = path.join(ROOT, 'api', `${name}.js`);
    const promise = import(pathToFileURL(file).href).then((mod) => {
      if (typeof mod.default !== 'function') throw new Error(`api/${name}.js has no default export`);
      return mod.default;
    });
    // Cache the promise; a broken import is evicted so the next request can
    // pick up a fixed file without restarting the dev server.
    promise.catch(() => apiHandlers.delete(name));
    apiHandlers.set(name, promise);
  }
  return apiHandlers.get(name);
}

function createResShim(res) {
  const shim = {
    statusCode: 200,
    headersSent: false,
    setHeader(name, value) { res.setHeader(name, value); return shim; },
    getHeader(name) { return res.getHeader(name); },
    status(code) { shim.statusCode = code; return shim; },
    json(payload) {
      if (shim.headersSent) return shim;
      shim.headersSent = true;
      const body = JSON.stringify(payload);
      res.statusCode = shim.statusCode;
      if (!res.hasHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Length', Buffer.byteLength(body));
      res.end(body);
      return shim;
    },
    send(payload) {
      if (shim.headersSent) return shim;
      shim.headersSent = true;
      res.statusCode = shim.statusCode;
      if (typeof payload === 'object') return shim.json(payload);
      res.end(String(payload ?? ''));
      return shim;
    },
    end(payload) {
      if (shim.headersSent) return shim;
      shim.headersSent = true;
      res.statusCode = shim.statusCode;
      res.end(payload);
      return shim;
    }
  };
  return shim;
}

function readBody(req, limit = 1_000_000) {
  return new Promise((resolve) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > limit) { resolve(Buffer.alloc(0)); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', () => resolve(Buffer.alloc(0)));
  });
}

async function handleApi(req, res, url, name) {
  const query = Object.fromEntries(url.searchParams.entries());
  let body;
  if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
    const raw = await readBody(req);
    if (raw.length) {
      try { body = JSON.parse(raw.toString('utf8')); } catch { body = {}; }
    } else {
      body = {};
    }
  }
  const reqShim = Object.assign(req, { query, body });
  const resShim = createResShim(res);
  try {
    const handler = await getApiHandler(name);
    await handler(reqShim, resShim);
    if (!resShim.headersSent) {
      resShim.status(204).end();
    }
  } catch (error) {
    console.error(`[ASTRALIS] /api/${name} crashed:`, error);
    if (!resShim.headersSent) {
      resShim.status(500).json({
        ok: false,
        error: 'API handler crashed',
        detail: String(error?.message || error).slice(0, 240)
      });
    }
  }
}

/* ------------------------------------------------------------------ *
 *  Static file serving with traversal protection
 * ------------------------------------------------------------------ */
function safePath(pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch { decoded = pathname; }
  const normalized = path.normalize(decoded).replace(/^([/\\])+/, '');
  const absolute = path.resolve(ROOT, normalized);
  if (absolute !== ROOT && !absolute.startsWith(ROOT + path.sep)) return null;
  return absolute;
}

async function sendFile(req, res, filePath, pathname) {
  let stat;
  try { stat = await fsp.stat(filePath); } catch { return false; }
  if (stat.isDirectory()) {
    const index = path.join(filePath, 'index.html');
    try { stat = await fsp.stat(index); } catch { return false; }
    filePath = index;
  }
  const extname = path.extname(filePath).toLowerCase();
  res.statusCode = 200;
  res.setHeader('Content-Type', MIME.get(extname) || 'application/octet-stream');
  res.setHeader('Content-Length', stat.size);
  res.setHeader('Cache-Control', cacheControlFor(extname, pathname));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Accept-Ranges', 'none');
  if (req.method === 'HEAD') return res.end();
  await new Promise((resolve, reject) => {
    const stream = fs.createReadStream(filePath);
    stream.on('error', reject);
    stream.on('end', resolve);
    stream.pipe(res);
  });
  return true;
}

/* ------------------------------------------------------------------ *
 *  Server
 * ------------------------------------------------------------------ */
const server = http.createServer(async (req, res) => {
  const started = Date.now();
  let url;
  try {
    url = new URL(req.url || '/', `http://${req.headers.host || `${HOST}:${PORT}`}`);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad request');
    return;
  }

  res.on('finish', () => {
    if (url.pathname.startsWith('/api/')) {
      console.log(`${req.method} ${url.pathname}${url.search} → ${res.statusCode} (${Date.now() - started} ms)`);
    }
  });

  try {
    const apiMatch = /^\/api\/([a-z0-9-]+)\/?$/i.exec(url.pathname);
    if (apiMatch) {
      return await handleApi(req, res, url, apiMatch[1]);
    }
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Unknown API route' }));
      return;
    }

    const filePath = safePath(url.pathname === '/' ? '/index.html' : url.pathname);
    if (!filePath) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }
    const served = await sendFile(req, res, filePath, url.pathname);
    if (!served) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
    }
  } catch (error) {
    console.error('[ASTRALIS] request failed:', error);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal server error');
    } else {
      res.end();
    }
  }
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`\n[ASTRALIS] Port ${PORT} is already in use. Set PORT=3001 and retry.\n`);
  } else {
    console.error('[ASTRALIS] server error:', error);
  }
  process.exitCode = 1;
});

server.listen(PORT, HOST, () => {
  const ai = [
    process.env.GEMINI_API_KEY ? 'Gemini' : null,
    process.env.NVIDIA_API_KEY ? 'NVIDIA NIM' : null
  ].filter(Boolean);
  console.log('');
  console.log('  ASTRALIS OBSERVATORY — local runtime');
  console.log(`  http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  console.log(`  static root : ${ROOT}`);
  console.log(`  live API    : /api/live-space · /api/nasa-media`);
  console.log(`  AI provider : ${ai.length ? ai.join(' → ') : 'offline (add keys to .env)'}`);
  console.log('');
});
