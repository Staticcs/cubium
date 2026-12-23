// The client talks to one interface; behind it is either a local game or a server.
import { Game } from '../../shared/game.ts';
import { SOLO } from '../../shared/config.ts';
export type Net = { send: (m: any) => void; close: () => void; solo: boolean; reset?: () => void };
const OLD = 'skyclaim.solo.v1'; let KEY = OLD;
export const store = { get(k: string) { try { return localStorage.getItem(k); } catch { return null; } }, set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* private mode */ } }, del(k: string) { try { localStorage.removeItem(k); } catch { /* */ } } };
// one saved world per wallet. The first wallet used in a browser takes over the world saved before wallets
export function soloFor(wallet: string) { KEY = wallet ? OLD + '.' + wallet : OLD; if (wallet && !store.get(KEY)) { const o = store.get(OLD); if (o) { store.set(KEY, o); if (store.get(KEY)) store.del(OLD); } } }
export function solo(name: string, skin: number, on: (m: any) => void): Net {
  const g = new Game({ cfg: SOLO, emit: (to, m) => { if (to === null || to === 'me') queueMicrotask(() => on(structuredClone(m))); } });
  let saved = null; try { saved = JSON.parse(store.get(KEY) || 'null'); } catch { /* start fresh */ }
  if (saved) g.load(saved); if (!g.players.has('me')) g.create('me', name, skin); const p = g.players.get('me')!; p.name = name; p.skin = skin;
  on(structuredClone(g.join('me')));
  const save = () => store.set(KEY, JSON.stringify(g.dump())); const a = setInterval(() => { g.tick(); on({ t: 'mobs', m: g.mobView() }); }, 100), b = setInterval(save, 5000); addEventListener('pagehide', save); document.addEventListener('visibilitychange', save);
  (globalThis as any).__game = g;
  return { solo: true, send: m => g.handle('me', m), close: () => { clearInterval(a); clearInterval(b); save(); }, reset: () => { clearInterval(a); clearInterval(b); removeEventListener('pagehide', save); document.removeEventListener('visibilitychange', save); store.del(KEY); } };
}
// Hosts move the world between servers now and then: "busy" and "moved" mean try again, "renew" means hop to a fresh connection without leaving.
export function online(url: string, hello: any, on: (m: any) => void, onClose: (why: string) => void): Net {
  let cur: WebSocket | null = null, dead = false, tries = 0, busy = 0, timer: any = 0, joined = false, warned = false, hopper: WebSocket | null = null; const token = () => store.get('skyclaim.token');
  const end = (why: string) => { if (dead) return; dead = true; clearTimeout(timer); cur?.close(); onClose(why); };
  const again = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => open(false), ms); };
  const open = (hop: boolean) => {
    if (dead) return; const ws = new WebSocket(url + '?try=' + busy); let live = false, told = false; if (hop) hopper = ws; else cur = ws; const late = setTimeout(() => { if (!live) ws.close(); }, 20_000);
    ws.onopen = () => ws.send(JSON.stringify({ ...hello, proof: joined ? undefined : hello.proof, t: 'hello', token: token(), resume: hop || undefined }));
    ws.onmessage = e => { const m = JSON.parse(e.data); if (dead) return; switch (m.t) {
      case 'token': store.set('skyclaim.token', m.token); break; case 'at': break;
      case 'busy': told = true; if (hopper === ws) { hopper = null; if (cur) { setTimeout(() => cur && open(true), 4000); ws.close(); break; } } busy++; if (cur === ws || !cur) { if (busy > 45) end('The online world is busy right now. Try again in a minute.'); else again(120 + Math.random() * 250 + busy * 45); } ws.close(); break;
      case 'moved': told = true; if (cur === ws) { cur = null; again(400 + Math.random() * 600); } ws.close(); break;
      case 'renew': if (cur === ws) open(true); break;
      case 'refused': if (cur === ws) { if (m.need === 'wallet') { store.del('skyclaim.wallet'); store.del('skyclaim.token'); } end(m.m); } break;
      case 'init': case 'resumed': live = joined = true; tries = busy = 0; warned = false; cur = ws; if (hopper === ws) hopper = null; if (m.t === 'init') on(m); break;
      default: if (cur === ws) on(m); } };
    ws.onclose = () => { clearTimeout(late); if (dead || told) return; if (hopper === ws) { hopper = null; if (cur) return; } else { if (cur !== ws) return; cur = null; if (hopper) return; } if (++tries > 7) return end(joined ? 'Lost the connection to the online world.' : 'Could not reach the online world. Solo play still works.'); if (joined && !warned) { warned = true; on({ t: 'toast', m: 'Reconnecting…' }); } again(Math.min(5000, 500 * tries)); };
  };
  open(false); return { solo: false, send: m => { if (cur?.readyState === 1 && joined) cur.send(JSON.stringify(m)); }, close: () => { dead = true; clearTimeout(timer); cur?.close(); } };
}
// Land data for the map before joining
export function peekSolo() { try { const o = JSON.parse(store.get(KEY) || 'null'); if (!o) return null; return { open: o.open, plots: Object.keys(o).filter(k => k.startsWith('l:')).map(k => ({ ...o[k], active: o[k].paid > Date.now() })) }; } catch { return null; } }
export async function peekOnline(url: string): Promise<any> { for (let i = 0; i < 20; i++) { const m = await new Promise<any>((ok, no) => { const ws = new WebSocket(url + '?try=' + i), t = setTimeout(() => { ws.close(); no(new Error('timeout')); }, 15_000); ws.onopen = () => ws.send('{"t":"land"}'); ws.onerror = () => { clearTimeout(t); no(new Error('offline')); }; ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'land' || m.t === 'busy' || m.t === 'moved') { clearTimeout(t); ws.close(); ok(m); } }; }); if (m.t === 'land') return m; await new Promise(f => setTimeout(f, 400)); } throw new Error('busy'); }
