import * as THREE from 'three';
import { World, CS, H, islandAt } from '../../shared/world.ts';
import { BLOCKS, SEE, ID } from '../../shared/blocks.ts';
import { layerOf } from './textures.ts';
// face: normal, 4 corners (ccw), uv
const F = [
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], k: 'top' },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], k: 'bottom' },
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], k: 'side' },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], k: 'side' },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], k: 'side' },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], k: 'side' },
] as const;
const UV = [[0, 1], [1, 1], [1, 0], [0, 0]]; const AO = [.52, .7, .86, 1];
class Buf { p: number[] = []; n: number[] = []; u: number[] = []; l: number[] = []; c: number[] = []; i: number[] = [];
  geo() { if (!this.i.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Int8BufferAttribute(new Int8Array(this.n), 3)); g.setAttribute('uv', new THREE.Uint8BufferAttribute(new Uint8Array(this.u), 2)); g.setAttribute('layer', new THREE.Float32BufferAttribute(this.l, 1)); g.setAttribute('shade', new THREE.Float32BufferAttribute(this.c, 2)); g.setIndex(this.i); g.computeBoundingSphere(); return g; } }
export function meshChunk(w: World, cx: number, cz: number) {
  const A = new Buf(), B = new Buf(); const x0 = cx * CS, z0 = cz * CS;
  const P = CS + 2, pad = new Uint8Array(P * P * H); // chunk plus a one-block border
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const c = w.chunk(cx + dx, cz + dz); const xa = dx < 0 ? 15 : 0, xb = dx > 0 ? 0 : 15, za = dz < 0 ? 15 : 0, zb = dz > 0 ? 0 : 15; for (let y = 0; y < H; y++) for (let z = za; z <= zb; z++) for (let x = xa; x <= xb; x++) { const v = c[(y * CS + z) * CS + x]; if (v) pad[(y * P + (z + dz * CS + 1)) * P + x + dx * CS + 1] = v; } }
  const at = (x: number, y: number, z: number) => y < 0 || y >= H ? 0 : pad[(y * P + z + 1) * P + x + 1];
  const op = (x: number, y: number, z: number) => { const b = at(x, y, z); return b !== 0 && !SEE[b] ? 1 : 0; };
  for (let y = 0; y < H; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const b = at(x, y, z); if (!b || b === ID.barrier) continue; const def = BLOCKS[b]; const T = b === ID.water || b === ID.glass ? B : A;
    const jit = .97 + ((Math.imul(x + x0, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z + z0, 83492791)) >>> 0) % 100 / 1600; const glow = b === ID.lantern ? 1 : b === ID.crystalore ? .35 : b === ID.forge ? .15 : 0;
    for (let f = 0; f < 6; f++) {
      const q = F[f], nx = x + q.n[0], ny = y + q.n[1], nz = z + q.n[2], nb = at(nx, ny, nz); if (nb && (!SEE[nb] || nb === b)) continue; if (b === ID.water && f) continue;
      const base = T.p.length / 3, ao: number[] = []; const drop = b === ID.water ? .15 : 0;
      for (let v = 0; v < 4; v++) {
        const c = q.c[v]; T.p.push(x0 + x + c[0], y + c[1] - drop, z0 + z + c[2]); T.n.push(q.n[0] * 127, q.n[1] * 127, q.n[2] * 127); T.u.push(UV[v][0], UV[v][1]); T.l.push(layerOf[b][q.k]);
        const ax = c[0] * 2 - 1, ay = c[1] * 2 - 1, az = c[2] * 2 - 1; let s1, s2, s3;
        if (q.n[1]) { s1 = op(x + ax, ny, z); s2 = op(x, ny, z + az); s3 = op(x + ax, ny, z + az); } else if (q.n[0]) { s1 = op(nx, y + ay, z); s2 = op(nx, y, z + az); s3 = op(nx, y + ay, z + az); } else { s1 = op(x, y + ay, nz); s2 = op(x + ax, y, nz); s3 = op(x + ax, y + ay, nz); }
        const o = s1 && s2 ? 0 : 3 - s1 - s2 - s3; ao.push(o); T.c.push(AO[o] * jit, glow);
      }
      if (ao[0] + ao[2] >= ao[1] + ao[3]) T.i.push(base, base + 1, base + 2, base, base + 2, base + 3); else T.i.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
    }
  }
  return { solid: A.geo(), clear: B.geo() };
}
// One light mesh for everything far away: 4-block cells, flat colours.
export function meshFar(w: World) {
  const p: number[] = [], n: number[] = [], c: number[] = [], idx: number[] = []; const S = 4, col = new THREE.Color(); const N = 192; const Y = H / S; const cells = new Uint8Array(N * N * Y);
  const o = -N / 2; const keep = [ID.barrier, ID.fence, ID.glass];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + o) * S + 1, z = (j + o) * S + 1; if (!islandAt(x, z) && !w.get(x, 31, z) && !w.get(x + 2, 31, z + 2)) continue; for (let y = 0; y < Y; y++) for (let d = S - 1; d >= 0; d--) { const b = w.get(x, y * S + d, z) || w.get(x + 2, y * S + d, z + 2); if (b && !keep.includes(b)) { cells[(y * N + j) * N + i] = b; break; } } }
  const at = (i: number, y: number, j: number) => i < 0 || j < 0 || y < 0 || i >= N || j >= N || y >= Y ? 0 : cells[(y * N + j) * N + i];
  for (let y = 0; y < Y; y++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const b = at(i, y, j); if (!b) continue; for (const q of F) { if (at(i + q.n[0], y + q.n[1], j + q.n[2])) continue; const s = p.length / 3; col.setHex(q.k === 'top' ? BLOCKS[b].top : BLOCKS[b].side); for (const v of q.c) { p.push((i + o + v[0]) * S, (y + v[1]) * S - .06, (j + o + v[2]) * S); n.push(...q.n); c.push(col.r, col.g, col.b); } idx.push(s, s + 1, s + 2, s, s + 2, s + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); return g;
}
export function blockMaterial(tex: THREE.DataArrayTexture, clear = false) {
  const m = new THREE.MeshLambertMaterial({ transparent: clear, alphaTest: clear ? 0 : .5, side: clear ? THREE.DoubleSide : THREE.FrontSide, depthWrite: !clear });
  m.onBeforeCompile = s => { s.uniforms.tiles = { value: tex };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float layer; attribute vec2 shade; varying float vL; varying vec2 vS; varying vec2 vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=layer; vS=shade; vT=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2DArray tiles; varying float vL; varying vec2 vS; varying vec2 vT;').replace('#include <map_fragment>', 'vec4 tx=texture(tiles,vec3(vT,floor(vL+.5))); diffuseColor*=tx; diffuseColor.rgb*=vS.x;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=tx.rgb*vS.y*1.1;');
  }; m.customProgramCacheKey = () => 'blk' + clear; return m;
}
