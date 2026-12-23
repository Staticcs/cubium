import { Game } from '../shared/game.ts';
import { plotRect, GROUND } from '../shared/world.ts';
export function rig(cfg: any = {}, mode: 'gold' | 'token' = 'gold') {
  const clock = { t: Date.UTC(2026, 11, 1, 12) }; const out: { to: any; m: any }[] = [];
  const g = new Game({ cfg: { newAccountTradeMs: 0, tradeLevel: 1, ...cfg }, now: () => clock.t, emit: (to, m) => out.push({ to, m }), claimMode: mode });
  const add = (id: string, gold = 0) => { const p = g.create(id, id); p.gold = gold; g.join(id); return p; };
  const put = (id: string, x: number, z: number) => { const p = g.players.get(id)!; p.x = x; p.z = z; p.y = g.world.groundAt(x, z, 46) || GROUND; g.online.get(id)!.budget = 14; };
  const onPlot = (id: string, plot: number, dx = 3, dz = 3) => { const r = plotRect(plot); put(id, r.x + dx + .5, r.z + dz + .5); return r; };
  const last = (id: string) => out.filter(o => o.to === id && o.m.t === 'toast').at(-1)?.m.m || '';
  return { g, clock, out, add, put, onPlot, last, do: (id: string, m: any) => g.handle(id, m) };
}
