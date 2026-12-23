// Turns blocks into soft shapes. The rules still use a simple grid; only the drawing is rounded:
// ground, rock and leaves melt into smooth hills, and built pieces get round edges that join up.
import * as THREE from 'three';
import { World, CS, H, islandAt, hash, noise, GROUND } from '../../shared/world.ts';
import { BLOCKS, ID } from '../../shared/blocks.ts';
import { layerOf } from './textures.ts';
type V = [number, number, number];
const flag = (keys: string[]) => { const a = new Uint8Array(BLOCKS.length); for (const k of keys) a[ID[k]] = 1; return a; };
const NAT = flag(['grass', 'dirt', 'stone', 'snow', 'sand', 'moss', 'ash', 'path', 'plaza', 'leaves', 'pink', 'ironore']);
const LUMPY = flag(['leaves', 'pink', 'ironore', 'stone']), LEAF = flag(['leaves', 'pink']), GREEN = flag(['grass', 'moss']);
const FULL = flag(['planks', 'cobble', 'bricks', 'marble', 'roof', 'blue', 'wall', 'forge']);
const D6: V[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const cross = (a: V, b: V, c: V): V => { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], u = c[0] - a[0], v = c[1] - a[1], w = c[2] - a[2]; return [y * w - z * v, z * u - x * w, x * v - y * u]; };

