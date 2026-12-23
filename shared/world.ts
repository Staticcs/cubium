// Deterministic world: the same code runs in the browser and on the server.
import { ID, SOLID } from './blocks.ts'; import { SOLID_R, SOLID_BITS } from './solids.ts';
export const H = 64, CS = 16, GROUND = 32; // feet stand at y=32
const R = 264, S60 = Math.sin(Math.PI / 3);
export type Island = { id: number; name: string; kind: 'town' | 'land' | 'wilds'; x: number; z: number; half: number; top: string; side: 'x-' | 'x+' | 'z-' | 'z+' | ''; crop?: string; blurb: string };
export const ISLANDS: Island[] = [
  { id: 0, name: 'Town', kind: 'town', x: 0, z: 0, half: 44, top: 'grass', side: '', blurb: 'Market, forge and town orders' },
  { id: 1, name: 'Meadow', kind: 'land', x: R, z: 0, half: 102, top: 'grass', side: 'x-', crop: 'wheat', blurb: 'Grows Sunwheat' },
  { id: 2, name: 'Frost', kind: 'land', x: R / 2, z: Math.round(R * S60), half: 102, top: 'snow', side: 'z-', crop: 'berry', blurb: 'Grows Frostberry' },
  { id: 3, name: 'Desert', kind: 'land', x: -R / 2, z: Math.round(R * S60), half: 102, top: 'sand', side: 'z-', crop: 'melon', blurb: 'Grows Dunemelon' },
  { id: 4, name: 'Jungle', kind: 'land', x: -R, z: 0, half: 102, top: 'moss', side: 'x+', crop: 'cocoa', blurb: 'Grows Vinebean' },
  { id: 5, name: 'Ember', kind: 'land', x: -R / 2, z: -Math.round(R * S60), half: 102, top: 'ash', side: 'z+', crop: 'pepper', blurb: 'Grows Emberpepper' },
  { id: 6, name: 'The Wilds', kind: 'wilds', x: R / 2, z: -Math.round(R * S60), half: 102, top: 'grass', side: 'z+', blurb: 'Free gathering. Monsters past the ridge' },
];
export const WORLD_R = 372;

