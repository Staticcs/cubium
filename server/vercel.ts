// The multiplayer server as one Vercel Function. Bundled into .server/play.mjs by tools/bundle-server.mjs; api/play.js serves it.
import http from 'node:http'; import { WebSocketServer } from 'ws'; import { get, put, BlobPreconditionFailedError } from '@vercel/blob'; import { waitUntil } from '@vercel/functions';
import { WorldHome, Conflict, type Files } from './home.ts';
const E = process.env;
const files: Files = {
  async read(k) { const r = await get(k, { access: 'private', useCache: false }); if (!r || r.statusCode !== 200) return null; return { data: Buffer.from(await new Response(r.stream).arrayBuffer()), tag: r.blob.etag }; },
  async write(k, data, tag) { try { const r = await put(k, data, { access: 'private', addRandomSuffix: false, contentType: 'application/octet-stream', cacheControlMaxAge: 60, ...(tag === null ? { allowOverwrite: false } : { allowOverwrite: true, ifMatch: tag }) }); return r.etag; } catch (e: any) { if (e instanceof BlobPreconditionFailedError || (tag === null && /already exists/i.test(e?.message || ''))) throw new Conflict(e.message); throw e; } },
};
const origins = [E.VERCEL_PROJECT_PRODUCTION_URL, E.VERCEL_URL, E.VERCEL_BRANCH_URL, ...(E.EXTRA_ORIGINS || '').split(',')].map(h => h?.trim()).filter(Boolean).map(h => 'https://' + h!.replace(/^https?:\/\//, ''));
const home = new WorldHome({ files, build: E.VERCEL_DEPLOYMENT_ID || E.VERCEL_URL || 'local', prefix: `worlds/${E.VERCEL_ENV || 'dev'}/`, later: p => waitUntil(p), log: console.log, world: { origin: origins[0], maxOnline: 80, ip: (q: http.IncomingMessage) => String(q.headers['x-real-ip'] || q.headers['x-forwarded-for'] || '').split(',')[0].trim() } });
const web = http.createServer((_q, r) => { r.setHeader('content-type', 'application/json'); r.setHeader('cache-control', 'no-store'); r.end(JSON.stringify({ ok: true, online: home.srv?.online() ?? 0 })); });
const wss = new WebSocketServer({ server: web, maxPayload: 4096, perMessageDeflate: { threshold: 2048 }, verifyClient: ({ origin }: { origin: string }) => origins.includes(origin) });
const LIFE = Number(E.CONNECTION_MS || 660_000); // the host cuts connections at 800 s, so ask players to hop to a fresh one before that
wss.on('connection', (ws, req) => { const t = setTimeout(() => { if (ws.readyState === 1) ws.send('{"t":"renew"}'); }, LIFE); ws.on('close', () => clearTimeout(t)); void home.accept(ws, req); });
process.on('SIGTERM', () => { void home.close('the host is stopping this server'); });
export default web;
