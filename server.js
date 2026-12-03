// Hostinger / Node server entry point (Express). Same API handler as Vercel; `npm start` -> http://localhost:3000
// Reads WDG_AUTH from the environment or from data/wdg-auth.json (git-ignored).
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from './lib/handler.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, 'public');
// Short client links live in a folder outside the app, so a redeploy does not break links that are still valid.
if (!process.env.SHARE_DIR && !process.env.VERCEL && !process.env.KV_REST_API_URL) process.env.SHARE_DIR = path.join(os.homedir(), '.wdg-shares');
if (!process.env.WDG_AUTH) { try { process.env.WDG_AUTH = fs.readFileSync(path.join(here, 'data/wdg-auth.json'), 'utf8').trim(); } catch { /* not configured */ } }

const API = new Set(['login', 'logout', 'me', 'leads', 'analyze', 'share', 'intake', 'ai']);
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);

app.get('/healthz', (req, res) => res.json({ ok: true }));

app.all('/api/:name', express.json({ limit: '6.5mb' }), async (req, res) => {
  const name = req.params.name;
  if (!API.has(name)) return res.status(404).json({ error: 'Not found' });
  try {
    const limit = name === 'intake' ? 6_500_000 : 400_000;
    if (Number(req.headers['content-length'] || 0) > limit) return res.status(413).json({ error: 'Body too large' });
    const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress;
    const out = await handle(name, { method: req.method, headers: req.headers, ip, body: req.method === 'POST' ? (req.body || {}) : {}, query: req.query });
    if (out.headers) for (const [k, v] of Object.entries(out.headers)) res.setHeader(k, v);
    res.status(out.status).json(out.json);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// Client links: /s/<token> shows the private preview page.
app.get(/^\/s\/[\w.-]+$/, (req, res) => {
  res.set({ 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store' });
  res.sendFile(path.join(root, 'share.html'));
});

app.use(express.static(root, { index: 'index.html', etag: true, setHeaders: (res, file) => { res.setHeader('cache-control', file.includes(`${path.sep}stock${path.sep}`) && file.endsWith('.jpg') ? 'public, max-age=604800, immutable' : 'no-cache'); } }));
app.use((req, res) => res.status(404).type('text/plain').send('Not found'));
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => res.status(err && err.status === 413 ? 413 : 400).json({ error: err && err.type === 'entity.parse.failed' ? 'Bad JSON' : (err && err.message) || 'Bad request' }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Web Design Generator running on http://localhost:${PORT}`));
