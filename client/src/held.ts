// What a character holds: a small textured block, or a chunky 3D version of the item's icon.
import * as THREE from 'three';
import { BY } from '../../shared/blocks.ts';
import { itemCanvas, toolCanvas, layerOf } from './textures.ts';
let blockMat: THREE.Material; export const setHeldMaterial = (m: THREE.Material) => { blockMat = m; };
const pixMat = new THREE.MeshLambertMaterial({ vertexColors: true }); const cache = new Map<string, THREE.BufferGeometry>();
function pixels(c: HTMLCanvasElement) {
  const d = c.getContext('2d')!.getImageData(0, 0, 64, 64).data, on = (x: number, y: number) => x >= 0 && y >= 0 && x < 16 && y < 16 && d[((y * 4 + 2) * 64 + x * 4 + 2) * 4 + 3] > 100; const p: number[] = [], n: number[] = [], co: number[] = [], ix: number[] = [], col = new THREE.Color();
  const face = (v: number[][], nn: number[]) => { const b = p.length / 3; for (const q of v) { p.push(...q); n.push(...nn); co.push(col.r, col.g, col.b); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { if (!on(x, y)) continue; const o = ((y * 4 + 2) * 64 + x * 4 + 2) * 4; col.setRGB(d[o] / 255, d[o + 1] / 255, d[o + 2] / 255, THREE.SRGBColorSpace); const a = (x - 8) / 16, b = a + 1 / 16, t = (8 - y) / 16, u = t - 1 / 16, z = .045;
    face([[a, u, z], [b, u, z], [b, t, z], [a, t, z]], [0, 0, 1]); face([[b, u, -z], [a, u, -z], [a, t, -z], [b, t, -z]], [0, 0, -1]); if (!on(x + 1, y)) face([[b, u, z], [b, u, -z], [b, t, -z], [b, t, z]], [1, 0, 0]); if (!on(x - 1, y)) face([[a, u, -z], [a, u, z], [a, t, z], [a, t, -z]], [-1, 0, 0]); if (!on(x, y - 1)) face([[a, t, z], [b, t, z], [b, t, -z], [a, t, -z]], [0, 1, 0]); if (!on(x, y + 1)) face([[a, u, -z], [b, u, -z], [b, u, z], [a, u, z]], [0, -1, 0]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(co, 3)); g.setIndex(ix); return g;
}
function cube(id: number) { const g = new THREE.BoxGeometry(1, 1, 1), L = layerOf[id], l: number[] = [], s: number[] = []; for (const f of [L.side, L.side, L.top, L.bottom, L.side, L.side]) for (let i = 0; i < 4; i++) { l.push(f); s.push(1, 0); } const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); g.setAttribute('layer', new THREE.Float32BufferAttribute(l, 1)); g.setAttribute('shade', new THREE.Float32BufferAttribute(s, 2)); return g; }
export function heldMesh(k: string, tool: number): THREE.Mesh | null {
  if (!k) return null; const b = k !== 'tool' && BY[k]; const key = k === 'tool' ? 'tool' + tool : k; let g = cache.get(key); if (!g) cache.set(key, g = b ? cube(b.id) : pixels(k === 'tool' ? toolCanvas(tool) : itemCanvas(k)));
  const m = new THREE.Mesh(g, b ? blockMat : pixMat); m.castShadow = true; m.frustumCulled = false;
  if (b) { m.scale.setScalar(.46); m.position.set(0, .3, 0); m.rotation.set(.2, .6, 0); } else if (k === 'tool') { m.scale.setScalar(1.35); m.position.set(0, .42, 0); m.rotation.set(0, Math.PI, Math.PI / 4); } else { m.scale.setScalar(.78); m.position.set(0, .34, 0); m.rotation.set(0, Math.PI, 0); }
  return m;
}
