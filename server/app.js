// HTTP static server + WebSocket endpoint.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { GameServer } from './game.js';
import { FallingServer } from './falling/server.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const SHARED = path.join(ROOT, 'shared');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

function resolveStatic(urlPath) {
  let p;
  try { p = decodeURIComponent(urlPath.split('?')[0]); } catch { return null; }
  if (p.includes('\0')) return null;
  let base = PUBLIC;
  if (p.startsWith('/shared/')) { base = SHARED; p = p.slice('/shared'.length); }
  if (p === '/' || p === '') p = '/index.html';
  else if (p.endsWith('/')) p += 'index.html';
  const full = path.normalize(path.join(base, p));
  if (!full.startsWith(base + path.sep)) return null; // path traversal guard
  return full;
}

export function startServer({ port = process.env.PORT || 3000, host = '0.0.0.0', timings, log = console.log } = {}) {
  const game = new GameServer({ timings, log });
  const falling = new FallingServer({ log });

  const server = http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
    if (req.url === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: true, ...game.stats(), falling: falling.stats() }));
      return;
    }
    if (req.url === '/falling' || req.url.startsWith('/falling?')) {
      res.writeHead(301, { Location: '/falling/' + req.url.slice('/falling'.length) }); res.end(); return;
    }
    const file = resolveStatic(req.url);
    if (!file) { res.writeHead(400); res.end('Bad request'); return; }
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); return; }
      const etag = `"${st.size.toString(36)}-${st.mtimeMs.toString(36)}"`;
      const isVendor = file.includes(`${path.sep}vendor${path.sep}`);
      const headers = {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': isVendor ? 'public, max-age=86400' : 'no-cache',
        ETag: etag,
        'X-Content-Type-Options': 'nosniff',
      };
      if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); res.end(); return; }
      headers['Content-Length'] = st.size;
      res.writeHead(200, headers);
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(file).pipe(res);
    });
  });

  // Two games share one server: /ws = Hide & Seek, /fws = The Art of Falling
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 });
  const fwss = new WebSocketServer({ noServer: true, maxPayload: 160 * 1024 });
  wss.on('connection', ws => game.onConnection(ws));
  fwss.on('connection', ws => falling.onConnection(ws));
  server.on('upgrade', (req, socket, head) => {
    const p = (req.url || '').split('?')[0];
    const target = p === '/ws' ? wss : p === '/fws' ? fwss : null;
    if (!target) { socket.destroy(); return; }
    target.handleUpgrade(req, socket, head, ws => target.emit('connection', ws, req));
  });

  // Drop dead sockets (phones that went to sleep without closing the connection)
  const heartbeat = setInterval(() => {
    for (const ws of [...wss.clients, ...fwss.clients]) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false;
      try { ws.ping(); } catch {}
    }
  }, 10000);

  return new Promise(resolve => {
    server.listen(port, host, () => {
      const actualPort = server.address().port;
      resolve({
        port: actualPort, game, falling, server, wss,
        close: () => new Promise(r => {
          clearInterval(heartbeat);
          game.stop(); falling.stop();
          for (const ws of [...wss.clients, ...fwss.clients]) ws.terminate();
          wss.close(); fwss.close();
          server.close(() => r());
        }),
      });
    });
  });
}
