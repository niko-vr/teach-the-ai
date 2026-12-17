#!/usr/bin/env node
// Offline replay demo. Serves the page and answers /api/turn with recorded
// real model answers. No network calls, no keys.
//
// Run: npm run demo   (or: node demo/server.mjs)

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import worker from '../worker.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(here, '..', 'public');
const port = Number.parseInt(process.env.PORT || '8787', 10);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    try {
      const html = await readFile(path.join(publicDir, 'index.html'));
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      });
      res.end(html);
    } catch {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Could not read public/index.html');
    }
    return;
  }

  if (url.pathname === '/api/turn') {
    if (req.method !== 'POST') {
      res.writeHead(405, { 'content-type': 'application/json', allow: 'POST' });
      res.end(JSON.stringify({ error: 'method_not_allowed' }));
      return;
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString('utf8');
    const request = new Request(`http://localhost:${port}/api/turn`, {
      method: 'POST',
      headers: { 'content-type': req.headers['content-type'] || '' },
      body: raw,
    });
    // No provider env is set, so the Worker chain falls through to replay.
    const response = await worker.fetch(request, {});
    const body = await response.text();
    res.writeHead(response.status, {
      'content-type': response.headers.get('content-type') || 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    });
    res.end(body);
    return;
  }

  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Teach the AI demo (offline replay): http://127.0.0.1:${port}`);
  console.log('Recorded real answers from Cloudflare Workers AI; no network calls.');
});
