// Every item is one small 3D model. The same model is held in the hand and photographed for its bag icon.
import * as THREE from 'three';
import { BY, BLOCKS } from '../../shared/blocks.ts';
import { CROPS } from '../../shared/config.ts';
import { blockGeometry } from './mesher.ts';
let mBuilt: THREE.Material, mGround: THREE.Material; export const setItemMaterials = (b: THREE.Material, g: THREE.Material) => { mBuilt = b; mGround = g; };
const mats = new Map<string, THREE.MeshLambertMaterial>(); const mat = (c: number, e = 0) => { const k = c + '/' + e; let m = mats.get(k); if (!m) mats.set(k, m = new THREE.MeshLambertMaterial({ color: c, emissive: e ? c : 0, emissiveIntensity: e })); return m; };
type P3 = [number, number, number]; const add = (g: THREE.Group, geo: THREE.BufferGeometry, c: number, p: P3 = [0, 0, 0], s: P3 = [1, 1, 1], r: P3 = [0, 0, 0], e = 0) => { const m = new THREE.Mesh(geo, mat(c, e)); m.position.set(...p); m.scale.set(...s); m.rotation.set(...r); m.castShadow = true; m.frustumCulled = false; g.add(m); return m; };
const ball = new THREE.SphereGeometry(.5, 20, 14), pill = new THREE.CapsuleGeometry(.5, 1, 6, 14), tube = new THREE.CylinderGeometry(.5, .5, 1, 14), cone = new THREE.ConeGeometry(.5, 1, 14), gem = new THREE.CylinderGeometry(.3, .5, 1, 6), tip = new THREE.ConeGeometry(.5, 1, 6), leaf = new THREE.SphereGeometry(.5, 10, 8), ring = new THREE.TorusGeometry(.5, .14, 8, 22);
export const TOOLC = [0xf0c48a, 0xaaa4cc, 0xf0f3ff, 0x9b7bff];
function crop(g: THREE.Group, k: string) {
  const C = CROPS[k]; if (k === 'wheat') { for (const [x, t] of [[-.2, .25], [0, 0], [.2, -.25]]) { add(g, tube, C.color2, [x * .5, -.24, 0], [.05, .6, .05], [0, 0, t * .7]); for (let i = 0; i < 4; i++) add(g, ball, i % 2 ? 0xffd968 : C.color, [x * (1.05 + i * .22), .08 + i * .13, (i % 2 ? .04 : -.04)], [.17, .2, .17], [0, 0, t]); } add(g, ring, 0xe2574c, [0, -.2, 0], [.22, .22, .3], [Math.PI / 2, 0, 0]); return; }
  if (k === 'berry') { for (const [x, y, z, s] of [[-.17, -.1, .05, .4], [.18, -.06, .02, .42], [0, -.26, .16, .38], [.02, .14, -.02, .36]]) add(g, ball, C.color, [x, y, z], [s, s, s]); add(g, ball, 0xffffff, [-.23, 0, .22], [.08, .06, .04]); }
  else if (k === 'melon') { add(g, ball, C.color, [0, -.05, 0], [.82, .7, .82]); for (let i = 0; i < 6; i++) add(g, ring, 0xffb27a, [0, -.05, 0], [.79, .68, .22], [0, i / 6 * Math.PI, 0]); }
  else if (k === 'cocoa') { for (const [x, r] of [[-.16, .3], [.16, -.3]]) { add(g, pill, C.color, [x, -.08, 0], [.3, .34, .3], [0, 0, r]); add(g, ball, 0xc9a2ff, [x - .05, .04, .14], [.07, .2, .04], [0, 0, r]); } }
  else { add(g, cone, C.color, [.02, -.16, 0], [.42, .74, .42], [0, 0, Math.PI - .25]); add(g, ball, C.color, [-.07, .18, 0], [.44, .34, .44]); }
  add(g, tube, 0x3f8f4e, [0, .36, 0], [.07, .24, .07], [0, 0, -.25]); add(g, leaf, 0x5fc287, [.17, .38, 0], [.32, .09, .18], [0, 0, .3]);
}
export function itemModel(k: string, tool = 0): THREE.Group {
  const g = new THREE.Group();
  if (k === 'tool') { const c = TOOLC[tool]; add(g, pill, 0x94614a, [0, -.08, 0], [.11, .52, .11]); add(g, pill, 0x5b3b4a, [0, -.5, 0], [.14, .1, .14]); const h = new THREE.TorusGeometry(.62, .078, 10, 26, 1.6); add(g, h, c, [0, -.2, 0], [1, 1, .85], [0, 0, (Math.PI - 1.6) / 2], tool === 3 ? .35 : 0); for (const s of [-1, 1]) add(g, cone, c, [s * .5, .13, 0], [.155, .34, .13], [0, 0, s > 0 ? -2.45 : 2.45], tool === 3 ? .35 : 0); add(g, ball, tool ? 0x5b3b4a : 0x94614a, [0, .42, 0], [.27, .27, .27]); return g; }
  if (k.endsWith('_seed')) { const s = k.slice(0, -5), C = CROPS[s]; add(g, ball, C.color, [0, -.14, 0], [.86, .76, .66]); add(g, cone, C.color, [0, .2, 0], [.56, .46, .46]); add(g, ring, C.color2, [0, .24, 0], [.34, .3, .5], [Math.PI / 2, 0, 0]); add(g, ball, C.color, [0, .42, 0], [.4, .16, .34]); add(g, ball, 0xfffdf4, [0, -.14, .27], [.44, .4, .16]); const t = new THREE.Group(); crop(t, s); t.scale.setScalar(.34); t.position.set(0, -.13, .38); g.add(t); return g; }
  if (CROPS[k]) { crop(g, k); return g; }
  const b = BY[k]; if (b) { const { geo, ground } = blockGeometry(b.id), m = new THREE.Mesh(geo, ground ? mGround : mBuilt); m.castShadow = true; m.frustumCulled = false; m.scale.setScalar(k === 'stall' ? .66 : .78); if (k === 'stall') m.position.y = .05; g.add(m); return g; }
  switch (k) {
    case 'iron': { for (const [x, y, z, r] of [[-.2, -.22, .05, .1], [.22, -.22, -.05, -.12], [0, .04, 0, .05]]) add(g, new THREE.CylinderGeometry(.16, .23, .7, 4, 1), 0xdfe5f5, [x, y, z], [1, 1, .8], [Math.PI / 2, Math.PI / 4 + r, 0]); break; }
    case 'crystal': { for (const [x, h, r, s] of [[0, .72, 0, .36], [-.24, .42, .4, .24], [.24, .5, -.38, .26]]) { const t = new THREE.Group(); add(t, gem, 0x9b7bff, [0, h / 2, 0], [s, h, s], [Math.PI, 0, 0], .35); add(t, tip, 0xc9b4ff, [0, h + s * .32, 0], [s, s * .66, s], [0, 0, 0], .35); t.position.set(x * .6, -.46, 0); t.rotation.z = r; g.add(t); } break; }
    case 'bone': { const t = new THREE.Group(); add(t, pill, 0xf6efe0, [0, 0, 0], [.17, .4, .17]); for (const y of [-.36, .36]) for (const x of [-.11, .11]) add(t, ball, 0xf6efe0, [x, y, 0], [.27, .27, .24]); t.rotation.z = -.7; g.add(t); break; }
    case 'bread': add(g, pill, 0xd9914a, [0, -.05, 0], [.52, .36, .46], [0, 0, Math.PI / 2 - .2]); for (const x of [-.24, 0, .24]) add(g, pill, 0xffd9a0, [x, .16 + x * .2, .02], [.07, .15, .1], [.4, 0, -.6]); break;
    case 'fert': add(g, ball, 0x6fbf73, [0, -.16, 0], [.7, .64, .7]); add(g, tube, 0xe6f5e8, [0, .2, 0], [.26, .3, .26]); add(g, tube, 0xb8794f, [0, .38, 0], [.22, .14, .22]); add(g, leaf, 0xeaffd8, [-.05, -.12, .33], [.2, .32, .08], [0, 0, .5]); add(g, leaf, 0xeaffd8, [.1, -.18, .33], [.16, .26, .08], [0, 0, -.6]); break;
  } return g;
}
export function heldMesh(k: string, tool: number): THREE.Object3D | null { if (!k) return null; const g = itemModel(k, tool), o = new THREE.Group(); o.add(g); if (k === 'tool') { g.scale.setScalar(1.2); g.position.y = .5; g.rotation.y = Math.PI / 2; } else if (BY[k]) { g.scale.setScalar(.62); g.position.y = .28; g.rotation.y = .5; } else { g.scale.setScalar(.62); g.position.y = .3; g.rotation.set(0, Math.PI, 0); } return o; }
// ---------- icons
const pics: Record<string, string> = {}; export const picture = (k: string) => pics[k] || '';
export function photograph(R: THREE.WebGLRenderer) {
  const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-.66, .66, .66, -.66, .1, 10); cam.position.set(1.6, 1.35, 2.6); cam.lookAt(0, 0, 0); sc.add(new THREE.HemisphereLight(0xffffff, 0xc6b4d8, 2.1)); const s = new THREE.DirectionalLight(0xfff1dc, 2.4); s.position.set(-1.5, 3, 2.5); sc.add(s); const sh = R.shadowMap.enabled; R.shadowMap.enabled = false; const old = R.getSize(new THREE.Vector2()), pr = R.getPixelRatio(); R.setPixelRatio(1); R.setSize(128, 128, false); R.setClearColor(0, 0);
  const keys = [...BLOCKS.filter(b => b.place).map(b => b.key), ...Object.keys(CROPS), ...Object.keys(CROPS).map(c => c + '_seed'), 'iron', 'crystal', 'bone', 'bread', 'fert', 'tool0', 'tool1', 'tool2', 'tool3']; const c2 = document.createElement('canvas'); c2.width = c2.height = 128; const g2 = c2.getContext('2d')!;
  for (const k of keys) { const t = /^tool\d$/.test(k), m = itemModel(t ? 'tool' : k, t ? +k[4] : 0); if (t) { m.rotation.set(0, -.35, -.72); m.scale.setScalar(1.02); m.position.set(0, -.02, 0); } sc.add(m); R.clear(); R.render(sc, cam); g2.clearRect(0, 0, 128, 128); g2.drawImage(R.domElement, 0, 0, 128, 128); pics[k] = c2.toDataURL(); sc.remove(m); }
  R.setPixelRatio(pr); R.setSize(old.x, old.y, false); R.shadowMap.enabled = sh;
}
