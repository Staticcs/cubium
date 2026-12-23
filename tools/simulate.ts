// Economy simulation. The pot, yields, cuts, fees and upkeep come from the real game code; how people behave is assumed below.
// Usage: node tools/simulate.ts [players] [days]
import { Game, countPoints } from '../shared/game.ts'; import { CFG } from '../shared/config.ts';
const N = +(process.argv[2] || 5000), DAYS = +(process.argv[3] || 180);
let seed = 1; const R = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
type A = { kind: 'bot' | 'casual' | 'regular' | 'owner'; gold: number; plot?: 'dock' | 'inner' | 'rim'; want: number; earned: number; owed: number };
export function run(name: string, o: { players?: number; bots?: number; owners?: number; shock?: (d: number) => number; cfg?: any } = {}) {
  seed = 42; const n = o.players ?? N, bots = o.bots ?? .2; const g = new Game({ cfg: o.cfg, now: () => 0 }); const c = g.cfg; g.eco.start = 0; g.eco.hist = []; const as: A[] = [];
  const own = Math.min(500, Math.round(n * (o.owners ?? .1))); for (let i = 0; i < n; i++) { const kind = i < n * bots ? 'bot' : i < n * bots + own ? 'owner' : R() < .3 ? 'regular' : 'casual'; as.push({ kind, gold: 0, want: 0, earned: 0, owed: 0, plot: kind === 'owner' ? (R() < .1 ? 'dock' : R() < .33 ? 'inner' : 'rim') : undefined }); }
  const rows: any[] = []; let supply = 0, lapsed = 0;
  for (let d = 0; d < DAYS; d++) {
    const live = o.shock ? o.shock(d) : 1; g.eco.day = d; const liveOwners = as.filter(a => a.plot).length; g.plots = new Map(Array.from({ length: Math.round(liveOwners * live) }, (_, i) => [i, { paid: 1e18 } as any])); const pot = g.potFor(d); let pts = 0, sunk = 0; const p: number[] = [], cut = c.ownerCut, landBeds = own * 5 * 12; let used = 0; let ownerPool = 0;
    as.forEach((a, i) => { const on = R() < live * ({ bot: 1, regular: .75, owner: .8, casual: .3 } as any)[a.kind]; if (!on) { p[i] = 0; return; } const h = a.kind === 'bot' ? c.energyPerDay : a.kind === 'owner' ? 25 + R() * 35 : a.kind === 'regular' ? 15 + R() * 30 : 5 + R() * 12; let y; if (a.kind === 'owner') y = h * c.yieldLand; else { const onLand = Math.min(h * .5, Math.max(0, landBeds * live - used)); used += onLand; y = (h - onLand) * c.yieldFree + onLand * c.yieldLand * (1 - cut); ownerPool += onLand * c.yieldLand * cut; } const keep = a.kind === 'bot' ? 0 : .15; p[i] = y * (1 - keep); pts += p[i]; });
    as.forEach((a, i) => { if (a.kind === 'owner' && p[i]) { const s = ownerPool / Math.max(1, own * .8 * live); p[i] += s; pts += s; } });
    pts = 0; for (let i = 0; i < p.length; i++) { p[i] = countPoints(0, p[i], c.pointSteps); pts += p[i]; }
    const price = pts ? Math.min(c.maxGoldPerPoint, pot / pts) : 0; let paid = 0, bot = 0, traded = 0;
    as.forEach((a, i) => { const q = p[i] * price; a.gold += q; a.earned += q; paid += q; if (a.kind === 'bot') bot += q; });
    // bots dump their Gold on players who want to build faster; the sale fee leaves the game
    const buyers = as.filter(a => a.kind !== 'bot'); for (const a of as) if (a.kind === 'bot' && a.gold > 5) { const b = buyers[Math.floor(R() * buyers.length)]; const x = a.gold; a.gold = 0; b.gold += x * (1 - c.marketFee); sunk += x * c.marketFee; traded += x; }
    for (let i = 0; i < as.length; i++) { const a = as[i]; if (a.kind === 'bot' || !p[i]) continue; if (a.plot) { a.owed += c.tiers[a.plot].upkeep / 7; const y = Math.min(a.gold, a.owed); a.gold -= y; a.owed -= y; sunk += y; if (a.owed > c.tiers[a.plot].upkeep * 4) { lapsed++; a.plot = undefined; } } const spend = a.gold * (a.kind === 'owner' ? .5 : a.kind === 'regular' ? .4 : .25) * (.5 + R()); const swap = spend * .35; a.gold -= spend; sunk += (spend - swap) + swap * c.marketFee; const b = as[Math.floor(R() * as.length)]; b.gold += swap * (1 - c.marketFee); traded += swap; }
    g.eco.hist.push(sunk); if (g.eco.hist.length > c.potDays) g.eco.hist.shift(); supply += paid - sunk; rows.push({ d, pot, paid, sunk, supply, price, bot: paid ? bot / paid : 0, act: p.filter(Boolean).length });
  }
  const e = (k: string) => { const a = as.filter(x => x.kind === k); return a.reduce((s, x) => s + x.earned, 0) / a.length / DAYS; }; const L = rows.at(-1); const m = rows.slice(-30); const avg = (k: string) => m.reduce((s, r) => s + r[k], 0) / m.length; const peak = Math.max(...rows.map(r => r.supply));
  const f = (x: number) => Math.round(x).toLocaleString().padStart(10); console.log(`${name.padEnd(34)}|${f(avg('pot'))} |${f(avg('paid'))} |${f(avg('sunk'))} |${f(L.supply)} |${f(peak)} | ${(avg('price')).toFixed(3)} | ${(avg('bot') * 100).toFixed(0).padStart(3)}% | ${e('bot').toFixed(0).padStart(4)} ${e('casual').toFixed(0).padStart(4)} ${e('regular').toFixed(0).padStart(4)} ${e('owner').toFixed(0).padStart(4)} | ${lapsed}`); return { rows, lapsed, avg, peak, supply: L.supply, e };
}
if (import.meta.main ?? process.argv[1]?.endsWith('simulate.ts')) {
  console.log(`${N} players, ${DAYS} days. Averages cover the last 30 days.\n${'scenario'.padEnd(34)}|   pot/day |  paid/day |  spent/day | Gold held | peak held | Gold/pt | bots | earned a day: bot casual regular owner | plots lapsed`);
  run('Normal: 20% bots'); run('Bot flood: 60% bots', { bots: .6 }); run('No bots', { bots: 0 }); run('80% of players leave on day 60', { shock: d => d < 60 ? 1 : .2 }); run('Hype spike x5 for 10 days', { shock: d => d < 60 ? .2 : d < 70 ? 1 : .2 }); run('Small server: 100 players', { players: 100 }); run('Mid server: 1,000 players', { players: 1000 });
  console.log('\nFor contrast, the same town with NO pot cap (1 Gold per point, unlimited):'); run('Uncapped rewards', { cfg: { potStart: 1e9, potFloorEnd: 1e9 } });
}
