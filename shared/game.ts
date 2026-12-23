// The whole rulebook. Runs on the server (online) or in the browser (solo). Clients only send requests.
import { CFG, CROPS, RECIPES, TOOLS, type Cfg } from './config.ts';
import { BLOCKS, BY, ID, isItem } from './blocks.ts';
import { validSkin } from './looks.ts';
import { World, ISLANDS, BUILDINGS, H, GROUND, NEAR_TOWN, PLOT_MIN_Y, PLOT_MAX_Y, plotAt, plotRect, plotIsland, tierOf, validPlot, dockOf, isDeep, surface, freeBed, islandAt } from './world.ts';

export type Player = {
  id: string; name: string; skin: number; wallet?: string; created: number; seen: number;
  gold: number; inv: Record<string, number>; tool: number; dur: number; xp: number; hp: number;
  energy: number; day: number; dp?: number; held?: string; look?: number; x: number; y: number; z: number; ry: number; anim: string;
};
export type Plot = { id: number; owner: string; name: string; color: number; since: number; paid: number; friends: string[]; fee: number };
export type Bed = { crop?: string; by?: string; water?: number; ready?: number; stock?: number; seed?: string };
export type Listing = { id: number; seller: string; name: string; item: string; n: number; price: number };
type Mob = { id: number; t: 0 | 1; x: number; y: number; z: number; ry: number; hp: number; cd: number; a: string; hx: number; hz: number; dead?: number };
type Session = { lastBreak: number; lastHit: number; hurt: number; budget: number; up: number; moved: number; air: number; chat: number; free?: number };
export type Emit = (to: string | null, msg: any, near?: [number, number]) => void;
const DAY = 86400_000;
const int = (n: unknown, lo: number, hi: number): n is number => Number.isInteger(n) && (n as number) >= lo && (n as number) <= hi;
const fin = (...n: unknown[]) => n.every(v => typeof v === 'number' && Number.isFinite(v));
export const levelOf = (xp: number) => Math.floor(Math.sqrt(xp / 25)) + 1;
export function countPoints(done: number, add: number, steps: [number, number][]) { let v = 0, from = 0; for (const [to, k] of steps) { const a = Math.max(done, from), b = Math.min(done + add, to); if (b > a) v += (b - a) * k; from = to; } return v; }
export const bedKey = (x: number, y: number, z: number) => `${x},${y},${z}`;

