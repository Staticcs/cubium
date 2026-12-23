// The client talks to one interface; behind it is either a local game or a server.
import { Game } from '../../shared/game.ts';
import { SOLO } from '../../shared/config.ts';
export type Net = { send: (m: any) => void; close: () => void; solo: boolean; reset?: () => void };
const KEY = 'skyclaim.solo.v1';
export const store = { get(k: string) { try { return localStorage.getItem(k); } catch { return null; } }, set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* private mode */ } }, del(k: string) { try { localStorage.removeItem(k); } catch { /* */ } } };
export function solo(name: string, skin: number, on: (m: any) => void): Net {
  const g = new Game({ cfg: SOLO, emit: (to, m) => { if (to === null || to === 'me') queueMicrotask(() => on(structuredClone(m))); } });
  let saved = null; try { saved = JSON.parse(store.get(KEY) || 'null'); } catch { /* start fresh */ }
  if (saved) g.load(saved); if (!g.players.has('me')) g.create('me', name, skin); const p = g.players.get('me')!; p.name = name; p.skin = skin;
  on(structuredClone(g.join('me')));
  const save = () => store.set(KEY, JSON.stringify(g.dump())); const a = setInterval(() => { g.tick(); on({ t: 'mobs', m: g.mobView() }); }, 100), b = setInterval(save, 5000); addEventListener('pagehide', save); document.addEventListener('visibilitychange', save);
  (globalThis as any).__game = g;
  return { solo: true, send: m => g.handle('me', m), close: () => { clearInterval(a); clearInterval(b); save(); }, reset: () => { clearInterval(a); clearInterval(b); removeEventListener('pagehide', save); document.removeEventListener('visibilitychange', save); store.del(KEY); } };
}
export function online(url: string, hello: any, on: (m: any) => void, onClose: (why: string) => void): Net {
  let ws: WebSocket, dead = false, tries = 0, why = '';
  const go = () => { ws = new WebSocket(url); ws.onopen = () => { tries = 0; const token = store.get('skyclaim.token'); ws.send(JSON.stringify({ ...hello, t: 'hello', token })); };
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'token') store.set('skyclaim.token', m.token); else if (m.t === 'refused') { dead = true; why = m.m; ws.close(); } else on(m); };
    ws.onclose = () => { if (dead || tries > 5) onClose(why || 'Lost the connection to the server.'); else { tries++; on({ t: 'toast', m: 'Reconnecting…' }); setTimeout(go, 800 * tries); } }; };
  go(); return { solo: false, send: m => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); }, close: () => { dead = true; ws.close(); } };
}
// Land data for the map before joining
export function peekSolo() { try { const o = JSON.parse(store.get(KEY) || 'null'); if (!o) return null; return { open: o.open, plots: Object.keys(o).filter(k => k.startsWith('l:')).map(k => ({ ...o[k], active: o[k].paid > Date.now() })) }; } catch { return null; } }
export const peekOnline = (url: string) => new Promise<any>((ok, no) => { const ws = new WebSocket(url), t = setTimeout(() => { ws.close(); no(new Error('timeout')); }, 6000); ws.onopen = () => ws.send('{"t":"land"}'); ws.onerror = () => { clearTimeout(t); no(new Error('offline')); }; ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'land') { clearTimeout(t); ws.close(); ok(m); } }; });