// ---------- textured pieces
class Tex { p: number[] = []; n: number[] = []; u: number[] = []; l: number[] = []; s: number[] = []; i: number[] = [];
  // a flat polygon of 3 or 4 points; the winding is worked out from the direction it should face
  poly(pts: V[], n: V, uv: [number, number][], layer: number, shade = 1, glow = 0) { const b = this.p.length / 3, c = cross(pts[0], pts[1], pts[2]), flip = c[0] * n[0] + c[1] * n[1] + c[2] * n[2] < 0; const l = Math.hypot(...n) || 1; pts.forEach((q, k) => { this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.u.push(...uv[k]); this.l.push(layer); this.s.push(shade, glow); }); for (let k = 1; k < pts.length - 1; k++) flip ? this.i.push(b, b + k + 1, b + k) : this.i.push(b, b + k, b + k + 1); }
  geo() { if (!this.i.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('layer', new THREE.Float32BufferAttribute(this.l, 1)); g.setAttribute('shade', new THREE.Float32BufferAttribute(this.s, 2)); g.setIndex(this.i); g.computeBoundingSphere(); return g; } }
const uvOf = (d: V, q: V, o: V): [number, number] => d[1] ? [q[0] - o[0], q[2] - o[2]] : d[0] ? [q[2] - o[2], 1 - (q[1] - o[1])] : [q[0] - o[0], 1 - (q[1] - o[1])];
// A box whose edges are rounded off, except where `joined` says a neighbour carries on.
function soft(T: Tex, o: V, size: V, B: number, lay: { top: number; side: number; bottom: number }, joined: (d: V, e?: V) => boolean, shade: (d: V) => number = () => 1, glow = 0) {
  const at = (n: V, uAx: number, vAx: number, su: number, sv: number): V => { const q: V = [0, 0, 0]; for (let i = 0; i < 3; i++) q[i] = o[i] + size[i] * (.5 + n[i] * .5); const dir = (ax: number, s: number): V => { const e: V = [0, 0, 0]; e[ax] = s; return e; }; for (const [ax, s] of [[uAx, su], [vAx, sv]]) q[ax] = o[ax] + size[ax] / 2 + s * (size[ax] / 2 - (convex(n, dir(ax, s)) ? B : 0)); return q; };
  const convex = (n: V, d: V) => !joined(n) && !joined(d) && !joined(n, d); const L = (d: V) => d[1] > 0 ? lay.top : d[1] < 0 ? lay.bottom : lay.side;
  for (const n of D6) { if (joined(n)) continue; const a = n[0] ? 0 : n[1] ? 1 : 2, u = (a + 1) % 3, v = (a + 2) % 3; const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => at(n, u, v, x, y)); T.poly(pts, n, pts.map(q => uvOf(n, q, o)), L(n), shade(n), glow); }
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) { const n = D6[i], d = D6[j]; if (Math.abs(n[0]) + Math.abs(d[0]) > 1 || Math.abs(n[1]) + Math.abs(d[1]) > 1 || Math.abs(n[2]) + Math.abs(d[2]) > 1 || !convex(n, d)) continue; const an = n[0] ? 0 : n[1] ? 1 : 2, ad = d[0] ? 0 : d[1] ? 1 : 2, w = 3 - an - ad; const corner = (f: V, g: V, s: number) => { const fa = f[0] ? 0 : f[1] ? 1 : 2, ga = g[0] ? 0 : g[1] ? 1 : 2; return at(f, ga, 3 - fa - ga, g[ga], s); };
    const p = [corner(n, d, -1), corner(n, d, 1), corner(d, n, 1), corner(d, n, -1)], nn: V = [n[0] + d[0], n[1] + d[1], n[2] + d[2]]; const f = n[1] ? n : d[1] ? d : n; T.poly(p, nn, p.map(q => uvOf(f, q, o)), L(f), Math.max(shade(n), shade(d)) * 1.07, glow);
    for (const s of [-1, 1]) { const e: V = [0, 0, 0]; e[w] = s; if (an < ad && ad < w && convex(n, e) && convex(d, e)) { const t = [corner(n, d, s), corner(d, n, s), corner(e, n, d[ad])]; T.poly(t, [nn[0] + e[0], nn[1] + e[1], nn[2] + e[2]], t.map(q => uvOf(f, q, o)), L(f), 1.05, glow); } } }
}
const never = () => false;
function box(T: Tex, x: number, y: number, z: number, a: V, b: V, layer: number, B = .03, glow = 0, sh = 1) { soft(T, [x + a[0], y + a[1], z + a[2]], [b[0] - a[0], b[1] - a[1], b[2] - a[2]], B, { top: layer, side: layer, bottom: layer }, never, () => sh, glow); }
function spike(T: Tex, x: number, y: number, z: number, r: number, h: number, lx: number, lz: number, layer: number) { const N = 6, P = (k: number, rr: number, yy: number): V => [x + Math.cos(k / N * 6.283) * rr + lx * yy, y + yy, z + Math.sin(k / N * 6.283) * rr + lz * yy]; const tip: V = [x + lx * h, y + h, z + lz * h]; for (let k = 0; k < N; k++) { const m = (k + .5) / N * 6.283, n: V = [Math.cos(m), .15, Math.sin(m)]; const a = P(k, r * .8, 0), b = P(k + 1, r * .8, 0), c = P(k + 1, r, h * .62), d = P(k, r, h * .62); const sh = .84 + (k % 3) * .13; T.poly([a, b, c, d], n, [[0, 1], [1, 1], [1, .4], [0, .4]], layer, sh, .5); T.poly([d, c, tip], [n[0], .9, n[2]], [[0, .4], [1, .4], [.5, 0]], layer, sh * 1.12, .6); } }

