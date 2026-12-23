import test from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import { WebSocketServer } from 'ws';
import { WorldHome, Conflict, type Files } from '../server/home.ts'; import { wait, Bot } from './bot.ts';
const disk = () => { const m = new Map<string, { data: Buffer; tag: string }>(); let n = 0; const f: Files = { async read(k) { await wait(3); return m.get(k) || null; }, async write(k, data, tag) { await wait(3); if ((m.get(k)?.tag ?? null) !== tag) throw new Conflict('changed'); const t = 't' + ++n; m.set(k, { data, tag: t }); return t; } }; return { m, f }; };
async function host(f: Files, build: string) { const home = new WorldHome({ files: f, build, prefix: 'w/', leaseMs: 1500, beatMs: 150, settleMs: 200, world: { quiet: true } }), web = http.createServer(), wss = new WebSocketServer({ server: web }); wss.on('connection', (ws, q) => void home.accept(ws, q)); await new Promise<void>(r => web.listen(0, r)); return { home, port: (web.address() as any).port as number, stop: async () => { await home.close('test'); wss.close(); web.close(); } }; }
test('when new players land on another copy, the world moves there and everyone meets again', async () => {
  const d = disk(), a = await host(d.f, 'v1'), b = await host(d.f, 'v1'); const p = new Bot(a.port); await p.hello('Ann'); a.home.srv!.g.players.get(p.id)!.gold = 777; await wait(300);
  const q = new Bot(b.port); await q.open(); q.send({ t: 'hello', name: 'Bo' }); await q.get('init', () => true, 8000); await p.get('moved'); assert.equal(a.home.srv, null); const back = new Bot(b.port), i = await back.hello('x', { token: p.token }); assert.equal(i.you.gold, 777); await back.get('players', m => m.p.length === 2);
  const lost = await new Bot(a.port).open(); await lost.get('busy'); assert.ok(b.home.srv, 'the copy that gave the world away does not pull it back'); back.ws.close(); q.ws.close(); await wait(3500); assert.equal(b.home.srv, null, 'closes when empty'); await a.stop(); await b.stop();
});
test('a new version takes over from the old one without losing anything', async () => {
  const d = disk(), a = await host(d.f, 'v1'), b = await host(d.f, 'v2'); const p = new Bot(a.port); await p.hello('Bo'); a.home.srv!.g.players.get(p.id)!.gold = 4321; const r = new Bot(b.port), i = await r.hello('x', { token: p.token }); assert.equal(i.you.gold, 4321); await p.get('moved'); await wait(100); assert.ok(p.closed); assert.equal(a.home.srv, null); await a.stop(); await b.stop();
});
test('a server that slept past its lease cannot overwrite newer progress', async () => {
  const d = disk(), a = await host(d.f, 'v1'), b = await host(d.f, 'v1'); const p = new Bot(a.port); await p.hello('Cy'); await a.home.srv!.save(); clearInterval(a.home.beat); await wait(1700); // asleep
  const r = new Bot(b.port); await r.hello('x', { token: p.token }); b.home.srv!.g.players.get(p.id)!.gold = 99999; await b.home.srv!.save(); a.home.srv!.g.players.get(p.id)!.gold = 1; await a.home.srv?.save().catch(() => {}); assert.equal(a.home.srv, null, 'the old copy gives up');
  await r.ws.close(); await b.stop(); const c = await host(d.f, 'v1'), z = new Bot(c.port), i = await z.hello('x', { token: p.token }); assert.equal(i.you.gold, 99999); await a.stop(); await c.stop();
});
test('hopping to a fresh connection keeps you in the world', async () => {
  const d = disk(), a = await host(d.f, 'v1'); const w = new Bot(a.port); await w.hello('Watch'); const p = new Bot(a.port); await p.hello('Dee'); await w.get('players', m => m.p.length === 2); w.msgs = []; const n = await new Bot(a.port).open(); n.send({ t: 'hello', token: p.token, resume: true }); await n.get('resumed'); await n.get('players', m => m.p.length === 2); await wait(300); assert.ok(p.closed); assert.ok(!w.msgs.some((m: any) => m.t === 'gone'), 'nobody saw them leave'); await a.stop();
});