export class Game {
  cfg: Cfg; world: World; now: () => number; emit: Emit;
  players = new Map<string, Player>(); online = new Map<string, Session>();
  plots = new Map<number, Plot>(); beds = new Map<string, Bed>(); market = new Map<number, Listing>();
  regrow = new Map<string, number>(); mobs = new Map<number, Mob>(); held = new Map<number, { by: string; until: number }>();
  eco: { start: number; day: number; pot: number; paid: number; sunk: number; minted: number; hist: number[]; roundAt: number; pts: Record<string, number>; log: { day: number; pot: number; paid: number; sunk: number }[] };
  claimMode: 'gold' | 'token' = 'gold'; clean: (s: string) => string = s => s;
  nextId = 1; lastTick = 0;
  constructor(o: { cfg?: Partial<Cfg>; emit?: Emit; now?: () => number; claimMode?: 'gold' | 'token' } = {}) {
    this.cfg = { ...CFG, ...o.cfg }; this.now = o.now || Date.now; this.emit = o.emit || (() => {}); this.world = new World(); if (o.claimMode) this.claimMode = o.claimMode;
    const t = this.now(), day = Math.floor(t / DAY);
    this.eco = { start: day, day, pot: this.cfg.potStart, paid: 0, sunk: 0, minted: 0, hist: [], roundAt: t + this.cfg.roundMs, pts: {}, log: [] };
  }
  // ---------- save / load: one row per key
  dump(): Record<string, any> {
    const o: Record<string, any> = { eco: this.eco, open: [...this.world.open], nextId: this.nextId, beds: [...this.beds], market: [...this.market.values()], regrow: [...this.regrow] };
    for (const p of this.players.values()) o['p:' + p.id] = p;
    for (const p of this.plots.values()) o['l:' + p.id] = p;
    for (const [k, e] of this.world.edits) if (e.size) o['c:' + k] = [...e].flat();
    return o;
  }
  load(o: Record<string, any>) {
    if (o.eco) this.eco = o.eco; if (o.nextId) this.nextId = o.nextId;
    this.world = new World(o.open || undefined);
    this.beds = new Map(o.beds || []); this.regrow = new Map(o.regrow || []); this.market = new Map((o.market || []).map((l: Listing) => [l.id, l]));
    for (const k in o) {
      if (k.startsWith('p:')) this.players.set(o[k].id, o[k]);
      else if (k.startsWith('l:')) this.plots.set(o[k].id, o[k]);
      else if (k.startsWith('c:')) { const m = new Map<number, number>(); for (let i = 0; i < o[k].length; i += 2) m.set(o[k][i], o[k][i + 1]); this.world.edits.set(+k.slice(2), m); }
    }
  }
  // ---------- players
  create(id: string, name: string, skin = 0): Player {
    const t = this.now();
    const p: Player = { id, name, skin, created: t, seen: t, gold: this.cfg.startTestGold, inv: { wheat_seed: 10, bed: 2, planks: 16 }, tool: 0, dur: TOOLS[0].dur, xp: 0, hp: this.cfg.maxHp, energy: this.cfg.energyPerDay, day: Math.floor(t / DAY), x: 0.5, y: GROUND, z: 11.5, ry: Math.PI, anim: 'Idle' };
    this.players.set(id, p); return p;
  }
  join(id: string) { const p = this.players.get(id)!; const t = this.now(); this.online.set(id, { lastBreak: 0, lastHit: 0, hurt: 0, budget: 12, up: 2.5, moved: t, air: 0, chat: 0 }); p.seen = t; this.refresh(p); if (p.y < 1 || this.world.boxHits(p.x, p.y, p.z)) this.toDock(p, 0); return this.initFor(p); }
  leave(id: string) { this.online.delete(id); const p = this.players.get(id); if (p) p.seen = this.now(); this.emit(null, { t: 'gone', id }); }
  initFor(p: Player) {
    return { t: 'init', you: this.view(p), open: [...this.world.open], edits: [...this.world.edits].filter(e => e[1].size).map(([k, e]) => [k, [...e].flat()]), plots: [...this.plots.values()].map(l => this.plotView(l)), beds: [...this.beds], market: [...this.market.values()].map(l => this.listView(l)), eco: this.ecoView(), now: this.now(), claimMode: this.claimMode, cfg: this.cfg };
  }
  view(p: Player) { const { x, y, z, ry, anim, seen, ...r } = p; return { ...r, level: levelOf(p.xp), pts: this.eco.pts[p.id] || 0 }; }
  pub(p: Player) { return { id: p.id, name: p.name, skin: p.skin, level: levelOf(p.xp), x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), ry: +p.ry.toFixed(2), a: p.anim, l: p.look || 0, h: p.held === 'tool' || p.held === 'weapon' || !p.held || this.has(p, p.held) ? p.held ?? 'tool' : '', w: p.tool }; }
  plotView(l: Plot) { return { ...l, active: l.paid > this.now() }; }
  listView(l: Listing) { return l; }
  ecoView() { const e = this.eco; return { pot: e.pot, paid: e.paid, roundAt: e.roundAt, pts: Object.values(e.pts).reduce((a, b) => a + b, 0), bonus: this.bonusCrop(), sunk: e.sunk, log: e.log.slice(-7) }; }
  bonusCrop() { const k = Object.keys(CROPS); return k[this.eco.day % k.length]; }
  me(p: Player) { this.emit(p.id, { t: 'you', you: this.view(p) }); }
  toast(p: Player, m: string, bad = false) { this.emit(p.id, { t: 'toast', m, bad }); }
  has(p: Player, k: string, n = 1) { return (p.inv[k] || 0) >= n; }
  give(p: Player, k: string, n: number) { if (n > 0) p.inv[k] = (p.inv[k] || 0) + n; }
  take(p: Player, k: string, n: number) { if (!this.has(p, k, n)) return false; p.inv[k] -= n; if (!p.inv[k]) delete p.inv[k]; return true; }
  // Gold that leaves the game for good
  sink(p: Player, n: number) { if (n < 0 || p.gold < n) return false; p.gold -= n; this.eco.sunk += n; return true; }
  refresh(p: Player) { const d = Math.floor(this.now() / DAY); if (p.day !== d) { p.day = d; p.energy = this.cfg.energyPerDay; p.dp = 0; } }
  xp(p: Player, n: number) { const a = levelOf(p.xp); p.xp += n; const b = levelOf(p.xp); if (b > a) this.toast(p, `Level ${b}!`); }
  near(p: Player, x: number, y: number, z: number, r = this.cfg.reach) { return Math.hypot(p.x - x - .5, p.y + 1 - y - .5, p.z - z - .5) <= r; }
  toDock(p: Player, i: number) {
    const d = dockOf(ISLANDS[i]); p.x = d.x + .5; p.z = d.z + .5; p.y = this.world.groundAt(p.x, p.z, GROUND + 4) || GROUND;
    const s = this.online.get(p.id); if (s) { s.budget = 12; s.air = 0; s.moved = this.now(); }
    this.emit(p.id, { t: 'tp', x: p.x, y: p.y, z: p.z });
  }
  // ---------- land
  allowed(p: Player, plot: number) { const l = this.plots.get(plot); return !!l && (l.owner === p.id || l.friends.includes(p.name.toLowerCase())); }
  isActive(l?: Plot) { return !!l && l.paid > this.now(); }
  canClaim(p: Player, plot: unknown): string | null {
    if (!validPlot(plot)) return 'That plot does not exist.';
    if (!this.world.open.has(plotIsland(plot))) return 'That island is not open yet.';
    if (this.plots.has(plot)) return 'Someone already owns this plot.';
    const h = this.held.get(plot); if (h && h.by !== p.id && h.until > this.now()) return 'Someone is buying this plot right now.';
    if ([...this.plots.values()].filter(l => l.owner === p.id).length >= this.cfg.maxPlots) return `You can own up to ${this.cfg.maxPlots} plots.`;
    return null;
  }
  grantPlot(p: Player, plot: number) {
    const t = this.now(); const l: Plot = { id: plot, owner: p.id, name: p.name, color: [0x3d7fd6, 0xe2574c, 0xf2b13c, 0x37a86b, 0x9b5de5, 0xff7eb6][parseInt(p.id.slice(-3), 36) % 6 || 0], since: t, paid: t + 7 * DAY, friends: [], fee: 10 };
    this.plots.set(plot, l); this.held.delete(plot); this.emit(null, { t: 'plot', plot: this.plotView(l) }); this.maybeOpen(); return l;
  }
  maybeOpen() {
    const lands = [...this.world.open].filter(i => ISLANDS[i].kind === 'land'); const act = [...this.plots.values()].filter(l => this.isActive(l)).length;
    if (lands.length < 5 && act >= lands.length * 100 * this.cfg.openNextAt) { const n = [1, 2, 3, 4, 5].find(i => !this.world.open.has(i))!; this.world.openIsland(n); this.emit(null, { t: 'open', id: n }); }
  }
  releasePlot(l: Plot) {
    // builds go back to the owner's inventory, then the land returns to nature
    const r = plotRect(l.id), o = this.players.get(l.owner);
    for (let x = r.x; x < r.x2; x++) for (let z = r.z; z < r.z2; z++) for (let y = PLOT_MIN_Y; y < PLOT_MAX_Y; y++) {
      const b = this.world.get(x, y, z), was = this.world.reset(x, y, z); if (b !== was) { const k = BLOCKS[b].place && BLOCKS[b].drop; if (k && o) this.give(o, k, 1); this.emit(null, { t: 'b', x, y, z, b: was }); }
      this.dropBed(x, y, z, o);
    }
    this.plots.delete(l.id); this.emit(null, { t: 'plot', plot: { id: l.id, owner: null } }); if (o && this.online.has(o.id)) this.me(o);
  }
  dropBed(x: number, y: number, z: number, o?: Player) { const k = bedKey(x, y, z), b = this.beds.get(k); if (!b) return; if (b.stock && b.seed && o) this.give(o, b.seed + '_seed', b.stock); this.beds.delete(k); this.emit(null, { t: 'bed', k, bed: null }); }
  countOnPlot(plot: number, id: number) { const r = plotRect(plot); let n = 0; for (let x = r.x; x < r.x2; x++) for (let z = r.z; z < r.z2; z++) for (let y = PLOT_MIN_Y; y < PLOT_MAX_Y; y++) if (this.world.get(x, y, z) === id) n++; return n; }

  // ---------- requests from players. Returns nothing; every refusal explains itself.
  handle(id: string, m: any) {
    const p = this.players.get(id), s = this.online.get(id); if (!p || !s || !m || typeof m !== 'object' || typeof m.t !== 'string') return;
    this.refresh(p);
    const fn = (this as any)['c_' + m.t]; if (!Object.hasOwn(Game.prototype, 'c_' + m.t)) return;
    const err = fn.call(this, p, m, s); if (typeof err === 'string') this.toast(p, err, true);
  }
  c_move(p: Player, m: any, s: Session) {
    if (!fin(m.x, m.y, m.z, m.ry)) return; const t = this.now(), dt = Math.min(1, (t - s.moved) / 1000); s.moved = t;
    const c = this.cfg; s.budget = Math.min(14, s.budget + dt * c.run * 1.25);
    const d = Math.hypot(m.x - p.x, m.z - p.z), up = m.y - p.y;
    const w = this.world; const back = () => { this.emit(p.id, { t: 'tp', x: p.x, y: p.y, z: p.z }); };
    s.up = Math.min(3.2, s.up + dt * 9); if (d > s.budget || up > s.up || w.boxHits(m.x, m.y + 0.05, m.z, 0.25, 1.5)) return back();
    // walls: check a few points along the way so nobody clips through thin builds
    const steps = Math.ceil(d / 0.4); for (let i = 1; i < steps; i++) { const k = i / steps; const x = p.x + (m.x - p.x) * k, z = p.z + (m.z - p.z) * k, y = Math.max(p.y, m.y); if (w.boxHits(x, y + 0.05, z, 0.1, 1.2) && w.boxHits(x, y + 1.05, z, 0.1, 1.2)) return back(); }
    s.budget -= d; if (up > 0) s.up -= up;
    const grounded = w.boxHits(m.x, m.y - 0.6, m.z, 0.285, 0.5);
    if (grounded) s.air = 0; else if (up > -0.02) { s.air += dt; if (s.air > 1.3) { s.air = 0; const g = w.groundAt(p.x, p.z, p.y); if (g) p.y = g; else return this.toDock(p, 0); return back(); } }
    if (m.y < 2) { this.toast(p, 'You fell off the edge.'); return this.toDock(p, islandAt(Math.floor(p.x), Math.floor(p.z))?.is.id ?? 0); }
    p.x = m.x; p.y = m.y; p.z = m.z; p.ry = m.ry; if (['Idle', 'Running_A', 'Jump_Idle'].includes(m.a)) p.anim = m.a; if (fin(m.l)) p.look = Math.max(-1.2, Math.min(1.2, Math.round(m.l * 20) / 20)); p.seen = t;
  }
  c_hold(p: Player, m: any) { if (m.k === '' || m.k === 'tool' || m.k === 'weapon' || (isItem(m.k) && this.has(p, m.k))) p.held = m.k; }
  c_swing(p: Player) { this.emit(null, { t: 'swing', id: p.id }, [p.x, p.z]); }
  c_break(p: Player, m: any, s: Session) {
    const { x, y, z } = m; if (!int(x, -500, 500) || !int(y, 1, H - 1) || !int(z, -500, 500)) return; if (!this.near(p, x, y, z)) return 'Too far away.';
    const b = BLOCKS[this.world.get(x, y, z)]; if (!b.id || b.hard >= 99) return;
    const t = this.now(), tool = p.dur > 0 ? TOOLS[p.tool] : { speed: .6 }; if (t - s.lastBreak < b.hard / tool.speed * 1000 * 0.75) return this.fix(p, x, y, z);
    const plot = plotAt(x, z), k = bedKey(x, y, z);
    if (plot !== null && y >= PLOT_MIN_Y) {
      if (!this.allowed(p, plot)) { this.fix(p, x, y, z); return this.plots.has(plot) ? 'This land belongs to someone else.' : 'Claim this plot to build here.'; }
      const owner = this.plots.get(plot)!; const o = this.players.get(owner.owner)!;
      if ((b.key === 'bed' || b.key === 'pbed') && this.beds.get(k)?.crop && owner.owner !== p.id) { this.fix(p, x, y, z); return 'Only the owner can remove a planted bed.'; }
      this.dropBed(x, y, z, o); s.lastBreak = t; this.wear(p); this.put(x, y, z, 0); if (b.drop) this.give(p, b.drop, 1); return this.me(p);
    }
    const isl = islandAt(x, z);
    if (isl?.is.kind === 'wilds' && ['log', 'leaves', 'pink', 'stone', 'ironore', 'crystalore'].includes(b.key) && y >= surface(x, z)) {
      if (b.key === 'crystalore' && p.tool < 2) { this.fix(p, x, y, z); return 'Crystal needs iron tools.'; }
      if (b.key === 'ironore' && p.tool < 1) { this.fix(p, x, y, z); return 'Iron ore needs stone tools.'; }
      s.lastBreak = t; this.wear(p); this.put(x, y, z, 0); this.regrow.set(k, t + (b.key === 'crystalore' ? 1200_000 : b.key === 'ironore' ? 600_000 : 240_000));
      if (b.drop) this.give(p, b.drop, 1); this.xp(p, 1); return this.me(p);
    }
    this.fix(p, x, y, z); return isl?.is.kind === 'wilds' ? 'Gather trees, rocks and crystals here. The ground stays put.' : 'This area is protected. Build on a plot you own.';
  }
  wear(p: Player) { if (p.dur > 0 && --p.dur === 0) this.toast(p, 'Your tools broke. Repair them at a forge or in the Craft menu.', true); }
  put(x: number, y: number, z: number, b: number) { this.world.set(x, y, z, b); this.emit(null, { t: 'b', x, y, z, b }); }
  fix(p: Player, x: number, y: number, z: number) { this.emit(p.id, { t: 'b', x, y, z, b: this.world.get(x, y, z) }); }
  c_place(p: Player, m: any) {
    const { x, y, z, b: key } = m; if (!int(x, -500, 500) || !int(y, 1, H - 1) || !int(z, -500, 500) || typeof key !== 'string' || !Object.hasOwn(BY, key)) return;
    const b = BY[key]; if (!b.place) return; const no = (e: string) => { this.fix(p, x, y, z); return e; };
    if (!this.near(p, x, y, z)) return no('Too far away.'); const plot = plotAt(x, z);
    if (plot === null || y < PLOT_MIN_Y || y >= PLOT_MAX_Y || !this.allowed(p, plot)) return no(plot !== null && !this.plots.has(plot) ? 'Claim this plot to build here.' : 'You can only build on your own land.');
    if (!this.isActive(this.plots.get(plot))) return no('Upkeep is due. Pay it to build again.');
    if (this.world.get(x, y, z) !== 0) return no('Something is already there.'); if (!this.has(p, key)) return no('You are out of those.');
    for (const o of this.online.keys()) { const q = this.players.get(o)!; if (Math.abs(q.x - x - .5) < .78 && Math.abs(q.z - z - .5) < .78 && q.y < y + 1 && q.y + 1.7 > y) return no('A player is in the way.'); }
    if (key === 'bed' && this.countOnPlot(plot, ID.bed) >= this.cfg.privateBeds) return no(`Each plot fits ${this.cfg.privateBeds} private beds.`);
    const cap = this.cfg.tiers[tierOf(plot)].publicBeds; if (key === 'pbed' && this.countOnPlot(plot, ID.pbed) >= cap) return no(`This plot fits ${cap} public beds.`);
    if ((key === 'forge' || key === 'stall') && this.countOnPlot(plot, ID[key]) >= 1) return no('One of these per plot.');
    this.take(p, key, 1); this.put(x, y, z, b.id); this.me(p);
  }
  // ---------- farming
  bedInfo(x: number, y: number, z: number) { const b = this.world.get(x, y, z); if (b !== ID.bed && b !== ID.pbed) return null; const plot = plotAt(x, z); return { pub: b === ID.pbed, plot, free: plot === null, l: plot === null ? undefined : this.plots.get(plot) }; }
  c_farm(p: Player, m: any) {
    const { x, y, z } = m; if (!int(x, -500, 500) || !int(y, 1, H - 1) || !int(z, -500, 500) || !this.near(p, x, y, z)) return;
    const info = this.bedInfo(x, y, z); if (!info) return; const k = bedKey(x, y, z), t = this.now(); const bed: Bed = this.beds.get(k) || {};
    const save = () => { this.beds.set(k, bed); this.emit(null, { t: 'bed', k, bed }); };
    const own = info.plot !== null && this.allowed(p, info.plot);
    if (!info.free && !this.isActive(info.l)) return 'Upkeep is due here, so the beds are asleep.';
    if (!info.free && !info.pub && !own) return 'This is a private bed.';
    const owned = info.free || !info.pub ? undefined : info.l;
    if (bed.crop) {
      const mine = bed.by === p.id;
      if (!bed.water) { bed.water = t; bed.ready = t + this.cfg.growMs; bed.by = p.id; return save(); }
      if (t < bed.ready!) { if (m.fert) { if (!this.take(p, 'fert', 1)) return 'You have no fertilizer.'; bed.ready = Math.max(t, bed.ready! - this.cfg.growMs / 2); save(); return this.me(p); } return `Growing. Ready in ${Math.ceil((bed.ready! - t) / 1000)}s.`; }
      if (!mine && !(own && !info.pub) && t < bed.ready! + this.cfg.reserveMs) return 'Saved for the player who tended it. Free for all soon.';
      if (p.energy < 1) return 'Out of farming energy. It refills daily.';
      p.energy--; const total = info.free ? this.cfg.yieldFree : this.cfg.yieldLand; let cut = 0; const o = owned && this.players.get(owned.owner);
      if (o && o.id !== p.id) { cut = Math.floor(total * this.cfg.ownerCut); this.give(o, bed.crop, cut); if (this.online.has(o.id)) this.me(o); }
      this.give(p, bed.crop, total - cut); if (bed.crop === 'wheat') this.give(p, 'wheat_seed', info.pub && !info.free ? 0 : 1);
      this.xp(p, 5); this.emit(p.id, { t: 'got', k: bed.crop, n: total - cut, x, y, z, cut });
      delete bed.crop; delete bed.by; delete bed.water; delete bed.ready; this.restock(bed); save(); return this.me(p);
    }
    // empty bed
    const crop = m.crop; if (typeof crop !== 'string' || !Object.hasOwn(CROPS, crop)) return info.pub && !info.free ? 'Out of seeds. The owner needs to restock it.' : 'Pick some seeds first.';
    if (info.pub && !info.free && !own) return 'Out of seeds. The owner needs to restock it.';
    if (CROPS[crop].island !== null && CROPS[crop].island !== (info.plot === null ? 0 : plotIsland(info.plot))) return `${CROPS[crop].name} only grows on ${ISLANDS[CROPS[crop].island!].name} land.`;
    if (info.pub && !info.free) { const n = Math.min(20 - (bed.stock || 0), p.inv[crop + '_seed'] || 0, 10); if (bed.stock && bed.seed !== crop) return 'Use up the other seeds first.'; if (n < 1) return 'No seeds to add.'; this.take(p, crop + '_seed', n); bed.seed = crop; bed.stock = (bed.stock || 0) + n; this.restock(bed); }
    else { if (!this.take(p, crop + '_seed', 1)) return `You need ${CROPS[crop].name} seeds. Buy them at the Market.`; bed.crop = crop; bed.by = p.id; }
    save(); this.me(p);
  }
  restock(bed: Bed) { if (!bed.crop && bed.stock && bed.seed) { bed.stock--; bed.crop = bed.seed; } }
  c_seeds(p: Player, m: any) { if (typeof m.crop !== 'string' || !Object.hasOwn(CROPS, m.crop) || !int(m.n, 1, 100)) return; if (!this.inTown(p)) return 'Seeds are sold in Town.'; if (!this.sink(p, CROPS[m.crop].seed * m.n)) return 'Not enough Gold.'; this.give(p, m.crop + '_seed', m.n); this.me(p); }
  inTown(p: Player) { return Math.hypot(p.x, p.z) < NEAR_TOWN; }
  c_deliver(p: Player, m: any) {
    if (typeof m.crop !== 'string' || !Object.hasOwn(CROPS, m.crop) || !int(m.n, 1, 100000)) return; if (!this.inTown(p)) return 'Deliver crops in Town.'; if (!this.take(p, m.crop, m.n)) return 'You do not have that many.';
    const raw = m.n * CROPS[m.crop].points, pts = countPoints(p.dp || 0, raw, this.cfg.pointSteps) * (this.bonusCrop() === m.crop ? 1.25 : 1); p.dp = (p.dp || 0) + raw; this.eco.pts[p.id] = (this.eco.pts[p.id] || 0) + pts; this.toast(p, `Delivered ${m.n} ${CROPS[m.crop].name}. Paid at the end of the round.`); this.me(p); this.emit(null, { t: 'eco', eco: this.ecoView() });
  }
  // ---------- crafting
  station(p: Player): { fee: number; owner?: Player } | null {
    const f = BUILDINGS.find(b => b.use === 'craft')!; if (Math.hypot(p.x - f.x, p.z - f.z) < 12) return { fee: this.cfg.townForgeFee };
    for (let x = Math.floor(p.x) - 4; x <= p.x + 4; x++) for (let z = Math.floor(p.z) - 4; z <= p.z + 4; z++) for (let y = Math.floor(p.y) - 2; y <= p.y + 3; y++) if (this.world.get(x, y, z) === ID.forge) { const l = this.plots.get(plotAt(x, z) ?? -1); if (this.isActive(l)) return l!.owner === p.id ? { fee: 0 } : { fee: l!.fee, owner: this.players.get(l!.owner) }; }
    return null;
  }
  c_craft(p: Player, m: any) {
    const r = RECIPES.find(q => q.id === m.id); const n = m.n ?? 1; if (!r || !int(n, 1, 50) || (r.tool && n !== 1)) return; if (r.tool && r.tool <= p.tool) return 'You already have these or better.';
    for (const k in r.in) if (!this.has(p, k, r.in[k] * n)) return 'You are missing materials.';
    let st: ReturnType<Game['station']> = null; if (r.forge) { st = this.station(p); if (!st) return 'Stand next to a forge. There is one in Town.'; }
    const fee = st?.fee || 0; if (st?.owner && m.fee !== fee) { this.emit(p.id, { t: 'fee', fee }); return `This player's forge charges ${fee} Gold. Press Craft again to agree.`; } if (p.gold < r.gold * n + fee) return `That costs ${r.gold * n + fee} Gold.`;
    this.sink(p, r.gold * n); if (fee) { if (st!.owner) { p.gold -= fee; st!.owner.gold += fee; if (this.online.has(st!.owner.id)) this.me(st!.owner); } else this.sink(p, fee); }
    for (const k in r.in) this.take(p, k, r.in[k] * n); if (r.tool) { p.tool = r.tool; p.dur = TOOLS[r.tool].dur; } else this.give(p, r.out, r.n * n); this.xp(p, 2); this.me(p); this.emit(p.id, { t: 'sfx', s: 'craft' });
  }
  c_repair(p: Player) { const T = TOOLS[p.tool]; if (p.dur >= T.dur) return 'Your tools are in good shape.'; const cost = Math.max(1, Math.ceil(T.repair * (1 - p.dur / T.dur))); if (p.tool === 0 && p.gold < cost) { if (!this.take(p, 'planks', 4)) return 'Repair costs a little Gold or 4 planks.'; } else if (!this.sink(p, cost)) return `Repair costs ${cost} Gold.`; p.dur = T.dur; this.me(p); }
  c_eat(p: Player) { if (p.hp >= this.cfg.maxHp) return 'You are already at full health.'; if (!this.take(p, 'bread', 1)) return 'You have no bread.'; p.hp = Math.min(this.cfg.maxHp, p.hp + 45); this.me(p); }
  // ---------- market
  tradeBlock(p: Player) { if (this.now() - p.created < this.cfg.newAccountTradeMs) return 'New accounts can trade after 24 hours.'; if (levelOf(p.xp) < this.cfg.tradeLevel) return `Trading unlocks at level ${this.cfg.tradeLevel}.`; return null; }
  c_list(p: Player, m: any) {
    if (!isItem(m.item) || !int(m.n, 1, 10000) || !int(m.price, 1, 1_000_000)) return 'Set an amount and a price.'; const no = this.tradeBlock(p); if (no) return no;
    if ([...this.market.values()].filter(l => l.seller === p.id).length >= this.cfg.maxListings) return `You can have ${this.cfg.maxListings} listings.`; if (!this.take(p, m.item, m.n)) return 'You do not have that many.';
    const l: Listing = { id: this.nextId++, seller: p.id, name: p.name, item: m.item, n: m.n, price: m.price }; this.market.set(l.id, l); this.emit(null, { t: 'list', l }); this.me(p);
  }
  atStallOf(p: Player, seller: string) { for (const l of this.plots.values()) if (l.owner === seller && this.isActive(l)) { const r = plotRect(l.id); if (p.x > r.x - 4 && p.x < r.x2 + 4 && p.z > r.z - 4 && p.z < r.z2 + 4 && this.countOnPlot(l.id, ID.stall)) return true; } return false; }
  c_buy(p: Player, m: any) {
    const l = this.market.get(m.id); if (!l) return 'That listing is gone.'; if (l.seller === p.id) return 'That is your own listing.'; const no = this.tradeBlock(p); if (no) return no;
    const stall = this.atStallOf(p, l.seller); if (!stall && !this.inTown(p)) return 'Buy in Town or at the seller\'s stall.'; if (p.gold < l.price) return 'Not enough Gold.';
    const fee = Math.max(1, Math.ceil(l.price * (stall ? this.cfg.stallFee : this.cfg.marketFee))), s = this.players.get(l.seller)!;
    p.gold -= l.price; s.gold += l.price - fee; this.eco.sunk += fee; this.give(p, l.item, l.n); this.market.delete(l.id); this.emit(null, { t: 'unlist', id: l.id }); this.me(p); if (this.online.has(s.id)) { this.me(s); this.toast(s, `${p.name} bought your listing for ${l.price} Gold.`); }
  }
  c_cancel(p: Player, m: any) { const l = this.market.get(m.id); if (!l || l.seller !== p.id) return; this.market.delete(l.id); this.give(p, l.item, l.n); this.emit(null, { t: 'unlist', id: l.id }); this.me(p); }
  // ---------- land requests
  c_claim(p: Player, m: any) {
    if (this.claimMode !== 'gold') return 'Land is paid for from your wallet.'; const e = this.canClaim(p, m.plot); if (e) return e;
    if (!this.sink(p, this.cfg.tiers[tierOf(m.plot)].testGold)) return 'Not enough Gold for this plot yet.'; this.grantPlot(p, m.plot); this.me(p); this.toast(p, 'This land is yours. Start building!'); this.emit(p.id, { t: 'sfx', s: 'claim' });
  }
  mine(p: Player, id: unknown) { const l = validPlot(id) ? this.plots.get(id) : undefined; return l && l.owner === p.id ? l : null; }
  c_upkeep(p: Player, m: any) { const l = this.mine(p, m.plot); if (!l || !int(m.weeks, 1, 8)) return; const t = this.now(), from = Math.max(t, l.paid); if (from + m.weeks * 7 * DAY > t + this.cfg.maxPrepayWeeks * 7 * DAY) return `You can pay up to ${this.cfg.maxPrepayWeeks} weeks ahead.`; if (!this.sink(p, this.cfg.tiers[tierOf(l.id)].upkeep * m.weeks)) return 'Not enough Gold.'; l.paid = from + m.weeks * 7 * DAY; this.emit(null, { t: 'plot', plot: this.plotView(l) }); this.me(p); }
  c_release(p: Player, m: any) { const l = this.mine(p, m.plot); if (l) this.releasePlot(l); }
  c_friend(p: Player, m: any) { const l = this.mine(p, m.plot); if (!l || typeof m.name !== 'string') return; const n = m.name.trim().toLowerCase().slice(0, 16); if (!n) return; const i = l.friends.indexOf(n); if (i >= 0) l.friends.splice(i, 1); else { if (l.friends.length >= this.cfg.maxFriends) return 'Friend list is full.'; if (![...this.players.values()].some(q => q.name.toLowerCase() === n)) return 'No player with that name.'; l.friends.push(n); } this.emit(null, { t: 'plot', plot: this.plotView(l) }); }
  c_fee(p: Player, m: any) { const l = this.mine(p, m.plot); if (!l || !int(m.fee, 0, this.cfg.maxForgeFee)) return; l.fee = m.fee; this.emit(null, { t: 'plot', plot: this.plotView(l) }); }
  c_travel(p: Player, m: any) { if (!int(m.to, 0, 6) || !this.world.open.has(m.to)) return 'That island is not open yet.'; if (!ISLANDS.some(i => { const d = dockOf(i); return Math.hypot(p.x - d.x, p.z - d.z) < 14; }) && !this.inTown(p)) return 'Go to a dock to call the skyship.'; this.toDock(p, m.to); }
  c_home(p: Player, _m: any, s: Session) { if (this.now() - s.hurt < 8000) return 'You cannot leave during a fight.'; this.toDock(p, 0); }
  c_chat(p: Player, m: any, s: Session) { if (typeof m.m !== 'string') return; const t = this.now(); if (t - s.chat < 1000) return 'Slow down a little.'; s.chat = t; const msg = m.m.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, 160); if (msg) this.emit(null, { t: 'chat', n: p.name, id: p.id, m: this.clean(msg) }); }
  c_skin(p: Player, m: any) { if (validSkin(m.skin)) p.skin = m.skin; }
  // Lifts a trapped player to the nearest open ground outside the hole or room they are in
  c_unstuck(p: Player, _m: any, s: Session) {
    const t = this.now(); if (t - (s.free || 0) < 4000) return 'Wait a moment before trying again.'; s.free = t; const w = this.world, X = Math.floor(p.x), Z = Math.floor(p.z), Y = Math.floor(p.y + .01);
    const open = (x: number, y: number, z: number) => !w.boxHits(x + .5, y + .01, z + .5, .28, 1.6); const seen = new Set([`${X},${Z}`]), q: [number, number, number][] = [[X, Y, Z]];
    while (q.length && seen.size < 80) { const [x, y, z] = q.shift()!; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + a, nz = z + b, k = nx + ',' + nz; if (seen.has(k)) continue; for (let d = 1; d >= -3; d--) if (w.solid(nx, y + d - 1, nz) && open(nx, y + d, nz)) { seen.add(k); q.push([nx, y + d, nz]); break; } } }
    const trapped = seen.size < 80; let best: number[] | null = null, bd = 99;
    for (let dx = -9; dx <= 9; dx++) for (let dz = -9; dz <= 9; dz++) { const x = X + dx, z = Z + dz; if ((!dx && !dz) || (trapped && seen.has(x + ',' + z)) || !islandAt(x, z)) continue; const y = w.groundAt(x + .5, z + .5, Math.min(H - 3, Y + 9)); const under = w.get(x, y - 1, z); if (y < 3 || under === ID.barrier || !open(x, y, z)) continue; const d = Math.hypot(dx, dz) + Math.abs(y - Y) * .6 + (['leaves', 'pink'].includes(BLOCKS[under].key) ? 6 : 0); if (d < bd) { bd = d; best = [x, y, z]; } }
    if (!best) return this.toDock(p, 0); p.x = best[0] + .5; p.y = best[1]; p.z = best[2] + .5; s.budget = 12; s.air = 0; s.up = 2.5; this.emit(p.id, { t: 'tp', x: p.x, y: p.y, z: p.z }); this.toast(p, 'Moved you to open ground.');
  }
  // ---------- monsters
  c_attack(p: Player, m: any, s: Session) {
    const o = this.mobs.get(m.id); const t = this.now(); if (!o || o.dead || t - s.lastHit < 380) return; if (Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z) > 4.2) return; s.lastHit = t;
    const d = Math.round((p.dur > 0 ? TOOLS[p.tool].dmg : 8) * (0.9 + Math.random() * 0.2)); o.hp -= d; o.a = 'Hit_A'; this.wear(p); const dx = o.x - p.x, dz = o.z - p.z, l = Math.hypot(dx, dz) || 1; const nx = o.x + dx / l * .7, nz = o.z + dz / l * .7; if (!this.world.boxHits(nx, o.y + .05, nz, .3, 1.5)) { o.x = nx; o.z = nz; }
    this.emit(null, { t: 'hit', id: o.id, d }, [o.x, o.z]);
    if (o.hp <= 0) { o.dead = t + 2500; o.a = 'Death_A'; const b = o.t ? 2 : 1; this.give(p, 'bone', b); if (o.t && Math.random() < .35) this.give(p, 'crystal', 1); this.xp(p, o.t ? 20 : 10); this.emit(p.id, { t: 'got', k: 'bone', n: b, x: o.x, y: o.y + 1, z: o.z }); this.me(p); }
  }
  hurt(p: Player, d: number) {
    const s = this.online.get(p.id)!; s.hurt = this.now(); p.hp -= d; this.emit(p.id, { t: 'ouch', hp: Math.max(0, p.hp) });
    if (p.hp <= 0) { let lost = 0; for (const k of ['log', 'cobble', 'iron', 'crystal']) { const n = Math.floor((p.inv[k] || 0) * this.cfg.deathLoss); if (n) { this.take(p, k, n); lost += n; } } p.hp = this.cfg.maxHp; this.toDock(p, 0); this.toast(p, lost ? `You were knocked out and dropped ${lost} raw materials.` : 'You were knocked out.', true); this.me(p); }
  }
  tickMobs(dt: number, t: number) {
    const w = ISLANDS[6]; const hunters = [...this.online.keys()].map(i => this.players.get(i)!).filter(p => Math.abs(p.x - w.x) < 105 && p.z < w.z + 25 && p.z > w.z - 105);
    if (!hunters.length) { this.mobs.clear(); return; }
    if (this.mobs.size < Math.min(this.cfg.mobCap, 5 + hunters.length * 4) && Math.random() < dt * 1.2) {
      const h = hunters[Math.floor(Math.random() * hunters.length)], a = Math.random() * 6.28, r = 16 + Math.random() * 14, x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r;
      if (isDeep(x, z) && islandAt(Math.floor(x), Math.floor(z))) { const y = this.world.groundAt(x, z, 50); if (y && !this.world.boxHits(x, y + .05, z)) { const T = z < w.z - 40 && Math.random() < .5 ? 1 : 0; const id = this.nextId++; this.mobs.set(id, { id, t: T as 0 | 1, x, y, z, ry: 0, hp: T ? 90 : 45, cd: 0, a: 'Idle', hx: x, hz: z }); } }
    }
    for (const o of this.mobs.values()) {
      if (o.dead) { if (t > o.dead) this.mobs.delete(o.id); continue; }
      let best: Player | null = null, bd = 22; for (const p of hunters) { const d = Math.hypot(p.x - o.x, p.z - o.z); if (d < bd && Math.abs(p.y - o.y) < 6) { bd = d; best = p; } }
      if (!hunters.some(p => Math.hypot(p.x - o.x, p.z - o.z) < 60)) { this.mobs.delete(o.id); continue; }
      o.cd -= dt; let tx = o.hx, tz = o.hz, sp = 1.6; if (best && isDeep(best.x, best.z)) { tx = best.x; tz = best.z; sp = o.t ? 3.4 : 4; }
      const dx = tx - o.x, dz = tz - o.z, d = Math.hypot(dx, dz);
      if (best && d < 1.7) { o.ry = Math.atan2(dx, dz); if (o.cd <= 0) { o.cd = 1.5; o.a = '1H_Melee_Attack_Chop'; this.hurt(best, o.t ? 16 : 9); } else if (o.cd < .8) o.a = 'Idle'; continue; }
      if (d < 1) { o.a = 'Idle'; if (Math.random() < dt * .3) { o.hx = o.x + (Math.random() - .5) * 14; o.hz = o.z + (Math.random() - .5) * 14; } continue; }
      o.ry = Math.atan2(dx, dz); const step = sp * dt; let moved = false;
      const s = o.id % 2 ? 1 : -1; for (const turn of [0, .8 * s, 1.5 * s, -.8 * s, -1.5 * s, 2.3 * s]) { const nx = o.x + Math.sin(o.ry + turn) * step, nz = o.z + Math.cos(o.ry + turn) * step, g = Math.max(...[-.26, .26].flatMap(a => [-.26, .26].map(b => this.world.groundAt(nx + a, nz + b, o.y + 1.2)))); if (g && g - o.y <= 1.05 && o.y - g < 4 && isDeep(nx, nz) && !this.world.boxHits(nx, g + .05, nz, .28, 1.5)) { o.x = nx; o.z = nz; o.y = g; moved = true; break; } }
      o.a = moved ? 'Running_A' : 'Idle'; if (!moved) { o.hx = o.x + (Math.random() - .5) * 14; o.hz = o.z + (Math.random() - .5) * 14; }
    }
  }
  // ---------- the daily Gold pot
  potFor(day: number) { const c = this.cfg, e = this.eco, a = day - e.start; const floor = c.potStart + (c.potFloorEnd - c.potStart) * Math.min(1, a / c.potFadeDays); const h = e.hist.slice(-c.potDays); const avg = h.length ? h.reduce((x, y) => x + y, 0) / h.length : 0; const land = [...this.plots.values()].filter(l => this.isActive(l)).length * c.potPerPlot; return Math.floor(Math.max(floor, c.potFloorEnd + land, avg * c.potFollow)); }
  round(t: number) {
    const e = this.eco, c = this.cfg; const total = Object.values(e.pts).reduce((a, b) => a + b, 0);
    if (total > 0) {
      const share = ((t % DAY) || DAY) / DAY, avail = Math.max(0, Math.floor(e.pot * Math.max(share, c.roundMs / DAY)) - e.paid), price = Math.min(c.maxGoldPerPoint, avail / total);
      for (const id in e.pts) { const p = this.players.get(id), g = Math.floor(e.pts[id] * price); if (!p || !g) continue; p.gold += g; e.paid += g; e.minted += g; if (this.online.has(id)) { this.toast(p, `Town paid you ${g} Gold.`); this.emit(id, { t: 'sfx', s: 'coin' }); } }
      const ids = Object.keys(e.pts); e.pts = {}; for (const id of ids) if (this.online.has(id)) this.me(this.players.get(id)!);
    }
    e.roundAt = t + c.roundMs; this.emit(null, { t: 'eco', eco: this.ecoView() });
  }
  rollDay(day: number) {
    const e = this.eco; e.log.push({ day: e.day, pot: e.pot, paid: e.paid, sunk: e.sunk }); if (e.log.length > 60) e.log.shift(); e.hist.push(e.sunk); if (e.hist.length > this.cfg.potDays) e.hist.shift(); e.sunk = 0; e.paid = 0; e.day = day; e.pot = this.potFor(day);
    const t = this.now(); for (const l of [...this.plots.values()]) if (t > l.paid + this.cfg.graceDays * DAY) this.releasePlot(l); this.maybeOpen();
  }
  tick() {
    const t = this.now(), dt = Math.min(.25, (t - (this.lastTick || t)) / 1000); this.lastTick = t;
    this.tickMobs(dt, t);
    const d = Math.floor(t / DAY); if (d !== this.eco.day) { this.round(t - (t % DAY) - 1); this.rollDay(d); } if (t >= this.eco.roundAt) this.round(t);
    for (const [k, at] of this.regrow) if (at <= t) { const [x, y, z] = k.split(',').map(Number); if ([...this.online.keys()].some(i => { const p = this.players.get(i)!; return Math.abs(p.x - x) < 2 && Math.abs(p.z - z) < 2; })) { this.regrow.set(k, t + 5000); continue; } this.regrow.delete(k); this.emit(null, { t: 'b', x, y, z, b: this.world.reset(x, y, z) }); }
    for (const [i, s] of this.online) { const p = this.players.get(i)!; if (p.hp < this.cfg.maxHp && t - s.hurt > 6000) { const a = Math.floor(p.hp); p.hp = Math.min(this.cfg.maxHp, p.hp + this.cfg.regenPerSec * dt); if (Math.floor(p.hp) !== a) this.emit(i, { t: 'hp', hp: Math.floor(p.hp) }); } }
  }
  mobView() { return [...this.mobs.values()].map(o => [o.id, o.t, +o.x.toFixed(2), +o.y.toFixed(2), +o.z.toFixed(2), +o.ry.toFixed(2), o.a, o.hp]); }
}