function piece(T: Tex, b: number, x: number, y: number, z: number, at: (x: number, y: number, z: number) => number, wx = 0, wz = 0) {
  const L = layerOf[b], pl = layerOf[ID.planks].side;
  if (FULL[b] && b !== ID.forge) { const j = (d: V, e?: V) => FULL[at(x + d[0] + (e ? e[0] : 0), y + d[1] + (e ? e[1] : 0), z + d[2] + (e ? e[2] : 0))] === 1; const v = .97 + hash(x + wx, z + wz, y) * .06; soft(T, [x, y, z], [1, 1, 1], .13, L, j, d => { let o = 0; if (d[1] > 0) { for (const e of D6) if (!e[1] && at(x + e[0], y + 1, z + e[2]) && !LEAF[at(x + e[0], y + 1, z + e[2])]) o += .05; } else if (!d[1] && at(x + d[0], y - 1, z + d[2])) o = .06; return v - o; }); return; }
  switch (b) {
    case ID.forge: soft(T, [x, y, z], [1, .86, 1], .14, L, never); box(T, x, y, z, [.24, .8, .2], [.62, 1.22, .58], layerOf[ID.cobble].side, .07); break;
    case ID.bed: case ID.pbed: soft(T, [x - .02, y, z - .02], [1.04, 1.07, 1.04], .2, L, never); break;
    case ID.lantern: box(T, x, y, z, [.24, 0, .24], [.76, .12, .76], pl, .05, 0, .7); box(T, x, y, z, [.28, .12, .28], [.72, .66, .72], L.side, .14, 1); box(T, x, y, z, [.2, .66, .2], [.8, .8, .8], pl, .07, 0, .7); box(T, x, y, z, [.42, .8, .42], [.58, .95, .58], pl, .05, 0, .7); break;
    case ID.stall: box(T, x, y, z, [.02, 0, .12], [.98, .5, .88], pl, .07); for (const [a, c] of [[.04, .1], [.86, .1], [.04, .8], [.86, .8]]) box(T, x, y, z, [a, .4, c], [a + .1, 1.1, c + .1], pl, .03, 0, .85); soft(T, [x - .12, y + 1.04, z - .1], [1.24, .22, 1.2], .1, L, never); break;
    case ID.fence: { box(T, x, y, z, [.4, 0, .4], [.6, 1, .6], pl, .06); for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (at(x + dx, y, z + dz) === ID.fence) for (const h of [.34, .7]) box(T, x, y, z, [dx < 0 ? 0 : dx ? .58 : .45, h, dz < 0 ? 0 : dz ? .58 : .45], [dx > 0 ? 1 : dx ? .42 : .55, h + .11, dz > 0 ? 1 : dz ? .42 : .55], pl, .02, 0, .94); break; }
    case ID.crystalore: { const r = (n: number) => hash(x + wx, z + wz, n + y); if (at(x, y + 1, z) === ID.crystalore) { spike(T, x + .5, y, z + .5, .4, 1.5, 0, 0, L.side); break; } spike(T, x + .5, y - .1, z + .5, .27 + r(1) * .06, 1 + r(2) * .5, (r(3) - .5) * .3, (r(4) - .5) * .3, L.side); spike(T, x + .24, y - .1, z + .36, .15, .62 + r(5) * .3, -.3, -.12, L.side); spike(T, x + .74, y - .1, z + .3, .13, .5 + r(6) * .3, .26, -.24, L.side); spike(T, x + .58, y - .1, z + .78, .16, .56 + r(7) * .3, .05, .34, L.side); break; }
  }
}

