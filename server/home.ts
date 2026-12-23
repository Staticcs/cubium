// Runs the shared world on hosts that start and stop servers by themselves (Vercel).
// The world lives in one server's memory, so exactly one server may own it at a time. Ownership is a small "lease" file
// that only one server can win, and every save checks that nobody else saved since. A server that lost the world can never overwrite it.
import { gzipSync, gunzipSync } from 'node:zlib'; import type http from 'node:http'; import type { WebSocket } from 'ws';
import { startServer } from './server.ts'; import type { Store } from './store.ts'; import { newToken } from './auth.ts';
export class Conflict extends Error {}
// tag = the version you last saw. null means "must not exist yet". Throws Conflict when someone else wrote first.
export interface Files { read(k: string): Promise<{ data: Buffer; tag: string } | null>; write(k: string, data: Buffer, tag: string | null): Promise<string> }
type Lease = { id: string; build: string; until: number; want?: string };
class WorldFile implements Store {
  data: Record<string, any> = {}; tag: string | null = null; f: Files; k: string; lost: () => void; constructor(f: Files, k: string, lost: () => void) { this.f = f; this.k = k; this.lost = lost; }
  async load() { const r = await this.f.read(this.k); if (r) { this.data = JSON.parse(gunzipSync(r.data).toString()); this.tag = r.tag; } return structuredClone(this.data); }
  async save(up: Record<string, any>, del: string[]) { const d = { ...this.data, ...up }; for (const k of del) delete d[k]; try { this.tag = await this.f.write(this.k, gzipSync(JSON.stringify(d)), this.tag); this.data = d; } catch (e) { if (e instanceof Conflict) this.lost(); throw e; } }
}
type Opt = { files: Files; build: string; prefix: string; world?: any; leaseMs?: number; beatMs?: number; settleMs?: number; later?: (p: Promise<unknown>) => void; log?: (...a: any[]) => void };
export class WorldHome {
  o: Opt; id = newToken().slice(0, 10); srv: Awaited<ReturnType<typeof startServer>> | null = null; tag: string | null = null; until = 0; beat: any = null; opening: Promise<boolean> | null = null; closing: Promise<void> | null = null; LEASE: number; BEAT: number; since = 0; gave = 0;
  constructor(o: Opt) { this.o = o; this.LEASE = o.leaseMs || 20_000; this.BEAT = o.beatMs || 2500; }
  key(n: string) { return this.o.prefix + n; }
  put(l: Lease, tag: string | null) { return this.o.files.write(this.key('lease.json'), Buffer.from(JSON.stringify(l)), tag); }
  mine(): Lease { return { id: this.id, build: this.o.build, until: Date.now() + this.LEASE }; }
  // true = this server owns the world and it is running. pull: bring the world here if another copy of this version has it
  async open(pull = true): Promise<boolean> { if (this.closing) await this.closing; if (this.srv && Date.now() < this.until) return true; if (this.opening) { const ok = await this.opening; if (ok || !pull) return ok; } return this.opening ??= this.claim(pull).finally(() => { this.opening = null; }); }
  async claim(pull: boolean): Promise<boolean> {
    if (this.srv) this.drop('the lease ran out while asleep'); // someone else may have changed the world meanwhile, so read it again
    const end = Date.now() + 12_000; for (;;) {
      const r = await this.o.files.read(this.key('lease.json')), l: Lease | null = r ? JSON.parse(r.data.toString()) : null;
      try {
        if (!l || l.id === this.id || l.until < Date.now()) { const m = this.mine(); this.tag = await this.put(m, r?.tag ?? null); this.until = m.until; break; }
        // The host sends new players here, so the world has to come here too. A copy that just gave the world away does not ask for it back
        if (l.build === this.o.build && (!pull || Date.now() - this.gave < 60_000)) return false;
        const me = l.build === this.o.build ? this.id : this.o.build; if (l.want !== me) await this.put({ ...l, want: me }, r!.tag);
      } catch (e) { if (!(e instanceof Conflict)) throw e; }
      if (Date.now() > end) return false; await new Promise(f => setTimeout(f, 400 + Math.random() * 300));
    }
    const file = new WorldFile(this.o.files, this.key('world.json.gz'), () => this.drop('someone else saved the world'));
    this.since = Date.now(); this.srv = await startServer({ store: file, port: 0, headless: true, saveMs: 5000, ...this.o.world }); this.o.log?.('world opened', this.id);
    this.beat = setInterval(() => void this.renew(), this.BEAT); return true;
  }
  busy = false;
  async renew() {
    if (this.busy || !this.srv) return; this.busy = true; try { const m = this.mine(); this.tag = await this.put(m, this.tag); this.until = m.until; }
    catch (e) {
      if (e instanceof Conflict) { const r = await this.o.files.read(this.key('lease.json')).catch(() => null), l: Lease | null = r ? JSON.parse(r.data.toString()) : null; if (l?.id === this.id && l.want) { this.tag = r!.tag; if (Date.now() - this.since > (this.o.settleMs ?? 12_000)) { this.gave = Date.now(); await this.close('handing over to ' + l.want); } } else if (l?.id === this.id) this.tag = r!.tag; else if (l) this.drop('another server took over'); }
      else { this.o.log?.('lease renewal failed', (e as Error).message); if (Date.now() > this.until - 2000) this.drop('could not keep the lease'); }
    } finally { this.busy = false; }
  }
  // Leave politely: save, free the world, send players to reconnect
  close(why: string) { return this.closing ??= (async () => { const s = this.srv; if (!s) return; this.srv = null; clearInterval(this.beat); this.o.log?.('world closed:', why); s.tell({ t: 'moved' }); try { await s.stop(); } catch (e) { this.o.log?.('last save failed', (e as Error).message); void s.stop(true); } await this.put({ ...this.mine(), until: 0 }, this.tag).catch(() => {}); this.until = 0; })().finally(() => { this.closing = null; }); }
  drop(why: string) { const s = this.srv; if (!s) return; this.srv = null; this.until = 0; clearInterval(this.beat); this.o.log?.('world dropped:', why); s.tell({ t: 'moved' }); void s.stop(true); }
  // A new player connection. Their first messages wait until the world is ready.
  async accept(ws: WebSocket, req: http.IncomingMessage) {
    const early: [any, boolean][] = [], hold = (d: any, b: boolean) => { if (early.length < 20) early.push([d, b]); }; ws.on('message', hold); ws.on('error', () => {}); let ok = false;
    // A browser that was turned away tries again, usually reaching the right server. Only after several misses does the world move
    const n = new URL(req.url || '/', 'http://x').searchParams.get('try'); try { ok = await this.open(n === null || +n >= 6); } catch (e) { this.o.log?.('could not open the world', (e as Error).message); }
    ws.off('message', hold); if (ws.readyState !== 1) return; if (!ok || !this.srv) { ws.send('{"t":"busy"}'); return ws.close(); }
    const s = this.srv; s.accept(ws, req); ws.send(JSON.stringify({ t: 'at', id: this.id })); for (const [d, b] of early) ws.emit('message', d, b);
    ws.on('close', () => { if (this.srv === s && !s.conns.size) this.later(this.rest(s)); });
  }
  later(p: Promise<unknown>) { try { this.o.later?.(p); } catch { /* outside a request */ } p.catch(e => this.o.log?.(e.message)); }
  // Everyone left: save now, and close if nobody comes back within a moment
  async rest(s: NonNullable<WorldHome['srv']>) { await s.save(); await new Promise(f => setTimeout(f, 3000)); if (this.srv === s && !s.conns.size) await this.close('nobody online'); }
}