// ---- noise
export function hash(x: number, z: number, s = 0) { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function noise(x: number, z: number, s = 0) { const xi = Math.floor(x), zi = Math.floor(z); let u = x - xi, v = z - zi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = hash(xi, zi, s), b = hash(xi + 1, zi, s), c = hash(xi, zi + 1, s), d = hash(xi + 1, zi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }

export function islandAt(x: number, z: number): { is: Island; r: number } | null {
  for (const is of ISLANDS) {
    const dx = Math.abs(x + 0.5 - is.x) / is.half, dz = Math.abs(z + 0.5 - is.z) / is.half;
    if (dx > 1.1 || dz > 1.1) continue;
    const p = is.kind === 'town' ? 2 : 8;
    const r = Math.pow(Math.pow(dx, p) + Math.pow(dz, p), 1 / p) + (noise(x / 9, z / 9, 7) - 0.5) * 0.06;
    if (r < 1) return { is, r };
  }
  return null;
}
// ---- plots
const SPAN = 182;
export type Tier = 'dock' | 'inner' | 'rim';
export const tierOf = (plot: number): Tier => { const row = Math.floor((plot % 100) / 10); return row === 0 ? 'dock' : row < 4 ? 'inner' : 'rim'; };
export const plotIsland = (plot: number) => Math.floor(plot / 100);
export const validPlot = (p: unknown): p is number => Number.isInteger(p) && (p as number) >= 100 && (p as number) < 600;
// short map code, such as Meadow C7: row A is Dockside, J is the far rim
export const plotName = (p: number) => `${ISLANDS[plotIsland(p)].name} ${'ABCDEFGHIJ'[Math.floor((p % 100) / 10)]}${p % 10 + 1}`;
export function plotAt(x: number, z: number): number | null {
  for (const is of ISLANDS) {
    if (is.kind !== 'land') continue;
    const u = Math.floor(x) - (is.x - 91), v = Math.floor(z) - (is.z - 91);
    if (u < 0 || v < 0 || u >= SPAN || v >= SPAN) continue;
    if (u % 18 < 2 || v % 18 < 2) return null;
    const i = Math.floor(u / 18), j = Math.floor(v / 18);
    if (i > 9 || j > 9) return null;
    const [row, col] = is.side === 'x-' ? [i, j] : is.side === 'x+' ? [9 - i, j] : is.side === 'z-' ? [j, i] : [9 - j, i];
    return is.id * 100 + row * 10 + col;
  }
  return null;
}
export function plotRect(plot: number) {
  const is = ISLANDS[plotIsland(plot)], row = Math.floor((plot % 100) / 10), col = plot % 10;
  const [i, j] = is.side === 'x-' ? [row, col] : is.side === 'x+' ? [9 - row, col] : is.side === 'z-' ? [col, row] : [col, 9 - row];
  const x = is.x - 91 + i * 18 + 2, z = is.z - 91 + j * 18 + 2;
  return { x, z, x2: x + 16, z2: z + 16 };
}
export const PLOT_MIN_Y = GROUND - 6, PLOT_MAX_Y = 60;

// ---- bridges and docks
export function dockOf(is: Island) {
  if (is.kind === 'town') return { x: 0, z: 12 };
  const o = 97; return is.side === 'x-' ? { x: is.x - o, z: is.z } : is.side === 'x+' ? { x: is.x + o, z: is.z } : is.side === 'z-' ? { x: is.x, z: is.z - o } : { x: is.x, z: is.z + o };
}
function bridgeDist(x: number, z: number, is: Island) {
  const d = dockOf(is), a = Math.hypot(d.x, d.z), sx = d.x / a * 36, sz = d.z / a * 36;
  const ex = d.x - sx, ez = d.z - sz, l2 = ex * ex + ez * ez; const t = ((x + .5 - sx) * ex + (z + .5 - sz) * ez) / l2;
  if (t < 0 || t > 1) return 99; return Math.hypot(x + .5 - sx - ex * t, z + .5 - sz - ez * t);
}
// ---- town buildings: model name, position, size of the solid footprint
export const BUILDINGS: { m: string; x: number; z: number; s: number; r: number; fx: number; fz: number; h: number; label?: string; use?: string }[] = [
  { m: 'building_market_blue', x: -10, z: -20, s: 9, r: 0.35, fx: 5, fz: 4, h: 6, label: 'Market', use: 'market' },
  { m: 'building_blacksmith_blue', x: 10, z: -20, s: 10, r: -0.35, fx: 5, fz: 5, h: 6, label: 'Forge', use: 'craft' },
  { m: 'building_windmill_yellow', x: 25, z: 11, s: 10, r: -Math.PI / 2, fx: 4, fz: 4, h: 9, label: 'Town orders', use: 'orders' },
  { m: 'building_tavern_red', x: -23, z: 11, s: 9, r: Math.PI / 2, fx: 5, fz: 5, h: 8 },
  { m: 'building_church_yellow', x: 0, z: -33, s: 9, r: 0, fx: 4, fz: 5, h: 10 },
  { m: 'building_home_A_red', x: -32, z: -11, s: 9, r: Math.PI / 2, fx: 3, fz: 3, h: 6 },
  { m: 'building_home_B_blue', x: -15, z: 33, s: 9, r: Math.PI, fx: 3, fz: 4, h: 7 },
  { m: 'building_home_A_red', x: 32, z: -11, s: 9, r: -Math.PI / 2, fx: 3, fz: 3, h: 6 },
  { m: 'building_well_green', x: 0, z: 0, s: 6, r: 0, fx: 2, fz: 2, h: 3 },
];
// smaller things standing around Town: model name, x, z, size, turn
export const PROPS: [string, number, number, number, number][] = [['barrel', 5.5, -15.5, 6, 0], ['barrel', 4.4, -16.2, 6, 1], ['crate_A_big', -4.5, -15.5, 6, .4], ['sack', -4, -14, 7, 0], ['wheelbarrow', 19.5, 24, 5, .7], ['weaponrack', 15.8, -15.4, 6, -.5], ['resource_lumber', -31, 3, 6, .3], ['tent', -27, -22, 9, .9], ['flag_red', 2.6, -13.2, 12, 0], ['flag_red', -2.6, -13.2, 12, 0]];
// the crystal beacon beside each dock
export const beaconOf = (is: Island) => { const d = dockOf(is), x = is.side[0] === 'x'; return { x: d.x - (x ? 0 : 5.4), z: d.z - (x ? 5.4 : 0), r: 1 }; };
export const NEAR_TOWN = 40;
// free beds in town and in the Wilds
export function freeBed(x: number, z: number) {
  if (x >= 4 && x <= 17 && z >= 22 && z <= 32) return (x - 4) % 3 !== 2 && (z - 22) % 3 !== 2;
  const w = ISLANDS[6], u = x - (w.x - 40), v = z - (w.z + 66);
  if (u >= 0 && u < 26 && v >= 0 && v < 17) return u % 3 !== 2 && v % 3 !== 2;
  return false;
}
const wildsHill = (x: number, z: number) => { const w = ISLANDS[6]; const deep = (w.z + 60 - z) / 40; if (deep <= 0) return 0; return Math.floor(Math.min(1, deep) * Math.max(0, noise(x / 26, z / 26, 3) * 13 - 3.5)); };
export const isDeep = (x: number, z: number) => { const w = ISLANDS[6]; return Math.abs(x - w.x) < 100 && z < w.z + 5 && z > w.z - 100; };

// height of the natural surface (first free y), or 0 for sky
export function surface(x: number, z: number) { const i = islandAt(x, z); if (!i) return 0; return GROUND + (i.is.kind === 'wilds' ? wildsHill(x, z) : 0); }

// ---- exact outlines of buildings and props, in quarter blocks around Town. Rebuild solids.ts with tools/make-solids.mjs after moving any of them
let mask: Uint8Array | null = null; const BEACONS = ISLANDS.filter(i => i.id).map(beaconOf);
export function modelHits(x: number, y: number, z: number, r: number) {
  if (y < GROUND - 1 || y > GROUND + 14) return false; for (const b of BEACONS) if (Math.abs(b.x - x) < 3 && Math.abs(b.z - z) < 3) { const dx = Math.max(0, Math.abs(b.x - x) - r), dz = Math.max(0, Math.abs(b.z - z) - r); if (dx * dx + dz * dz < b.r * b.r) return true; }
  if (Math.abs(x) > SOLID_R + 1 || Math.abs(z) > SOLID_R + 1) return false; if (!mask) { const t = atob(SOLID_BITS); mask = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) mask[i] = t.charCodeAt(i); }
  const N = SOLID_R * 8, q = (v: number) => Math.max(0, Math.min(N - 1, Math.floor((v + SOLID_R) * 4))); for (let j = q(z - r); j <= q(z + r); j++) for (let i = q(x - r); i <= q(x + r); i++) { const k = j * N + i; if (mask[k >> 3] >> (k & 7) & 1) return true; } return false;
}
export class World {
  chunks = new Map<number, Uint8Array>();
  edits = new Map<number, Map<number, number>>();
  open: Set<number>;
  constructor(open: Iterable<number> = [0, 1, 6]) { this.open = new Set(open); }
  static key(cx: number, cz: number) { return (cx + 512) * 1024 + (cz + 512); }
  static idx(x: number, y: number, z: number) { return ((y * CS) + (z & 15)) * CS + (x & 15); }
  chunk(cx: number, cz: number): Uint8Array {
    const k = World.key(cx, cz); let c = this.chunks.get(k);
    if (!c) { c = this.generate(cx, cz); const e = this.edits.get(k); if (e) for (const [i, b] of e) c[i] = b; this.chunks.set(k, c); }
    return c;
  }
  get(x: number, y: number, z: number): number {
    if (y < 0 || y >= H) return 0;
    if (Math.abs(x) > WORLD_R + 20 || Math.abs(z) > WORLD_R + 20) return 0;
    return this.chunk(x >> 4, z >> 4)[World.idx(x, y, z)];
  }
  set(x: number, y: number, z: number, b: number) {
    const k = World.key(x >> 4, z >> 4), i = World.idx(x, y, z); this.chunk(x >> 4, z >> 4)[i] = b;
    let e = this.edits.get(k); if (!e) this.edits.set(k, e = new Map()); e.set(i, b);
  }
  // back to the natural block
  reset(x: number, y: number, z: number): number {
    const cx = x >> 4, cz = z >> 4, k = World.key(cx, cz), i = World.idx(x, y, z);
    this.edits.get(k)?.delete(i); const n = this.generate(cx, cz)[i]; this.chunk(cx, cz)[i] = n; return n;
  }
  openIsland(id: number) { this.open.add(id); this.chunks.clear(); }
  solid(x: number, y: number, z: number) { return SOLID[this.get(Math.floor(x), Math.floor(y), Math.floor(z))]; }
  // The building blocks called "barrier" only steer the camera. What stops people in Town is the exact outline of each model, from solids.ts.
  boxHits(x: number, y: number, z: number, r = 0.3, h = 1.7) {
    for (let bx = Math.floor(x - r); bx <= Math.floor(x + r); bx++) for (let bz = Math.floor(z - r); bz <= Math.floor(z + r); bz++)
      for (let by = Math.floor(y); by <= Math.floor(y + h); by++) { const b = this.get(bx, by, bz); if (SOLID[b] && b !== ID.barrier) return true; }
    return modelHits(x, y, z, r);
  }
  groundAt(x: number, z: number, from = H - 1) { for (let y = Math.min(H - 1, Math.floor(from)); y >= 0; y--) { const b = this.get(Math.floor(x), y, Math.floor(z)); if (SOLID[b] && b !== ID.barrier) return y + 1; } return 0; }

  generate(cx: number, cz: number): Uint8Array {
    const c = new Uint8Array(CS * CS * H); const x0 = cx * CS, z0 = cz * CS;
    const put = (x: number, y: number, z: number, b: number, over = false) => { if (x < x0 || z < z0 || x >= x0 + CS || z >= z0 + CS || y < 0 || y >= H) return; const i = World.idx(x, y, z); if (over || c[i] === 0) c[i] = b; };
    for (let z = z0; z < z0 + CS; z++) for (let x = x0; x < x0 + CS; x++) {
      const at = islandAt(x, z);
      if (!at) {
        for (const is of ISLANDS) if (is.id && this.open.has(is.id)) { const d = bridgeDist(x, z, is); if (d < 3) { put(x, GROUND - 1, z, ID.planks); if (d > 2.15) put(x, GROUND, z, ID.fence); if (d > 2 && (x * 7 + z * 3) % 11 === 0) put(x, GROUND - 2, z, ID.log); } }
        continue;
      }
      const { is, r } = at; const top = surface(x, z);
      const depth = 3 + Math.pow(1 - r, 0.55) * (is.kind === 'town' ? 20 : 22) * (0.55 + noise(x / 11, z / 11, 5) * 0.75);
      const low = Math.max(2, Math.floor(GROUND - depth));
      const T = ID[is.top];
      const under = is.top === 'sand' ? ID.sand : ID.dirt;
      for (let y = low; y < top; y++) put(x, y, z, y === top - 1 ? T : y > top - 4 ? under : ID.stone);
      const sy = GROUND - 1;
      if (is.kind === 'town') {
        const d = Math.hypot(x + .5, z + .5);
        if (d < 13 || (Math.abs(x) < 2 && d < 30)) put(x, sy, z, ID.plaza, true);
        else { for (const i of ISLANDS) if (i.id) { const o = dockOf(i), a = Math.hypot(o.x, o.z), t = (x * o.x + z * o.z) / a, off = Math.abs(x * o.z - z * o.x) / a; if (t > 8 && off < 2) put(x, sy, z, ID.path, true); } }
        const pd = Math.hypot(x + 9, z - 21); if (pd < 5.5 + noise(x / 3, z / 3, 9)) { put(x, sy, z, ID.water, true); }
      } else if (is.kind === 'land') {
        const u = x - (is.x - 91), v = z - (is.z - 91);
        if (u >= 0 && v >= 0 && u < SPAN && v < SPAN && (u % 18 < 2 || v % 18 < 2)) put(x, sy, z, ID.path, true);
        const dk = dockOf(is); if (Math.hypot(x - dk.x, z - dk.z) < 6) put(x, sy, z, ID.path, true);
      } else { const dk = dockOf(is); if (Math.hypot(x - dk.x, z - dk.z) < 7) put(x, sy, z, ID.path, true); }
      if (freeBed(x, z)) put(x, sy, z, ID.pbed, true);
    }
    // features on a jittered grid, so neighbours agree across chunk edges
    const G = 7;
    for (let gz = Math.floor((z0 - 8) / G); gz <= Math.floor((z0 + 24) / G); gz++) for (let gx = Math.floor((x0 - 8) / G); gx <= Math.floor((x0 + 24) / G); gx++) {
      const h1 = hash(gx, gz, 21), fx = gx * G + 2 + Math.floor(hash(gx, gz, 22) * 3), fz = gz * G + 2 + Math.floor(hash(gx, gz, 23) * 3);
      const at = islandAt(fx, fz); if (!at || at.r > 0.965) continue; const top = surface(fx, fz);
      if (at.is.kind === 'wilds') {
        const dk = dockOf(at.is); if (Math.hypot(fx - dk.x, fz - dk.z) < 11) continue; if (freeNear(fx, fz)) continue;
        const deep = isDeep(fx, fz);
        if (h1 < 0.38) tree(put, fx, top, fz, h1 * 9, deep ? ID.leaves : h1 < 0.07 ? ID.pink : ID.leaves);
        else if (h1 < 0.52) rock(put, fx, top, fz, deep && h1 < 0.47 ? ID.ironore : ID.stone);
        else if (deep && h1 < 0.60) { put(fx, top, fz, ID.crystalore); put(fx, top + 1, fz, ID.crystalore); put(fx + 1, top, fz, ID.crystalore); }
        else if (!deep && h1 < 0.55) rock(put, fx, top, fz, ID.ironore);
      } else if (at.is.kind === 'land') {
        const is = at.is, u = fx - (is.x - 91), v = fz - (is.z - 91);
        if (u >= -2 && v >= -2 && u < SPAN + 2 && v < SPAN + 2) continue;
        const dk = dockOf(is); if (Math.hypot(fx - dk.x, fz - dk.z) < 10) continue;
        if (h1 > 0.75) continue;
        if (is.top === 'sand') { const n = 2 + Math.floor(h1 * 3); for (let i = 0; i < n; i++) put(fx, top + i, fz, ID.leaves); }
        else if (is.top === 'ash') { put(fx, top, fz, ID.crystalore); if (h1 < .4) put(fx, top + 1, fz, ID.crystalore); }
        else tree(put, fx, top, fz, h1 * 4, is.top === 'snow' ? ID.snow : ID.leaves, 1);
      } else if (at.is.kind === 'town') {
        const d = Math.hypot(fx, fz); if (d < 31 || h1 > 0.42 || freeNear(fx, fz)) continue;
        if (ISLANDS.some(i => { const o = dockOf(i); return i.id && Math.abs(fx * o.z - fz * o.x) / Math.hypot(o.x, o.z) < 5 && fx * o.x + fz * o.z > 0; })) continue;
        if (BUILDINGS.some(b => Math.hypot(b.x - fx, b.z - fz) < 8)) continue;
        tree(put, fx, top, fz, h1 * 5, h1 < 0.2 ? ID.pink : ID.leaves);
      }
    }
    for (const b of BUILDINGS) { const hx = Math.abs(Math.cos(b.r)) * b.fx + Math.abs(Math.sin(b.r)) * b.fz, hz = Math.abs(Math.sin(b.r)) * b.fx + Math.abs(Math.cos(b.r)) * b.fz, m = Math.abs(Math.sin(2 * b.r)) > .5 ? .72 : 1;
      if (b.x + hx < x0 || b.x - hx > x0 + CS || b.z + hz < z0 || b.z - hz > z0 + CS) continue;
      for (let y = 0; y < b.h; y++) for (let z = Math.ceil(b.z - hz * m); z < b.z + hz * m; z++) for (let x = Math.ceil(b.x - hx * m); x < b.x + hx * m; x++) put(x, GROUND + y, z, ID.barrier); }
    return c;
  }
}
type Put = (x: number, y: number, z: number, b: number, o?: boolean) => void;
const freeNear = (x: number, z: number) => { for (let i = -3; i <= 3; i += 3) for (let j = -3; j <= 3; j += 3) if (freeBed(x + i, z + j) || freeBed(x + i + 1, z + j + 1)) return true; return false; };
function tree(put: Put, x: number, y: number, z: number, v: number, leaf: number, small = 0) {
  const h = 4 + Math.floor(v % 3) - small; for (let i = 0; i < h; i++) put(x, y + i, z, ID.log);
  for (let dy = -2; dy <= 1; dy++) { const r = dy < 0 ? 2 : 1; for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) { if (Math.abs(dx) === r && Math.abs(dz) === r && (dy === 1 || r === 2)) continue; put(x + dx, y + h + dy, z + dz, leaf); } }
}
function rock(put: Put, x: number, y: number, z: number, b: number) { for (const [a, c, d] of [[0, 0, 0], [1, 0, 0], [0, 0, 1], [1, 0, 1], [0, 1, 0], [-1, 0, 0], [0, 1, 1]]) put(x + a, y + c, z + d, (a + c + d) % 2 && b === ID.ironore ? ID.stone : b); }
