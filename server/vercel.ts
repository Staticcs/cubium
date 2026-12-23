// The multiplayer server as one Vercel Function. Bundled into .server/play.mjs by tools/bundle-server.mjs; api/play.js serves it.
import http from 'node:http'; import { WebSocketServer } from 'ws'; import { get, put, BlobPreconditionFailedError } from '@vercel/blob'; import { waitUntil } from '@vercel/functions';
import { ONLINE } from '../shared/config.ts'; import { WorldHome, Conflict, type Files } from './home.ts';
const E = process.env;
const files: Files = {
  async read(k) { const r = await get(k, { access: 'private', useCache: false }); if (!r || r.statusCode !== 200) return null; return { data: Buffer.from(await new Response(r.stream).arrayBuffer()), tag: r.blob.etag }; },
  async write(k, data, tag) { try { const r = await put(k, data, { access: 'private', addRandomSuffix: false, contentType: 'application/octet-stream', cacheControlMaxAge: 60, ...(tag === null ? { allowOverwrite: false } : { allowOverwrite: true, ifMatch: tag }) }); return r.etag; } catch (e: any) { if (e instanceof BlobPreconditionFailedError || (tag === null && /already exists/i.test(e?.message || ''))) throw new Conflict(e.message); throw e; } },
};
declare const __BUILD__: string; // unique for every build, set by tools/bundle-server.mjs
const extra = (E.EXTRA_ORIGINS || '').split(',').map(h => h.trim()).filter(Boolean), site = 'https://' + (E.VERCEL_PROJECT_PRODUCTION_URL || E.VERCEL_URL || 'cubium.vercel.app');
// only pages from this same site may connect
const ours = (origin: string | undefined, q: http.IncomingMessage) => { try { const h = new URL(origin || '').host; return h === q.headers['x-forwarded-host'] || h === q.headers.host || extra.includes(origin!); } catch { return false; } };
const home = new WorldHome({ files, build: __BUILD__, prefix: `worlds/${E.VERCEL_ENV || 'dev'}/`, later: p => waitUntil(p), log: console.log, world: { origin: site, maxOnline: 80, needWallet: true, siteOf: (q: http.IncomingMessage) => q.headers.origin, ip: (q: http.IncomingMessage) => String(q.headers['x-real-ip'] || q.headers['x-forwarded-for'] || '').split(',')[0].trim() } });
const web = http.createServer((_q, r) => { r.setHeader('content-type', 'application/json'); r.setHeader('cache-control', 'no-store'); r.end(JSON.stringify({ ok: true, multiplayer: ONLINE, online: home.srv?.online() ?? 0 })); });
const wss = new WebSocketServer({ server: web, maxPayload: 4096, perMessageDeflate: { threshold: 2048 }, verifyClient: ({ origin, req }: { origin: string; req: http.IncomingMessage }) => { const ok = ours(origin, req); if (!ok) console.log('refused a connection from', origin, 'to', req.headers['x-forwarded-host'] || req.headers.host); return ok; } });
const LIFE = Number(E.CONNECTION_MS || 660_000); // the host cuts connections at 800 s, so ask players to hop to a fresh one before that
wss.on('connection', (ws, req) => { if (!ONLINE) { ws.on('error', () => {}); ws.send(JSON.stringify({ t: 'refused', m: 'Multiplayer is off right now. Reload the page to play.' })); return ws.close(); } const t = setTimeout(() => { if (ws.readyState === 1) ws.send('{"t":"renew"}'); }, LIFE); ws.on('close', () => clearTimeout(t)); void home.accept(ws, req); });
process.on('SIGTERM', () => { void home.close('the host is stopping this server'); });
export default web;