// ---------- smooth ground
class Col { p: number[] = []; n: number[] = []; c: number[] = []; w: number[] = []; i: number[] = [];
  v(p: V, n: V, c: THREE.Color, k = 1, sway = 0) { this.p.push(...p); this.n.push(...n); this.c.push(c.r * k, c.g * k, c.b * k); this.w.push(sway); return this.p.length / 3 - 1; }
  geo() { if (!this.i.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('sway', new THREE.Float32BufferAttribute(this.w, 1)); g.setIndex(this.i); g.computeBoundingSphere(); return g; } }
const TOP = BLOCKS.map(b => new THREE.Color(b.top)), SIDE = BLOCKS.map(b => new THREE.Color(b.side)), DEEP = new THREE.Color(0x5d4a86), TEAL = new THREE.Color(0x35b39c), GOLD = new THREE.Color(0xd8dc62), LILAC = new THREE.Color(0xc79bff), tmp = new THREE.Color();
const FC: { d: V; c: V[] }[] = [{ d: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] }, { d: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] }, { d: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] }, { d: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] }, { d: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] }, { d: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] }];
// corner (x,y,z) is shared by 8 blocks; it slides to the middle of the surface that passes between them
function ground(C: Col, X: number, Y: number, Z: number, at: (x: number, y: number, z: number) => number, k: number, ox: number, oy: number, oz: number) {
  const memo = new Map<number, number>(), col = new THREE.Color();
  const corner = (x: number, y: number, z: number) => {
    const key = ((y + 1) * (Z + 3) + z + 1) * (X + 3) + x + 1, m = memo.get(key); if (m !== undefined) return m; const o: number[] = []; let n = 0, all = 0, nx = 0, ny = 0, nz = 0, lump = 0; col.setRGB(0, 0, 0); const wx = ox + x * k, wy = oy + y * k, wz = oz + z * k;
    for (let q = 0; q < 8; q++) { const dx = q & 1, dy = (q >> 1) & 1, dz = q >> 2, sx = x - 1 + dx, sy = y - 1 + dy, sz = z - 1 + dz, b = at(sx, sy, sz), s = NAT[b]; o.push(s); if (b && b !== ID.water && b !== ID.barrier) all++; if (!s) continue; n++; nx -= dx * 2 - 1; ny -= dy * 2 - 1; nz -= dz * 2 - 1; if (LUMPY[b]) lump = 1; const open = !NAT[at(sx, sy + 1, sz)]; tmp.copy(open || LEAF[b] ? TOP[b] : SIDE[b]); const f = noise(wx / 17, wz / 17, 11), h = noise(wx / 5, wz / 5, 12);
      if (GREEN[b] && open) { tmp.lerp(TEAL, Math.max(0, f - .52) * .95); tmp.lerp(GOLD, Math.max(0, .42 - f) * .8); tmp.multiplyScalar(.94 + h * .12); } else if (b === ID.leaves) { const g = noise(wx / 9, wz / 9, 13); tmp.lerp(g > .5 ? TEAL : GOLD, Math.abs(g - .5) * 1.15).multiplyScalar(.82 + (dy ? .26 : .04)); } else if (b === ID.pink) tmp.lerp(LILAC, noise(wx / 7, wz / 7, 14) * .7).multiplyScalar(dy ? 1.06 : .9); else tmp.multiplyScalar(.93 + h * .14);
      if (sy * k + oy < 27) tmp.lerp(DEEP, Math.min(.75, (27 - sy * k - oy) / 18)); col.add(tmp); }
    if (n) col.multiplyScalar(1 / n); let px = 0, py = 0, pz = 0, e = 0; for (const [a, b, ax] of EDGES) if (o[a] !== o[b]) { e++; if (ax !== 0) px += (a & 1) - .5; if (ax !== 1) py += ((a >> 1) & 1) - .5; if (ax !== 2) pz += (a >> 2) - .5; } if (e) { px /= e; py /= e; pz /= e; }
    if ((lump && wy > GROUND) || wy < GROUND - 1) { const j = lump && wy > GROUND ? .3 : .42; px += (hash(wx * 3 + wy * 7, wz * 3, 31) - .5) * j; py += (hash(wx * 3, wz * 3 + wy * 7, 32) - .5) * j * .8; pz += (hash(wx * 3 - wy * 5, wz * 3, 33) - .5) * j; }
    const l = Math.hypot(nx, ny, nz) || 1; const id = C.v([ox + (x + px) * k, oy + (y + py) * k, oz + (z + pz) * k], nx || ny || nz ? [nx / l, ny / l, nz / l] : [0, 1, 0], col, 1 - Math.max(0, all - 4) * .075); memo.set(key, id); return id;
  };
  for (let y = 0; y < Y; y++) for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) { if (!NAT[at(x, y, z)]) continue; for (const f of FC) { if (NAT[at(x + f.d[0], y + f.d[1], z + f.d[2])]) continue; const q = f.c.map(c => corner(x + c[0], y + c[1], z + c[2])); C.i.push(q[0], q[1], q[2], q[0], q[2], q[3]); } }
}
const EDGES: [number, number, number][] = [[0, 1, 0], [2, 3, 0], [4, 5, 0], [6, 7, 0], [0, 2, 1], [1, 3, 1], [4, 6, 1], [5, 7, 1], [0, 4, 2], [1, 5, 2], [2, 6, 2], [3, 7, 2]];
function trunk(C: Col, x: number, y: number, z: number, up: boolean, down: boolean, root: boolean) { const N = 9, a = SIDE[ID.log], t = TOP[ID.log], j = hash(Math.floor(x), Math.floor(z), 5); const ring = (yy: number, r: number, k: number, n: V | null, c = a) => { const o: number[] = []; for (let i = 0; i < N; i++) { const g = i / N * 6.283 + j; o.push(C.v([x + .5 + Math.cos(g) * r, y + yy, z + .5 + Math.sin(g) * r], n || [Math.cos(g), 0, Math.sin(g)], c, k * (i % 3 ? 1 : .88))); } return o; }; const lo = ring(0, root ? .52 : .4, .9, null), mi = ring(root ? .35 : .5, .39, 1, null), hi = ring(1, .4, 1, null); for (const [p, q] of [[lo, mi], [mi, hi]]) for (let i = 0; i < N; i++) { const n = (i + 1) % N; C.i.push(p[i], q[i], q[n], p[i], q[n], p[n]); } for (const [on, yy, ny] of [[up, 1, 1], [down, 0, -1]] as const) if (on) { const e = ring(yy, .4, 1, [0, ny, 0], t), m = C.v([x + .5, y + yy, z + .5], [0, ny, 0], t, .82); for (let i = 0; i < N; i++) { const n = (i + 1) % N; ny > 0 ? C.i.push(m, e[n], e[i]) : C.i.push(m, e[i], e[n]); } } }
const FLOWERS = [0xffffff, 0xff8fb1, 0xffd35c, 0xb79bff, 0xff9d6e].map(c => new THREE.Color(c)), SNOWY = new THREE.Color(0xdfe8ff);
function tufts(C: Col, x: number, y: number, z: number, b: number, wx: number, wz: number) {
  const r = hash(wx, wz, 41); if (b === ID.grass || b === ID.moss) { const n = r < .3 ? 5 : r < .4 ? 3 : 0; tmp.copy(TOP[b]).lerp(noise(wx / 17, wz / 17, 11) > .5 ? TEAL : GOLD, .3); for (let i = 0; i < n; i++) { const a = hash(wx, wz, 50 + i) * 6.283, d = hash(wx, wz, 60 + i) * .4, px = x + .5 + Math.cos(a) * d, pz = z + .5 + Math.sin(a) * d, h = .2 + hash(wx, wz, 70 + i) * .28, w = .05, t = a * 3; const q = [C.v([px - Math.cos(t) * w, y, pz - Math.sin(t) * w], [0, 1, 0], tmp, .86), C.v([px + Math.cos(t) * w, y, pz + Math.sin(t) * w], [0, 1, 0], tmp, .86), C.v([px + Math.cos(a) * .1, y + h, pz + Math.sin(a) * .1], [0, 1, 0], tmp, 1.16, 1)]; C.i.push(q[0], q[1], q[2], q[1], q[0], q[2]); }
    if (r > .965) { const f = FLOWERS[Math.floor(hash(wx, wz, 42) * 5)], h = .3, m = C.v([x + .5, y + h + .03, z + .5], [0, 1, 0], FLOWERS[2], 1, 1), e: number[] = []; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, d = i % 2 ? .07 : .17; e.push(C.v([x + .5 + Math.cos(a) * d, y + h + (i % 2 ? 0 : .05), z + .5 + Math.sin(a) * d], [0, 1, 0], f, 1, 1)); } for (let i = 0; i < 10; i++) { const n = (i + 1) % 10; C.i.push(m, e[n], e[i], m, e[i], e[n]); } } }
  else if ((b === ID.stone || b === ID.sand || b === ID.ash || b === ID.snow) && r > .972) { tmp.copy(b === ID.snow ? SNOWY : SIDE[b]); const s = .12 + hash(wx, wz, 43) * .14, m = C.v([x + .5, y + s, z + .5], [0, 1, 0], tmp, 1.08); const e: number[] = []; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; e.push(C.v([x + .5 + Math.cos(a) * s * 1.5, y - .03, z + .5 + Math.sin(a) * s * 1.5], [Math.cos(a), .3, Math.sin(a)], tmp, .92)); } for (let i = 0; i < 6; i++) C.i.push(m, e[(i + 1) % 6], e[i]); }
}
export function meshChunk(w: World, cx: number, cz: number) {
  const P = CS + 4, x0 = cx * CS, z0 = cz * CS, pad = new Uint8Array(P * P * H); let lo = H, hi = 0; // chunk plus a two-block border
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const c = w.chunk(cx + dx, cz + dz); const xa = dx < 0 ? 14 : 0, xb = dx > 0 ? 1 : 15, za = dz < 0 ? 14 : 0, zb = dz > 0 ? 1 : 15; for (let y = 0; y < H; y++) for (let z = za; z <= zb; z++) for (let x = xa; x <= xb; x++) { const v = c[(y * CS + z) * CS + x]; if (v) { pad[(y * P + (z + dz * CS + 2)) * P + x + dx * CS + 2] = v; if (y < lo) lo = y; if (y > hi) hi = y; } } }
  if (hi < lo) return { ground: null, built: null, clear: null };
  const at = (x: number, y: number, z: number) => y < 0 || y >= H ? 0 : pad[(y * P + z + 2) * P + x + 2]; const C = new Col(), T = new Tex(), W = new Tex();
  ground(C, CS, H, CS, at, 1, x0, 0, z0);
  for (let y = lo; y <= hi; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const b = at(x, y, z);
    // water runs under the bank, so the smooth ground draws the shoreline
    if (y === GROUND - 1 && !at(x, y + 1, z)) { let wet = b === ID.water; for (let i = -1; i <= 1 && !wet; i++) for (let j = -1; j <= 1; j++) if (at(x + i, y, z + j) === ID.water) wet = true; if (wet) { const q: V[] = [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]].map(c => [x0 + x + c[0], y + .72, z0 + z + c[2]]); W.poly(q, [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], layerOf[ID.water].top); } }
    if (!b || b === ID.barrier || b === ID.water) continue;
    if (NAT[b]) { if (!at(x, y + 1, z)) tufts(C, x0 + x, y + 1, z0 + z, b, x0 + x, z0 + z); if (b === ID.ironore) for (let i = 0; i < 6; i++) { const d = D6[i]; if (at(x + d[0], y + d[1], z + d[2])) continue; const u = hash(x0 + x + i, z0 + z, y) - .5, v = hash(x0 + x, z0 + z + i, y + 9) - .5; for (const [e, f] of [[u * .5, v * .5], [-v * .6, u * .6]]) { const o: V = [.5 + d[0] * .4, .5 + d[1] * .4, .5 + d[2] * .4]; o[d[0] ? 1 : 0] += e; o[d[2] ? 1 : 2] += f; box(T, x0 + x, y, z0 + z, [o[0] - .11, o[1] - .09, o[2] - .11], [o[0] + .11, o[1] + .09, o[2] + .11], layerOf[ID.lantern].side, .06, .12, .82); } } continue; }
    if (b === ID.log) { trunk(C, x0 + x, y, z0 + z, at(x, y + 1, z) !== b, at(x, y - 1, z) !== b && !NAT[at(x, y - 1, z)], NAT[at(x, y - 1, z)] === 1 && at(x, y + 1, z) === b); continue; }
    if (b === ID.glass) { for (const d of D6) { const nb = at(x + d[0], y + d[1], z + d[2]); if (nb === b || FULL[nb]) continue; const a = d[0] ? 0 : d[1] ? 1 : 2, u = (a + 1) % 3, v = (a + 2) % 3; const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => { const r: V = [x0 + x, y, z0 + z]; r[a] += .5 + d[a] * .47; r[u] += i; r[v] += j; return r; }); W.poly(q, d, q.map(r => uvOf(d, r, [x0 + x, y, z0 + z])), layerOf[b].side); } continue; }
    piece(T, b, x0 + x, y, z0 + z, (a, c, e) => at(a - x0, c, e - z0));
  }
  return { ground: C.geo(), built: T.geo(), clear: W.geo() };
}
// One block on its own, for the hand and the bag icons
export function blockGeometry(id: number): { geo: THREE.BufferGeometry; ground: boolean } {
  if (NAT[id] || id === ID.log) { const C = new Col(); if (id === ID.log) trunk(C, -.5, -.5, -.5, true, true, false); else { const g = new THREE.IcosahedronGeometry(.56, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); C.v([p.getX(i), Math.max(-.32, y * .8), p.getZ(i)], [p.getX(i) / .56, y / .56, p.getZ(i) / .56], TOP[id], .86 + (y + .56) * .22); C.i.push(i); } } return { geo: C.geo()!, ground: true }; }
  const T = new Tex(); if (id === ID.glass) box(T, -.5, -.5, -.5, [0, 0, 0], [1, 1, 1], layerOf[id].side, .1); else piece(T, id, 0, 0, 0, (x, y, z) => x || y || z ? (id === ID.fence && y === 0 && z === 0 && x === 1 ? id : 0) : id); const geo = T.geo()!; if (id !== ID.glass) geo.translate(-.5, -.5, -.5); return { geo, ground: false };
}
// Everything far away: the same smoothing on a four-times coarser grid
export function meshFar(w: World) {
  const S = 4, N = 192, Y = H / S, o = -N / 2, cells = new Uint8Array(N * N * Y); const as: Record<number, number> = { [ID.plaza]: ID.path, [ID.planks]: ID.path, [ID.log]: ID.dirt, [ID.crystalore]: ID.pink, [ID.pbed]: ID.dirt, [ID.bed]: ID.dirt, [ID.water]: ID.moss };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + o) * S + 1, z = (j + o) * S + 1; if (!islandAt(x, z) && !w.get(x, 31, z) && !w.get(x + 2, 31, z + 2)) continue; for (let y = 0; y < Y; y++) for (let d = S - 1; d >= 0; d--) { const b = w.get(x, y * S + d, z) || w.get(x + 2, y * S + d, z + 2); if (!b || b === ID.barrier || b === ID.fence || b === ID.glass) continue; cells[(y * N + j) * N + i] = NAT[b] ? b : as[b] ?? ID.stone; break; } }
  const C = new Col(); ground(C, N, Y, N, (x, y, z) => x < 0 || y < 0 || z < 0 || x >= N || y >= Y || z >= N ? 0 : cells[(y * N + z) * N + x], S, o * S, 0, o * S); const g = C.geo()!; const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - .12); return g;
}
export function blockMaterial(tex: THREE.DataArrayTexture, clear = false) {
  const m = new THREE.MeshLambertMaterial({ transparent: clear, side: clear ? THREE.DoubleSide : THREE.FrontSide, depthWrite: !clear });
  m.onBeforeCompile = s => { s.uniforms.tiles = { value: tex };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float layer; attribute vec2 shade; varying float vL; varying vec2 vS; varying vec2 vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=layer; vS=shade; vT=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2DArray tiles; varying float vL; varying vec2 vS; varying vec2 vT;').replace('#include <map_fragment>', 'vec4 tx=texture(tiles,vec3(vT,floor(vL+.5))); diffuseColor*=tx; diffuseColor.rgb*=vS.x;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=tx.rgb*vS.y*1.1;');
  }; m.customProgramCacheKey = () => 'blk' + clear; return m;
}
export const wind = { value: 0 };
// painted ground: colour from the mesh plus soft brush-like patches
export function groundMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.onBeforeCompile = s => { s.uniforms.uT = wind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway; uniform float uT; varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz+=sway*vec2(sin(uT*1.7+position.x*.6+position.z*.3),cos(uT*1.3+position.z*.7))*.07; vP=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; float h2(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4375.5);} float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}').replace('#include <color_fragment>', '#include <color_fragment>\nvec2 q=vP.xz+vP.y*vec2(.7,.4); float d=n2(q*vec2(2.6,1.1))*.6+n2(q*vec2(1.2,4.2)+7.)*.4; diffuseColor.rgb*=.92+.15*smoothstep(.2,.8,d);');
  }; m.customProgramCacheKey = () => 'gnd'; return m;
}
