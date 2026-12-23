import './style.css';
import * as THREE from 'three';
import { World, ISLANDS, BUILDINGS, PROPS, CS, H, GROUND, plotAt, plotRect, plotIsland, islandAt, dockOf, isDeep, tierOf } from '../../shared/world.ts';
import { BLOCKS, BY, ID, SOLID, itemName } from '../../shared/blocks.ts';
import { CFG, TOKEN, CROPS, TOOLS, type Cfg } from '../../shared/config.ts';
import type { Plot, Bed, Listing } from '../../shared/game.ts';
import { blockTexture, detailTexture, layerOf } from './textures.ts';
import MeshWorker from './mesh.worker.ts?worker&inline';
import { meshChunk, meshFar, blockMaterial, groundMaterial, toGeometry, setLush, wind, type Geo } from './mesher.ts';
import { solo, soloFor, online, peekSolo, peekOnline, store, type Net } from './net.ts';
import { Actor, loadModels, prop, turntable, portraits } from './actors.ts';
import { validSkin } from '../../shared/looks.ts';
import { looksPicker } from './looks.ts';
import { Sky } from './sky.ts';
import { startAudio, sfx, toggleMute, setNight } from './audio.ts';
import { setItemMaterials, photograph } from './items.ts';
import { Landmarks } from './landmarks.ts';
import { openLand, landBlock, landShown } from './map.ts';
import { Aerial, type Pieces } from './aerial.ts';
import { $, el, initUI, bagKey, gained, startBar, show, close, panelOpen, refresh, hud, toast, chat } from './ui.ts';
import { choose, signIn, listen } from './connect.ts';
declare const __SINGLE__: boolean, __SERVER__: string, __WALLET__: boolean;

const touch = matchMedia('(pointer:coarse)').matches; if (touch) document.body.classList.add('touch');
const canvas = $('#view') as HTMLCanvasElement;
const R3 = new THREE.WebGLRenderer({ canvas, antialias: !touch, powerPreference: 'high-performance' });
R3.shadowMap.enabled = true; R3.shadowMap.type = THREE.PCFSoftShadowMap; R3.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .1, 1600);
// ---------- graphics levels. Auto starts from the graphics card, then moves up or down with the real frame rate
type Level = { name: string; scale: number; cap: number; view: number; shadow: number; half: number; lush: number; far: number };
const LEVELS: Level[] = [
  { name: 'Low', scale: .9, cap: 1.25, view: 4, shadow: 1024, half: 36, lush: .35, far: 4 },
  { name: 'Medium', scale: 1, cap: 1.75, view: touch ? 5 : 7, shadow: 2048, half: 44, lush: touch ? .5 : .8, far: touch ? 4 : 2 },
  { name: 'High', scale: 1.25, cap: 2.25, view: touch ? 7 : 10, shadow: 4096, half: 62, lush: 1, far: 2 },
  { name: 'Ultra', scale: 1.7, cap: 3, view: 14, shadow: 4096, half: 72, lush: 1.4, far: 2 }];
const GPU = (() => { try { const g = R3.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; } catch { return ''; } })();
const guess = /swiftshader|llvmpipe|software|basic render/i.test(GPU) ? 0 : touch ? 1 : /RTX [2-9]\d|RX [6-9]\d{3}|Apple M\d+ (Pro|Max|Ultra)/i.test(GPU) ? 3 : /GTX|RTX|Radeon RX|Apple M\d|Arc/i.test(GPU) ? 2 : 1;
let gfx = store.get('skyclaim.gfx') || 'auto', level = LEVELS.findIndex(l => l.name === gfx), ceiling = 3; if (level < 0) { gfx = 'auto'; level = guess; } const L = () => LEVELS[level];
function size() { const l = L(); let r = Math.min(devicePixelRatio * l.scale, l.cap); r = Math.min(r, Math.sqrt(15e6 / Math.max(1, innerWidth * innerHeight))); R3.setPixelRatio(r); R3.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); } addEventListener('resize', size); size();
function setLevel(n: number) { n = Math.max(0, Math.min(3, n)); if (n === level) return; const was = L(); level = n; size(); sky?.shadows(L().shadow, L().half); if (was.lush !== L().lush) { setLush(L().lush); tell({ t: 'lush', n: L().lush }); restale(); } if (was.far !== L().far) buildFar(); }

// ---------- shared state, read by the UI
let net: Net | null = null, offset = 0;
export const S = {
  you: null as any, cfg: CFG as Cfg, world: new World(), plots: new Map<number, Plot & { active: boolean }>(), beds: new Map<string, Bed>(), market: new Map<number, Listing>(), eco: {} as any, claimMode: 'gold', solo: true, touch, get graphics() { return gfx === 'auto' ? `Auto (${L().name})` : gfx; }, setGraphics(n: string) { gfx = n; store.set('skyclaim.gfx', n); ceiling = 3; const i = LEVELS.findIndex(l => l.name === n); setLevel(i < 0 ? guess : i); }, fee: undefined as number | undefined,
  pos: { x: .5, y: 32, z: 11.5, ry: Math.PI }, slot: 0, hot: ['tool', 'wheat_seed', 'bed', 'planks', '', '', '', '', ''] as string[], did: {} as Record<string, boolean>,
  now: () => Date.now() + offset, send: (m: any) => net?.send(m), myPlots: () => [...S.plots.values()].filter(l => l.owner === S.you?.id),
  mark(k: string) { if (!S.did[k]) { S.did[k] = true; store.set('skyclaim.did', JSON.stringify(S.did)); hud(); } }, saveHot() { store.set('skyclaim.hot', JSON.stringify(S.hot)); }, onSlot() { /* the hand updates itself */ }, onPanel(o: boolean) { acting = useHeld = false; if (o) resume = playing || resume; else { canvas.focus(); if (resume) { resume = false; engage(); } } },
  get skin() { return skin; }, setSkin(n: number) { skin = n; store.set('skyclaim.skin', String(n)); if (!started) return; const p = me.root.position.clone(); me.dispose(); me = new Actor(n); me.root.position.copy(p); scene.add(me.root); sentHold = '?'; S.send({ t: 'skin', skin: n }); },
  get sens() { return sens; }, setSens(n: number) { sens = n; store.set('skyclaim.sens', String(n)); }, get follow() { return follow; }, setFollow(b: boolean) { follow = b; store.set('skyclaim.follow', b ? '1' : '0'); }, aerial: () => aerialView(), mapClosed() { size(); }, mates: () => [...others.values()].map(o => ({ x: o.root.position.x, z: o.root.position.z, skin: o.kind })), face: (n: number) => portraits(R3, [n])[0], unstuck() { S.send({ t: 'unstuck' }); }, looks(b: HTMLElement) { looksPicker(b, R3, () => skin, n => S.setSkin(n)); },
  guide(p: number) { goal = p; toast('Follow the arrow to your plot.'); }, reset() { net?.reset?.(); store.del('skyclaim.did'); store.del('skyclaim.hot'); location.reload(); },
  async buyLand(p: number) { const w = await wallet(); if (w) w.buy(p, S).catch((e: any) => toast(e?.message || 'The purchase was cancelled.', true)); },
};
export type State = typeof S;
async function wallet() { if (__SINGLE__) return null; return import('./wallet.ts'); }
let goal: number | null = null, resume = false;

// ---------- world rendering
const tex = blockTexture();
const mSolid = blockMaterial(tex), mClear = blockMaterial(tex, true); const detail = detailTexture(touch ? 512 : 1024), mGround = groundMaterial(detail); setItemMaterials(mSolid, mGround);
type Ch = { cx: number; cz: number; m: THREE.Mesh[]; v: number; sent: number; ready: boolean }; const near = new Map<number, Ch>(); const dirty = new Set<number>(); let far: THREE.Mesh | null = null, farV = 0, ringDirty = true, full = -1;
const farU = { c: { value: new THREE.Vector2() }, r: { value: -1 } }; const farMat = groundMaterial(detail, farU);
// Helpers build the scenery in the background; if they cannot run, the main thread does it
type Hand = { w: Worker; busy: number }; const crew: Hand[] = []; const tell = (m: any) => { for (const h of crew) h.w.postMessage(m); };
// map pictures borrow the same helpers; the game's own chunks come first
const asks = new Map<string, (p: Pieces) => void>(), askQ: [string, number, number][] = []; let askN = 0;
const askChunk = (cx: number, cz: number) => crew.length ? new Promise<Pieces>(ok => { const k = 'm' + ++askN; asks.set(k, ok); askQ.push([k, cx, cz]); feed(); }) : new Promise<Pieces>(ok => setTimeout(() => ok(meshChunk(S.world, cx, cz) as Pieces), 0));
function feed() { while (askQ.length && crew.length) { const h = crew.reduce((a, b) => b.busy < a.busy ? b : a); if (h.busy >= 3) return; const [k, cx, cz] = askQ.shift()!; h.busy++; h.w.postMessage({ t: 'chunk', k, cx, cz, v: 0 }); } }
function hire() { try { const n = touch ? 2 : Math.max(2, Math.min(8, (navigator.hardwareConcurrency || 4) - 2)); for (let i = 0; i < n; i++) { const h: Hand = { w: new MeshWorker(), busy: 0 }; h.w.onmessage = ({ data: m }) => { h.busy--; if (typeof m.k === 'string') { asks.get(m.k)?.(m.g); asks.delete(m.k); } else if (m.t === 'far') { if (m.v === farV) putFar(m.g); } else { const c = near.get(m.k); if (c && c.v === m.v) show3d(c, m.g); else if (c) c.sent = -1; } pump(); feed(); }; h.w.onerror = e => { e.preventDefault?.(); const at = crew.indexOf(h); if (at >= 0) crew.splice(at, 1); for (const c of near.values()) if (!c.ready || c.sent !== c.v) c.sent = -1; if (!far && !crew.length) putFar(meshFar(S.world, 4)); }; crew.push(h); } } catch { crew.length = 0; } tell({ t: 'layers', l: layerOf }); tell({ t: 'lush', n: L().lush }); setLush(L().lush); }
const shareWorld = () => tell({ t: 'world', open: [...S.world.open], edits: [...S.world.edits].map(([k, e]) => [k, [...e]]) });
function restale() { for (const c of near.values()) { c.v++; c.sent = -1; } } // keep showing the old shape until the new one is ready
function putFar(g: Geo) { const q = toGeometry(g); if (far) { far.geometry.dispose(); far.geometry = q; } else { far = new THREE.Mesh(q, farMat); far.frustumCulled = false; scene.add(far); } }
function buildFar() { farV++; if (crew.length) { crew[0].busy++; crew[0].w.postMessage({ t: 'far', s: L().far, v: farV }); } else putFar(meshFar(S.world, 4)); }
function show3d(c: Ch, g: ReturnType<typeof meshChunk>) { for (const m of c.m) { scene.remove(m); m.geometry.dispose(); } c.m = []; for (const [geo, mat] of [[g.ground, mGround], [g.built, mSolid], [g.clear, mClear]] as const) { if (!geo) continue; const m = new THREE.Mesh(toGeometry(geo), mat); m.receiveShadow = true; m.matrixAutoUpdate = false; if (mat === mClear) m.renderOrder = 2; else m.castShadow = true; scene.add(m); c.m.push(m); } c.sent = c.v; if (!c.ready) { c.ready = true; ringDirty = true; } }
let order: [number, number][] = [], orderFor = -1; const home = () => [Math.floor(S.pos.x) >> 4, Math.floor(S.pos.z) >> 4] as const;
function pump() {
  if (!crew.length) return; const V = L().view, [px, pz] = home(); if (orderFor !== V) { orderFor = V; order = []; for (let z = -V; z <= V; z++) for (let x = -V; x <= V; x++) order.push([x, z]); order.sort((a, b) => Math.hypot(...a) - Math.hypot(...b)); }
  let room = crew.reduce((n, h) => n + Math.max(0, 3 - h.busy), 0); if (room) for (const [dx, dz] of order) { const cx = px + dx, cz = pz + dz, k = World.key(cx, cz); let c = near.get(k); if (!c) near.set(k, c = { cx, cz, m: [], v: 0, sent: -1, ready: false }); if (c.sent === c.v) continue; const h = crew.reduce((a, b) => b.busy < a.busy ? b : a); c.sent = c.v; h.busy++; h.w.postMessage({ t: 'chunk', k, cx, cz, v: c.v }); if (--room <= 0) break; }
}
function stream(budget: number) {
  const V = L().view, [px, pz] = home(); for (const k of dirty) { dirty.delete(k); const c = near.get(k); if (c) { c.v++; show3d(c, meshChunk(S.world, c.cx, c.cz)); } } // your own edits appear at once
  for (const [k, c] of near) if (Math.max(Math.abs(c.cx - px), Math.abs(c.cz - pz)) > V + 1) { for (const m of c.m) { scene.remove(m); m.geometry.dispose(); } near.delete(k); ringDirty = true; }
  if (crew.length) pump(); else { const end = performance.now() + budget; outer: for (let r = 0; r <= V; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; const cx = px + dx, cz = pz + dz, k = World.key(cx, cz); let c = near.get(k); if (c && c.sent === c.v) continue; if (performance.now() > end) break outer; if (!c) near.set(k, c = { cx, cz, m: [], v: 0, sent: -1, ready: false }); show3d(c, meshChunk(S.world, cx, cz)); } }
  if (ringDirty || farU.c.value.x !== px || farU.c.value.y !== pz) { ringDirty = false; full = V; ring: for (let r = 0; r <= V; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dz)) === r && !near.get(World.key(px + dx, pz + dz))?.ready) { full = r - 1; break ring; } farU.c.value.set(px, pz); farU.r.value = full; }
}
const readyTo = async (r: number) => { for (let i = 0; i < 400 && (full < r || !far); i++) { stream(12); await new Promise(f => setTimeout(f, 25)); } };
let trip = 0; async function arrive(x: number, z: number) { const id = ++trip, f = $('#fly'), t = performance.now(); f.textContent = `Arriving at ${islandAt(Math.floor(x), Math.floor(z))?.is.name || 'the bridge'}`; f.classList.add('on'); await new Promise(r => setTimeout(r, 60)); while (id === trip && performance.now() - t < 4000 && (performance.now() - t < 450 || full < Math.min(4, L().view))) await new Promise(r => setTimeout(r, 40)); if (id === trip) f.classList.remove('on'); }
function blockChanged(x: number, y: number, z: number) { aerial?.touch(x, z); tell({ t: 'set', x, y, z, b: S.world.get(x, y, z) }); for (let i = -2; i <= 2; i += 2) for (let j = -2; j <= 2; j += 2) { const k = World.key((x + i) >> 4, (z + j) >> 4); if (near.has(k)) dirty.add(k); } }

let aerial: Aerial | null = null, aerialOf = '';
// ---------- crops
const cropGeo = (() => { const mk = (parts: THREE.BufferGeometry[]) => { const p: number[] = [], n: number[] = [], ix: number[] = []; for (const g of parts) { const b = p.length / 3; p.push(...g.attributes.position.array as any); n.push(...g.attributes.normal.array as any); ix.push(...(g.index ? Array.from(g.index.array) : Array.from({ length: g.attributes.position.count }, (_, i) => i)).map(i => i + b)); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); o.setIndex(ix); return o; }; const at = [[-.24, -.2], [.23, -.25], [-.2, .24], [.25, .21]];
  const blob = (x: number, y: number, z: number, a: number, b: number, r = 0, seg = 8) => new THREE.SphereGeometry(1, seg, 6).scale(a, b, a * (r ? .35 : 1)).rotateZ(r * .8).rotateY(r * 2.1).translate(x, y, z);
  return { stalk: mk(at.flatMap(([x, z], i) => [new THREE.CylinderGeometry(.022, .035, .62, 6).translate(x, .31, z), blob(x + .09, .3, z, .13, .035, .7 + i), blob(x - .08, .18, z + .03, .12, .035, 2.6 + i)])), wheat: mk(at.flatMap(([x, z]) => [0, 1, 2, 3].map(i => blob(x + (i % 2 ? .035 : -.035), .6 + i * .11, z, .062, .09)))), fruit: mk(at.map(([x, z]) => blob(x, .56, z, .15, .15, 0, 12))) }; })();
const CAP = 1500; const im = (g: THREE.BufferGeometry, em = 0) => { const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ emissive: em }), CAP); m.castShadow = true; m.count = 0; m.frustumCulled = false; m.setColorAt(0, new THREE.Color()); scene.add(m); return m; };
const iS = im(cropGeo.stalk), iW = im(cropGeo.wheat), iF = im(cropGeo.fruit), iD = im(new THREE.OctahedronGeometry(.13), 0x2a6fc0), iR = im(new THREE.OctahedronGeometry(.12), 0xffb300); iD.castShadow = iR.castShadow = false; let bedList: { x: number; y: number; z: number; b: Bed }[] = [];
const rebed = () => { bedList = [...S.beds].filter(e => e[1].crop).map(([k, b]) => { const [x, y, z] = k.split(',').map(Number); return { x, y, z, b }; }); };
const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3(), cc = new THREE.Color();
function drawCrops(t: number) {
  let s = 0, w = 0, f = 0, d = 0, r = 0; const n = S.now(); for (const { x, y, z, b } of bedList) { if (Math.abs(x - S.pos.x) > 90 || Math.abs(z - S.pos.z) > 90 || s >= CAP - 1) continue; const C = CROPS[b.crop!]; const g = b.water ? Math.min(1, 1 - (b.ready! - n) / S.cfg.growMs) : 0; const k = .18 + .82 * g; q4.setFromAxisAngle(v3.set(0, 1, 0), ((x * 7 + z * 13) % 4) * 1.57); v3.set(x + .5, y + 1, z + .5); m4.compose(v3, q4, s3.set(.7 + .3 * g, k, .7 + .3 * g)); iS.setMatrixAt(s, m4); iS.setColorAt(s++, cc.setHex(C.color2));
    if (g > .55) { const h = b.crop === 'wheat' ? iW : iF, i = b.crop === 'wheat' ? w++ : f++; h.setMatrixAt(i, m4); h.setColorAt(i, cc.setHex(C.color).lerp(new THREE.Color(0xb9d97a), 1 - (g - .55) / .45)); }
    if (!b.water || g >= 1) { q4.setFromAxisAngle(v3.set(0, 1, 0), t * 2); m4.compose(v3.set(x + .5, y + (b.water ? 2.25 : 1.75) + Math.sin(t * 3 + x) * .07, z + .5), q4, s3.set(1, 1.35, 1)); const h = b.water ? iR : iD, i = b.water ? r++ : d++; h.setMatrixAt(i, m4); h.setColorAt(i, cc.setHex(b.water ? 0xffd34d : 0x5fb4ff)); } }
  for (const [m, c] of [[iS, s], [iW, w], [iF, f], [iD, d], [iR, r]] as const) { m.count = c; if (c) { m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; } }
}
// ---------- plot borders and flags
const lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: .95 })); lines.frustumCulled = false; scene.add(lines); const flags = new Map<number, THREE.Object3D>(); let borderAt = '';
const wallGeo = new THREE.BufferGeometry(); const wall = new THREE.Mesh(wallGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color() } }, vertexShader: 'varying float h;void main(){h=position.y-32.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float h;uniform vec3 c;void main(){gl_FragColor=vec4(c,.42*pow(max(0.,1.-h/2.2),1.6));}' })); wall.frustumCulled = false; scene.add(wall);
function borders(force = false) {
  const here = plotAt(S.pos.x, S.pos.z); const k = `${Math.round(S.pos.x / 8)},${Math.round(S.pos.z / 8)},${here},${goal}`; if (k === borderAt && !force) return; borderAt = k; const p: number[] = [], c: number[] = []; const isl = islandAt(Math.floor(S.pos.x), Math.floor(S.pos.z))?.is; wall.visible = false;
  if (isl?.kind === 'land') for (let n = 0; n < 100; n++) { const id = isl.id * 100 + n, r = plotRect(id); if (Math.hypot(r.x + 8 - S.pos.x, r.z + 8 - S.pos.z) > 62) continue; const l = S.plots.get(id); cc.setHex(id === goal ? 0xff7a2f : l ? l.color : 0xffffff); const y = GROUND + .06, q = [[r.x, r.z], [r.x2, r.z], [r.x2, r.z2], [r.x, r.z2]]; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; p.push(a[0], y, a[1], b[0], y, b[1]); c.push(cc.r, cc.g, cc.b, cc.r, cc.g, cc.b); }
    if (id === (here ?? goal)) { const w: number[] = []; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; w.push(a[0], 32, a[1], b[0], 32, b[1], b[0], 34.2, b[1], a[0], 32, a[1], b[0], 34.2, b[1], a[0], 34.2, a[1]); } wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(w, 3)); (wall.material as THREE.ShaderMaterial).uniforms.c.value.copy(l ? cc : new THREE.Color(0xffd34d)); wall.visible = true; } }
  lines.geometry.dispose(); lines.geometry = new THREE.BufferGeometry(); lines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); lines.geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); lines.visible = p.length > 0;
}
function flag(id: number) { flags.get(id)?.removeFromParent(); flags.delete(id); const l = S.plots.get(id); if (!l) return; const r = plotRect(id), o = prop('flag_blue', 9); o.position.set(r.x - .4, GROUND, r.z - .4); o.rotation.y = .6; o.traverse((m: any) => { if (m.isMesh) { m.material = m.material.clone(); m.material.color.setHex(l.color).lerp(new THREE.Color(0xffffff), .35); } }); scene.add(o); flags.set(id, o); }

// ---------- labels
type Lab = { e: HTMLElement; p: () => THREE.Vector3 | null; max: number; until?: number }; const labs = new Set<Lab>(); const lv = new THREE.Vector3();
function label(text: string, cls: string, p: Lab['p'], max: number, until?: number) { const e = el('div', { cls }, text); $('#labels').append(e); const l = { e, p, max, until }; labs.add(l); return l; }
function drawLabels() { const n = performance.now(); for (const l of labs) { const p = l.p(); if (!p || (l.until && n > l.until)) { l.e.remove(); labs.delete(l); continue; } const d = p.distanceTo(cam.position); lv.copy(p).project(cam); if (d > l.max || lv.z > 1 || Math.abs(lv.x) > 1.1 || Math.abs(lv.y) > 1.1) { l.e.style.display = 'none'; continue; } l.e.style.display = ''; l.e.style.transform = `translate(${((lv.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - lv.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`; } }
const floatText = (t: string, x: number, y: number, z: number) => { const b = performance.now(), v = new THREE.Vector3(); label(t, 'f', () => v.set(x, y + (performance.now() - b) / 700, z), 40, b + 1100); };

// ---------- particles
const PN = 260, puff = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.085, 1), new THREE.MeshLambertMaterial(), PN); puff.frustumCulled = false; puff.setColorAt(0, cc); scene.add(puff); const ps = Array.from({ length: PN }, () => ({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, t: 0 })); let pi = 0;
function burst(x: number, y: number, z: number, col: number, n = 14, sp = 3) { for (let i = 0; i < n; i++) { const p = ps[pi]; p.x = x + (Math.random() - .5) * .7; p.y = y + (Math.random() - .5) * .7; p.z = z + (Math.random() - .5) * .7; p.vx = (Math.random() - .5) * sp; p.vy = Math.random() * sp; p.vz = (Math.random() - .5) * sp; p.t = .5 + Math.random() * .4; puff.setColorAt(pi, cc.setHex(col)); pi = (pi + 1) % PN; } puff.instanceColor!.needsUpdate = true; }
function drawPuffs(dt: number) { for (let i = 0; i < PN; i++) { const p = ps[i]; if (p.t > 0) { p.t -= dt; p.vy -= 12 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; } const s = Math.max(0, Math.min(1, p.t * 3)); m4.makeScale(s, s, s).setPosition(p.x, p.y, p.z); puff.setMatrixAt(i, m4); } puff.instanceMatrix.needsUpdate = true; }

// ---------- messages from the game
let crowd = 0; const others = new Map<string, Actor>(), mobs = new Map<number, Actor & { t?: number }>(); let me: Actor, sky: Sky, marks: Landmarks, skin = 0;
function on(m: any) {
  switch (m.t) {
    case 'init': { S.you = m.you; S.cfg = m.cfg; S.claimMode = m.claimMode; offset = m.now - Date.now(); S.world = new World(m.open); for (const [k, e] of m.edits) { const mm = new Map<number, number>(); for (let i = 0; i < e.length; i += 2) mm.set(e[i], e[i + 1]); S.world.edits.set(k, mm); } S.plots = new Map(m.plots.map((p: any) => [p.id, p])); S.beds = new Map(m.beds); S.market = new Map(m.market.map((l: any) => [l.id, l])); S.eco = m.eco; for (const o of others.values()) o.dispose(); others.clear(); shareWorld(); restale(); if (started) { buildFar(); [...flags.keys()].forEach(flag); S.plots.forEach((_, k) => flag(k)); borders(true); } rebed(); refresh(); break; }
    case 'you': gained(m.you.inv); S.you = m.you; refresh(); break; case 'hp': S.you.hp = m.hp; hud(); break;
    case 'ouch': S.you.hp = m.hp; sfx('ouch'); me.flash = .2; $('#hurt').style.opacity = '.8'; setTimeout(() => $('#hurt').style.opacity = '0', 120); hud(); break;
    case 'tp': still = 0; if (started && Math.hypot(m.x - S.pos.x, m.z - S.pos.z) > 45) arrive(m.x, m.z); S.pos.x = m.x; S.pos.y = m.y; S.pos.z = m.z; vel.set(0, 0, 0); break;
    case 'b': { const was = S.world.get(m.x, m.y, m.z); if (was !== m.b) { if (m.b === 0 && !(mineAt && mineAt.x === m.x && mineAt.y === m.y && mineAt.z === m.z)) { /* someone else broke it */ } S.world.set(m.x, m.y, m.z, m.b); blockChanged(m.x, m.y, m.z); landBlock(); } break; }
    case 'bed': if (m.bed) S.beds.set(m.k, m.bed); else S.beds.delete(m.k); rebed(); break;
    case 'plot': if (m.plot.owner) { S.plots.set(m.plot.id, m.plot); if (m.plot.id === goal) goal = null; } else S.plots.delete(m.plot.id); flag(m.plot.id); borders(true); refresh(); break;
    case 'open': aerial?.reset(); S.world.openIsland(m.id); tell({ t: 'open', id: m.id }); buildFar(); restale(); toast(ISLANDS[m.id].name + ' island is now open!'); refresh(); break;
    case 'list': S.market.set(m.l.id, m.l); refresh(); break; case 'unlist': S.market.delete(m.id); refresh(); break; case 'eco': S.eco = m.eco; if (panelOpen() === 'orders') refresh(); break;
    case 'toast': toast(m.m, m.bad); break; case 'chat': chat(m.n, m.m); break; case 'sfx': sfx(m.s); break;
    case 'got': floatText(`+${m.n} ${itemName(m.k)}`, m.x + .5, m.y + 1.6, m.z + .5); if (CROPS[m.k]) { sfx('harvest'); burst(m.x + .5, m.y + 1.4, m.z + .5, CROPS[m.k].color, 16); S.mark('harvest'); } break;
    case 'players': { crowd = m.n || 0; const seen = new Set<string>(); for (const p of m.p) { if (p.id === S.you.id) continue; seen.add(p.id); let a = others.get(p.id); if (a && a.kind !== p.skin) { a.dispose(); others.delete(p.id); a = undefined; } if (!a) { a = new Actor(p.skin); a.set(p.x, p.y, p.z, p.ry); scene.add(a.root); others.set(p.id, a); const A = a, v = new THREE.Vector3(); const l = label(`${p.name}  ${p.level}`, '', () => others.get(p.id) === A ? v.copy(A.root.position).setY(A.root.position.y + 2.35) : null, 45); a.label = l.e; } a.tx = p.x; a.ty = p.y; a.tz = p.z; a.tr = p.ry; a.lookYaw = p.l || 0; a.hold(p.h, p.w); a.play(p.a); } for (const [id, a] of others) if (!seen.has(id)) { a.dispose(); others.delete(id); } break; }
    case 'fee': S.fee = m.fee; break;
    case 'quote': wallet().then(w => w?.onQuote(m)); break;
    case 'gone': others.get(m.id)?.dispose(); others.delete(m.id); break; case 'swing': others.get(m.id)?.once('1H_Melee_Attack_Chop'); break;
    case 'mobs': { const seen = new Set<number>(); for (const [id, t, x, y, z, ry, a, hp] of m.m) { seen.add(id); let o = mobs.get(id); if (!o) { o = new Actor(-1 - t, t ? .92 : .74); o.set(x, y, z, ry); o.hp = hp; scene.add(o.root); mobs.set(id, o); burst(x, y + .3, z, 0x6b5a7e, 18); } o.tx = x; o.ty = y; o.tz = z; o.tr = ry; if (a === 'Hit_A') continue; if (a === '1H_Melee_Attack_Chop') { if (o.cur !== a) o.once(a, .7, 1.2); } else o.play(a, a === 'Running_A' ? 1.1 : 1); } for (const [id, o] of mobs) if (!seen.has(id)) { const p = o.root.position; burst(p.x, p.y + .3, p.z, 0xe8e2d2, 14); o.dispose(); mobs.delete(id); } break; }
    case 'hit': { const o = mobs.get(m.id); if (o) { o.flash = .15; const p = o.root.position; floatText('-' + m.d, p.x, p.y + 2, p.z); burst(p.x, p.y + 1.1, p.z, 0xf4eedd, 7); sfx('hit'); } break; }
  }
}
// ---------- input
// Looking works without holding a button. "playing" = the mouse steers the camera. If the browser lets us hide and hold the
// pointer (locked) we use that; if not, the same mouse movement steers and the screen edges keep turning.
const keys = new Set<string>(); let yaw = 0, pitch = .3, dist = 6.5, locked = false, playing = false, acting = false, useHeld = false, sens = +(store.get('skyclaim.sens') || 1) || 1, follow = store.get('skyclaim.follow') !== '0', lookedAt = 0, askedAt = 0, noLock = 0; const mouse = { x: innerWidth / 2, y: innerHeight / 2, over: false }; const stick = { x: 0, y: 0 }; const zooms = [6.5, 9.5, 3.2];
function engage() { if (touch) return; playing = true; canvas.classList.add('playing'); if (!locked && noLock < 4) { const refused = () => { noLock++; if (performance.now() - askedAt < 400) setTimeout(() => { if (playing && !locked && !panelOpen() && noLock < 4) ask(); }, 1400); }, ask = () => { askedAt = performance.now(); try { const p: any = canvas.requestPointerLock(); p?.catch?.(refused); } catch { refused(); } }; ask(); } paintHint(); }
function release() { playing = acting = useHeld = false; canvas.classList.remove('playing'); if (locked) document.exitPointerLock(); paintHint(); }
const paintHint = () => { $('#hint').hidden = touch || playing || !started || !!panelOpen() || !!document.activeElement?.matches('#say'); };
const typing = () => document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLSelectElement;
const MOVE = /^(Key[WASD]|Arrow(Up|Down|Left|Right)|Space|Shift(Left|Right))$/;
addEventListener('keydown', e => {
  if (!started) return; if (typing()) { if (e.key === 'Escape') (document.activeElement as HTMLElement).blur(); if (e.key === 'Enter' && document.activeElement === $('#say')) { const i = $('#say') as HTMLInputElement; if (i.value.trim()) S.send({ t: 'chat', m: i.value }); i.value = ''; i.blur(); canvas.focus(); engage(); } return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.code; if (e.key === 'Escape') { if (panelOpen()) close(); else release(); return; } if (MOVE.test(k)) { e.preventDefault(); keys.add(k); } if (e.repeat) return;
  const P: Record<string, string> = { KeyB: 'bag', KeyM: 'map', KeyK: 'market', KeyO: 'orders', KeyH: 'help', KeyC: 'look' }; if (panelOpen() === 'bag' && bagKey(e.key)) return; if (k === 'Tab' || k === 'KeyI') { e.preventDefault(); return show('bag'); } if (P[k]) return show(P[k]); if (panelOpen()) return; if (k === 'Enter') { e.preventDefault(); release(); $('#say').focus(); paintHint(); return; } if (k === 'KeyR') return S.unstuck();
  if (/^Digit[1-9]$/.test(k)) { S.slot = +k[5] - 1; hud(); } if (k === 'KeyE') keys.add(k), useHeld = true, use(); if (k === 'KeyZ') { dist = zooms[(zooms.indexOf(dist) + 1) % 3]; } if (k === 'KeyN') toast(toggleMute() ? 'Sound off' : 'Sound on');
});
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'KeyE') useHeld = false; }); addEventListener('blur', () => { keys.clear(); acting = useHeld = false; mouse.over = false; });
canvas.tabIndex = 0; canvas.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === canvas; if (locked) { noLock = 0; playing = true; canvas.classList.add('playing'); } else if (was && playing && !panelOpen()) release(); paintHint(); }); $('#say').addEventListener('focus', () => { playing = acting = false; paintHint(); }); $('#say').addEventListener('blur', () => paintHint());
const look = (dx: number, dy: number, k = .0026) => { k *= sens; lookedAt = performance.now(); yaw -= dx * k; pitch = Math.max(-1.1, Math.min(1.35, pitch + dy * k)); };
if (!touch) {
  canvas.addEventListener('mousedown', e => { canvas.focus(); mouse.over = true; if (!started || panelOpen()) return; const first = !playing; engage(); if (first) return; if (e.button === 0) { acting = true; act(true); } if (e.button === 2) { useHeld = true; use(); } });
  addEventListener('mouseup', e => { if (e.button === 0) acting = false; if (e.button === 2) useHeld = false; });
  addEventListener('mousemove', e => { if (!(e.buttons & 1)) acting = false; if (!(e.buttons & 2) && !keys.has('KeyE')) useHeld = false; mouse.x = e.clientX; mouse.y = e.clientY; const was = mouse.over; mouse.over = e.target === canvas; if (started && (locked || (playing && mouse.over && was)) && !panelOpen()) look(Math.max(-160, Math.min(160, e.movementX)), Math.max(-160, Math.min(160, e.movementY)), locked ? .0026 : .0042); });
  document.addEventListener('mouseleave', () => { mouse.over = false; });
  canvas.addEventListener('wheel', e => { e.preventDefault(); S.slot = (S.slot + (e.deltaY > 0 ? 1 : 8)) % 9; hud(); }, { passive: false });
} else {
  const T = new Map<number, { x: number; y: number }>(); canvas.addEventListener('pointerdown', e => T.set(e.pointerId, { x: e.clientX, y: e.clientY })); canvas.addEventListener('pointermove', e => { const t = T.get(e.pointerId); if (!t) return; look(e.clientX - t.x, e.clientY - t.y, .0065); t.x = e.clientX; t.y = e.clientY; }); for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, (e: any) => T.delete(e.pointerId));
  const st = $('#stick'), kn = $('#stick i'); const mv = (e: PointerEvent) => { const r = st.getBoundingClientRect(); let x = (e.clientX - r.left - 62) / 46, y = (e.clientY - r.top - 62) / 46; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; kn.style.transform = `translate(${x * 37}px,${y * 37}px)`; }; st.addEventListener('pointerdown', e => { st.setPointerCapture(e.pointerId); mv(e); }); st.addEventListener('pointermove', e => { if (st.hasPointerCapture(e.pointerId)) mv(e); }); for (const k of ['pointerup', 'pointercancel']) st.addEventListener(k, () => { stick.x = stick.y = 0; kn.style.transform = ''; });
  document.querySelectorAll<HTMLElement>('#btns button').forEach(b => { const a = b.dataset.a!; b.addEventListener('pointerdown', e => { e.preventDefault(); if (a === 'jump') keys.add('Space'); if (a === 'hit') { acting = true; act(true); } if (a === 'use') { useHeld = true; use(); } }); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(k, () => { keys.delete('Space'); if (a === 'hit') acting = false; if (a === 'use') useHeld = false; }); });
}
// ---------- picking: a ray from the camera, limited to what the character can reach
type Hit = { x: number; y: number; z: number; b: number; nx: number; ny: number; nz: number }; let aim: Hit | null = null, aimMob: number | null = null, mineAt: (Hit & { t: number }) | null = null; const ro = new THREE.Vector3(), rd = new THREE.Vector3();
function ray(max: number): Hit | null {
  let x = Math.floor(ro.x), y = Math.floor(ro.y), z = Math.floor(ro.z); const sx = Math.sign(rd.x) || 1, sy = Math.sign(rd.y) || 1, sz = Math.sign(rd.z) || 1, ix = Math.abs(1 / rd.x), iy = Math.abs(1 / rd.y), iz = Math.abs(1 / rd.z); let tx = (sx > 0 ? x + 1 - ro.x : ro.x - x) * ix, ty = (sy > 0 ? y + 1 - ro.y : ro.y - y) * iy, tz = (sz > 0 ? z + 1 - ro.z : ro.z - z) * iz, n = [0, 0, 0], t = 0;
  while (t < max) { const b = S.world.get(x, y, z); if (b && b !== ID.water && b !== ID.barrier && Math.hypot(x + .5 - S.pos.x, y + .5 - S.pos.y - 1, z + .5 - S.pos.z) <= S.cfg.reach - .3) return { x, y, z, b, nx: n[0], ny: n[1], nz: n[2] }; if (tx < ty && tx < tz) { x += sx; t = tx; tx += ix; n = [-sx, 0, 0]; } else if (ty < tz) { y += sy; t = ty; ty += iy; n = [0, -sy, 0]; } else { z += sz; t = tz; tz += iz; n = [0, 0, -sz]; } } return null;
}
const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.05, 1.05, 1.05)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .85 })); box.visible = false; scene.add(box);
const PROMPT = $('#prompt'), PROG = $('#prog'); const E = touch ? 'Use' : 'E';
function pick() {
  rd.set(0, 0, .5).unproject(cam).sub(cam.position).normalize(); ro.copy(cam.position).addScaledVector(rd, Math.max(0, cd - .5)); aim = ray(S.cfg.reach + 2); aimMob = null; let bd = 99;
  for (const [id, o] of mobs) { if (o.cur === 'Death_A') continue; const p = o.root.position, d = Math.hypot(p.x - S.pos.x, p.y - S.pos.y, p.z - S.pos.z); if (d > 3.9) continue; const a = Math.atan2(p.x - S.pos.x, p.z - S.pos.z) - (yaw + Math.PI); const off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (off < 1.1 && d < bd) { bd = d; aimMob = id; } }
  box.visible = !!aim && aimMob === null; let txt = ''; if (aimMob !== null) txt = ''; else if (aim) { box.position.set(aim.x + .5, aim.y + .5, aim.z + .5); if (aim.b === ID.bed || aim.b === ID.pbed) { const b = S.beds.get(`${aim.x},${aim.y},${aim.z}`), pl = plotAt(aim.x, aim.z), held = S.hot[S.slot]; if (b?.crop) { const C = CROPS[b.crop].name, left = b.ready ? Math.ceil((b.ready - S.now()) / 1000) : 0; txt = !b.water ? `${E}: water ${C}` : left > 0 ? `${C} ready in ${left}s` : `${E}: harvest ${C}`; } else txt = held?.endsWith('_seed') ? `${E}: plant ${itemName(held).replace(' seeds', '')}` : pl === null || S.plots.get(pl)?.owner === S.you.id ? 'Select seeds to plant here' : 'Out of seeds'; } else if (aim.b === ID.forge) txt = `${E}: open crafting`; else if (aim.b === ID.stall) txt = `${E}: open the market`; }
  if (!txt && aimMob === null) { const b = BUILDINGS.find(b => b.use && Math.hypot(b.x - S.pos.x, b.z - S.pos.z) < 8.5); if (b && !(aim && BY[S.hot[S.slot]]?.place && plotAt(aim.x, aim.z))) txt = `${E}: ${b.label}`; else { const d = ISLANDS.find(i => i.id && Math.hypot(dockOf(i).x - S.pos.x, dockOf(i).z - S.pos.z) < 7); if (d) txt = `${touch ? 'Open the map' : 'M'}: skyship and land map`; } }
  if (PROMPT.textContent !== txt) PROMPT.textContent = txt;
}
let lastUse = 0, lastHit = 0;
function use() {
  if (!started || panelOpen()) return; const n = performance.now(); if (n - lastUse < 170) return; lastUse = n; const a = aim, k = S.hot[S.slot];
  if (a && (a.b === ID.bed || a.b === ID.pbed)) { const key = `${a.x},${a.y},${a.z}`, b = S.beds.get(key); const crop = k?.endsWith('_seed') ? k.replace('_seed', '') : undefined; if (!b?.crop && !crop && BY[k]?.place !== true) { const s = S.hot.findIndex(h => h.endsWith('_seed') && S.you.inv[h]); if (s >= 0) { S.slot = s; hud(); } return toast('Seeds selected. Press again to plant.'); }
    if (b?.crop || crop) { me.once('Interact', .4, 2); if (b?.crop && !b.water) { sfx('water'); burst(a.x + .5, a.y + 1.5, a.z + .5, 0x5fb4ff, 12, 2); } else if (!b?.crop) sfx('place'); if (!b?.crop) { S.mark('plant'); if (a.b === ID.pbed && plotAt(a.x, a.z) !== null) S.mark('public'); } return S.send({ t: 'farm', x: a.x, y: a.y, z: a.z, crop, fert: k === 'fert' }); } }
  if (a && a.b === ID.forge) return show('bag'); if (a && a.b === ID.stall) return show('market'); if (k === 'bread') return S.send({ t: 'eat' });
  if (a && BY[k]?.place && plotAt(a.x + a.nx, a.z + a.nz) !== null) { const x = a.x + a.nx, y = a.y + a.ny, z = a.z + a.nz; if (!S.you.inv[k]) return toast('You are out of ' + itemName(k) + '.', true); me.once('Interact', .25, 2.4); if (allowed(x, z) && !S.world.get(x, y, z) && y < 60) { S.world.set(x, y, z, BY[k].id); blockChanged(x, y, z); sfx('place'); if (k === 'bed' || k === 'planks') S.mark('place'); } return S.send({ t: 'place', x, y, z, b: k }); }
  const b = BUILDINGS.find(b => b.use && Math.hypot(b.x - S.pos.x, b.z - S.pos.z) < 8.5); if (b) return show(b.use === 'craft' ? 'bag' : b.use!); if (BY[k]?.place) toast('You can only build on your own land.', true);
}
const allowed = (x: number, z: number) => { const p = plotAt(x, z), l = p === null ? null : S.plots.get(p); return !!l && l.active && (l.owner === S.you.id || l.friends.includes(S.you.name.toLowerCase())); };
function act(first = false) {
  if (!started || panelOpen()) return; const n = performance.now();
  if (aimMob !== null || !aim) { if (n - lastHit < 430) return; lastHit = n; S.pos.ry = yaw + Math.PI; me.once('1H_Melee_Attack_Chop', .36, 2.3); sfx('swing'); S.send({ t: 'swing' }); if (aimMob !== null) { const o = mobs.get(aimMob)!; S.pos.ry = Math.atan2(o.root.position.x - S.pos.x, o.root.position.z - S.pos.z); S.send({ t: 'attack', id: aimMob }); } mineAt = null; return; }
  if (!mineAt || mineAt.x !== aim.x || mineAt.y !== aim.y || mineAt.z !== aim.z) mineAt = { ...aim, t: 0 }; if (first) lastHit = n;
}
function mining(dt: number) {
  if (!acting || !mineAt || !aim || aimMob !== null) { PROG.style.opacity = '0'; if (acting) act(); else mineAt = null; return; } act(); const m = mineAt!; const def = BLOCKS[m.b]; if (def.hard >= 99) return; const need = def.hard / (S.you.dur > 0 ? TOOLS[S.you.tool].speed : .6) + .03; m.t += dt; S.pos.ry = Math.atan2(m.x + .5 - S.pos.x, m.z + .5 - S.pos.z); if (me.busy <= 0) { me.once('1H_Melee_Attack_Chop', .3, 2.6); sfx('dig'); burst(m.x + .5 + m.nx * .5, m.y + .5 + m.ny * .5, m.z + .5 + m.nz * .5, def.side, 3, 2); S.send({ t: 'swing' }); }
  PROG.style.opacity = '1'; ($('#prog i') as HTMLElement).style.width = Math.min(100, m.t / need * 100) + '%';
  if (m.t >= need) { const wild = islandAt(m.x, m.z)?.is.kind === 'wilds'; const ok = allowed(m.x, m.z) || (wild && m.y >= GROUND && !['grass', 'dirt', 'pbed', 'planks'].includes(def.key)); if (ok) { sfx('break'); burst(m.x + .5, m.y + .5, m.z + .5, def.top); } S.send({ t: 'break', x: m.x, y: m.y, z: m.z }); mineAt = null; }
}
// ---------- the selected slot shows in the character's hand
let sentHold = '';
function holding() { let k = S.hot[S.slot] || ''; if (k !== 'tool' && !S.you.inv[k]) k = ''; if (k === 'tool' && aimMob !== null) k = 'weapon'; me.hold(k, k === 'tool' ? S.you.tool : 0); if (k !== sentHold) { sentHold = k; S.send({ t: 'hold', k }); } }
// ---------- movement
const vel = new THREE.Vector3(); let grounded = false, inside = 0, still = 0, tipped = false, restX = 0, restZ = 0, sentAt = 0, stepT = 0, fallT = 0;
function move(dt: number) {
  const p = S.pos, w = S.world, c = S.cfg; let fx = stick.x, fz = stick.y; if (keys.has('KeyW') || keys.has('ArrowUp')) fz -= 1; if (keys.has('KeyS') || keys.has('ArrowDown')) fz += 1; if (keys.has('KeyA') ) fx -= 1; if (keys.has('KeyD') ) fx += 1; if (panelOpen()) fx = fz = 0; const l = Math.hypot(fx, fz); if (l > 1) { fx /= l; fz /= l; }
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(stick.x, stick.y) > .92; const sp = run ? c.run : c.walk; const wx = (fx * Math.cos(yaw) + fz * Math.sin(yaw)) * sp, wz = (-fx * Math.sin(yaw) + fz * Math.cos(yaw)) * sp; const k = 1 - Math.exp(-dt * (grounded ? 14 : 6)); vel.x += (wx - vel.x) * k; vel.z += (wz - vel.z) * k; vel.y = Math.max(-38, vel.y - c.gravity * dt); if (grounded && keys.has('Space') && !panelOpen()) { vel.y = c.jump; grounded = false; }
  const hit = (x: number, y: number, z: number) => w.boxHits(x, y + .01, z, .28, 1.6); const try1 = (ax: 'x' | 'z', d: number) => { if (!d) return; const o = p[ax]; p[ax] += d; if (hit(p.x, p.y, p.z)) { if (grounded && !hit(p.x, Math.floor(p.y + .01) + 1.01, p.z) && !hit(ax === 'x' ? o : p.x, p.y + 1, ax === 'z' ? o : p.z)) { p.y = Math.floor(p.y + .01) + 1.01; rise = .9; return; }
    const top = Math.floor(p.y) + 1.01, up = top - p.y; if (!grounded && l > .3 && vel.y < 3.5 && vel.y > -9 && up > .05 && up < .85 && !hit(p.x, top, p.z) && !hit(ax === 'x' ? o : p.x, top, ax === 'z' ? o : p.z)) { p.y = top; vel.y = 0; rise = up; /* grab a ledge while jumping */ grounded = true; return; } p[ax] = o; vel[ax] = 0; } };
  try1('x', vel.x * dt); try1('z', vel.z * dt); const dy = vel.y * dt; p.y += dy; const was = grounded; grounded = false; if (hit(p.x, p.y, p.z)) { if (dy < 0) { p.y = Math.floor(p.y + .01) + 1; let g = 0; while (hit(p.x, p.y, p.z) && g++ < 4) p.y += 1; grounded = true; if (!was && vel.y < -7) sfx('step'); } else p.y = Math.floor(p.y + 1.61) - 1.62; vel.y = 0; }
  if (hit(p.x, p.y, p.z)) { inside += dt; if (inside > .25) { inside = 0; outer: for (let r = 1; r <= 3; r++) for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) for (const u of [0, 1, 2]) { const x = Math.floor(p.x) + a * r + .5, z = Math.floor(p.z) + b * r + .5, y = Math.floor(p.y) + u; if (!hit(x, y, z)) { p.x = x; p.y = y; p.z = z; break outer; } } } } else inside = 0; // a block landed on you: step out of it
  if (l > .5 && Math.hypot(p.x - restX, p.z - restZ) < 1.1) { still += dt; if (still > 2.2 && !tipped) { tipped = true; toast(touch ? 'Stuck? Open Help and tap Get unstuck.' : 'Stuck? Press R to get free.'); } } else if (l > .5 || still === 0) { still = 0; tipped = false; restX = p.x; restZ = p.z; }
  const s = Math.hypot(vel.x, vel.z); if (l > .1 && !(mineAt && acting)) { const want = Math.atan2(vel.x, vel.z); const d = Math.atan2(Math.sin(want - p.ry), Math.cos(want - p.ry)); p.ry += d * (1 - Math.exp(-dt * 14)); }
  fallT = grounded ? 0 : fallT + dt; const a = fallT > .12 ? 'Jump_Idle' : s > .8 ? 'Running_A' : 'Idle'; me.play(a, a === 'Running_A' ? s / 6.2 : 1); if (grounded && s > 1 && (stepT -= dt * s) < 0) { stepT = 2.3; sfx('step'); }
  const n = performance.now(); if (n - sentAt > 90) { sentAt = n; S.send({ t: 'move', x: p.x, y: p.y, z: p.z, ry: p.ry, a, l: headYaw }); }
}
// the head follows the camera, and the body turns after it when you look far to the side or act
let headYaw = 0; const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
function facing(dt: number) {
  const p = S.pos, to = yaw + Math.PI, moving = Math.hypot(vel.x, vel.z) > .8; let d = wrap(to - p.ry); if (!moving && !(mineAt && acting) && Math.abs(d) > .85) { p.ry += (d - Math.sign(d) * .8) * (1 - Math.exp(-dt * 9)); d = wrap(to - p.ry); }
  headYaw = Math.abs(d) > 2.3 ? 0 : Math.max(-1.1, Math.min(1.1, d)); me.lookYaw = headYaw; me.lookPitch = Math.max(-.6, Math.min(.55, pitch - .3));
  const n = performance.now(); if (keys.has('ArrowLeft')) yaw += dt * 2.3 * sens; if (keys.has('ArrowRight')) yaw -= dt * 2.3 * sens;
  if (playing && !locked && mouse.over && !panelOpen()) { const e = Math.max(60, innerWidth * .13), v = Math.max(40, innerHeight * .1), x = mouse.x < e ? 1 - mouse.x / e : mouse.x > innerWidth - e ? -(1 - (innerWidth - mouse.x) / e) : 0, y = mouse.y < v ? -(1 - mouse.y / v) : mouse.y > innerHeight - v ? 1 - (innerHeight - mouse.y) / v : 0; if (x || y) { yaw += x * dt * 2.8 * sens; pitch = Math.max(-1.1, Math.min(1.35, pitch + y * dt * 1.1 * sens)); lookedAt = n; } }
  if (follow && moving && n - lookedAt > 1500 && !acting) { const m = wrap(Math.atan2(vel.x, vel.z) - to); if (Math.abs(m) < 2.2) yaw += Math.sin(m) * dt * .75; } // running turns the camera gently behind you
}
const soloT = 1200_000 * .27; let rise = 0, foot = 0; const camT = new THREE.Vector3(); let cd = 6.5;
function camera(dt: number) {
  rise *= Math.exp(-dt * 11); const p = S.pos; let want = 0; if (grounded) { for (const [a, b] of [[-.45, 0], [.45, 0], [0, -.45], [0, .45]]) want += Math.max(-1, Math.min(1, S.world.groundAt(p.x + a, p.z + b, p.y + 1.2) - p.y)) / 4; } foot += (want * .8 - foot) * (1 - Math.exp(-dt * 16)); me.set(p.x, p.y - rise + foot, p.z, p.ry); me.root.visible = cd > 1.3; const shoulder = touch ? .3 : .75; camT.set(p.x + Math.cos(yaw) * shoulder, p.y - rise + 1.85, p.z - Math.sin(yaw) * shoulder); const cp = Math.cos(pitch); rd.set(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp); let d = dist; for (let t = .3; t <= dist; t += .15) { const x = camT.x + rd.x * t, y = camT.y + rd.y * t, z = camT.z + rd.z * t; const b = S.world.get(Math.floor(x), Math.floor(y), Math.floor(z)); if (SOLID[b] && b !== ID.fence && b !== ID.glass) { d = t - .3; break; } } cd += (d - cd) * (d < cd ? 1 : 1 - Math.exp(-dt * 6)); cam.position.copy(camT).addScaledVector(rd, Math.max(.2, cd)); cam.lookAt(camT); cam.updateMatrixWorld();
}
// ---------- main loop
let last = performance.now(), started = false, ft = 16, slow = 0, quick = 0, since = 0, tick = 0; const arrow = new THREE.Mesh(new THREE.ConeGeometry(.28, .8, 4), new THREE.MeshLambertMaterial({ color: 0xff7a2f, emissive: 0x7a2f10 })); arrow.visible = false; scene.add(arrow);
function frame(t: number) {
  requestAnimationFrame(frame); const raw = (t - last) / 1000; const dt = Math.min(.05, Math.max(.001, raw)); last = t; if (!sky) return; step(dt, t); if (landShown()) return; R3.render(scene, cam); if (!started) doll?.draw(R3, $('#start').getBoundingClientRect());
  if (raw > .2 || !started || gfx !== 'auto' || document.visibilityState !== 'visible' || t - since < 5000) { slow = quick = 0; return; } // a paused or loading game says nothing about speed
  ft += (raw * 1000 - ft) * .05; if (ft > 25) { quick = 0; if ((slow += raw) > 3 && level > 0) { ceiling = level - 1; setLevel(ceiling); since = t; ft = 16; } } else { slow = 0; if (ft < 13 && level < ceiling) { if ((quick += raw) > 6) { setLevel(level + 1); since = t; quick = 0; } } else quick = 0; }
}
function step(dt: number, t: number) {
  wind.value = t / 1000; marks.update(t / 1000, sky.night);
  if (!started) { const a = t / 26000; cam.position.set(Math.sin(a) * 52, 50 + Math.sin(a * 2) * 4, Math.cos(a) * 52); cam.lookAt(0, 33, 0); if (innerWidth > 760) cam.setViewOffset(innerWidth, innerHeight, -innerWidth * .15, 0, innerWidth, innerHeight); doll?.update(dt); sky.update(1200_000 * .3, dt, cam.position); drawPuffs(dt); drawLabels(); stream(6); return; }
  move(dt); facing(dt); camera(dt); if (!panelOpen()) { pick(); mining(dt); if (useHeld) use(); } else box.visible = false; stream(5); borders(); holding(); me.update(dt, false); for (const o of others.values()) o.update(dt); for (const o of mobs.values()) o.update(dt); drawCrops(t / 1000); drawPuffs(dt); v3.set(S.pos.x, S.pos.y, S.pos.z); sky.update(S.solo ? soloT + performance.now() : S.now(), dt, v3); setNight(sky.night); drawLabels();
  arrow.visible = goal !== null; if (goal !== null) { const r = plotRect(goal); const isl = ISLANDS[plotIsland(goal)], cur = islandAt(Math.floor(S.pos.x), Math.floor(S.pos.z))?.is; let gx = r.x + 8, gz = r.z + 8; if (cur?.id !== isl.id) { const d = dockOf(isl); gx = d.x; gz = d.z; } const dx = gx - S.pos.x, dz = gz - S.pos.z; if (cur?.id === isl.id && Math.hypot(dx, dz) < 6) { goal = null; borders(true); toast('You are here.'); } arrow.position.set(S.pos.x, S.pos.y + 2.9, S.pos.z); arrow.rotation.set(Math.PI / 2, 0, 0); arrow.quaternion.setFromUnitVectors(v3.set(0, 1, 0), s3.set(dx, 0, dz).normalize()); }
  if (++tick % 15 === 0) { const h = Math.floor(sky.t * 24), m = Math.floor(sky.t * 24 * 60) % 60; $('#clock').textContent = `${h}:${String(m).padStart(2, '0')}${S.solo ? '' : `, ${crowd} online`}`; const pl = plotAt(S.pos.x, S.pos.z), l = pl === null ? null : S.plots.get(pl), is = islandAt(Math.floor(S.pos.x), Math.floor(S.pos.z))?.is; $('#place').textContent = pl !== null ? (l ? (l.owner === S.you.id ? 'Your land' : l.name + '’s land') : `Open ${S.cfg.tiers[tierOf(pl)].name} plot`) : is ? (is.kind === 'wilds' && isDeep(S.pos.x, S.pos.z) ? 'Deep Wilds' : is.name) : 'Skybridge'; if (panelOpen() === 'orders' && tick % 60 === 0) refresh(); }
}
// buildings and small things that are not blocks
function furnish(sc: THREE.Scene) {
  for (const b of BUILDINGS) { const o = prop(b.m, b.s); o.position.set(b.x, GROUND, b.z); o.rotation.y = b.r; sc.add(o); }
  for (const [m, x, z, s, r] of PROPS) { const o = prop(m, s); o.position.set(x, GROUND, z); o.rotation.y = r; sc.add(o); }
}
// the land map's pictures. Made the first time the map opens
function aerialView() {
  if (!aerial) { aerial = new Aerial({ R: R3, ground: mGround, built: mSolid, clear: mClear, chunk: askChunk, small: touch, far: () => far, farAll: () => { const r = farU.r.value; farU.r.value = -1; return () => { farU.r.value = r; }; } }); furnish(aerial.sc); new Landmarks(aerial.sc, () => S.world.open, true).update(3, 0); for (const m of ['cloud_big', 'cloud_small']) { const o = prop(m, 16); o.traverse((x: any) => { if (x.isMesh) { x.material = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x9fd6f5, emissiveIntensity: .35 }); x.castShadow = x.receiveShadow = false; } }); aerial.cloud.push(aerial.sprite(o, 12)); } }
  const now = [...S.world.open].join() + '/' + S.world.edits.size + '/' + [...S.world.edits.values()].reduce((n, e) => n + e.size, 0); if (S.world !== aerialFor) { if (aerialOf && aerialOf !== now) aerial.reset(); aerialFor = S.world; } aerialOf = now; return aerial;
}
let aerialFor: World | null = null;
// ---------- boot
initUI(S);
const nameI = $('#name') as HTMLInputElement, play = $('#play') as HTMLButtonElement; nameI.value = store.get('skyclaim.name') || ''; skin = +(store.get('skyclaim.skin') || 0) || 0; if (!validSkin(skin)) skin = 0; let doll: ReturnType<typeof turntable> | null = null;
const SERVER: string = (() => { const at = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`, q = new URLSearchParams(location.search).get('server'); return __SINGLE__ ? '' : q && location.hostname === 'localhost' ? q : __SERVER__ === 'same' ? at : __SERVER__.startsWith('/') ? at + __SERVER__ : __SERVER__; })();
const NEED = __WALLET__; if (NEED) listen(); $('#onl').hidden = !SERVER || NEED; $('#ca b').textContent = TOKEN.symbol; $('#ca code').textContent = TOKEN.address.slice(0, 6) + '…' + TOKEN.address.slice(-6); ($('#ca a') as HTMLAnchorElement).href = 'https://pump.fun/coin/' + TOKEN.address; $('#ca button').onclick = async () => { const b = $('#ca button'); try { await navigator.clipboard.writeText(TOKEN.address); b.textContent = 'Copied'; } catch { $('#ca code').textContent = TOKEN.address; b.textContent = 'Select it'; } setTimeout(() => { b.textContent = 'Copy'; }, 1600); };
$('#mode').textContent = NEED ? (store.get('skyclaim.wallet') ? `Wallet ${store.get('skyclaim.wallet')!.slice(0, 4)}…${store.get('skyclaim.wallet')!.slice(-4)}. ${SERVER ? 'Everyone shares one world.' : 'Your world is saved in this browser.'}` : SERVER ? 'Your wallet is your account. Signing in is free and moves no funds.' : 'Your wallet is your account. Connecting is free and moves no funds.') : SERVER ? 'Online, everyone shares one world. Solo is saved in this browser.' : 'Solo play, saved in this browser.';
function enter(isSolo: boolean, extra: any = {}) {
  const name = nameI.value.trim().slice(0, 16) || 'Player' + Math.floor(Math.random() * 900 + 100); store.set('skyclaim.name', name); startAudio(); S.solo = isSolo; const buttons = document.querySelectorAll<HTMLButtonElement>('#start button.big,#onl button'); buttons.forEach(b => { b.disabled = true; }); if (!isSolo) $('#mode').textContent = 'Joining the online world…'; else engage();
  const first = (m: any) => { on(m); if (m.t === 'init' && joining) store.set('skyclaim.wallet', joining); if (m.t === 'init' && !started) begin(); };
  net = isSolo ? solo(name, skin, first) : online(SERVER, { name, skin, ...extra }, first, why => { release(); close(); started = false; net = null; $('#hud').hidden = true; $('#title').hidden = false; buttons.forEach(b => { b.disabled = false; }); $('#mode').textContent = why; });
}
function begin() {
  try { S.did = JSON.parse(store.get('skyclaim.did') || '{}'); const h = JSON.parse(store.get('skyclaim.hot') || 'null'); if (h?.length === 9) S.hot = h; } catch { /* defaults */ }
  sentHold = '?'; me?.dispose(); me = new Actor(skin); scene.add(me.root); cam.clearViewOffset(); buildFar(); S.plots.forEach((_, k) => flag(k)); stream(400); started = true; since = performance.now(); borders(true); $('#title').hidden = true; $('#hud').hidden = false; startBar(); hud(); canvas.focus(); yaw = 0; pitch = .32; engage();
}
$('#seemap').onclick = async () => { if (NEED && !SERVER) soloFor(store.get('skyclaim.wallet') || ''); const d = SERVER ? await peekOnline(SERVER).catch(() => null) : peekSolo(); if (SERVER && !d) toast('Could not load the live map.', true); if (d) { S.world = new World(d.open); shareWorld(); S.plots = new Map(d.plots.map((l: any) => [l.id, l])); } openLand(); };
$('#start').onsubmit = e => { e.preventDefault(); if (play.disabled) return; if (NEED) walletPlay(); else enter(!SERVER); }; $('#playsolo').onclick = () => enter(true); $('#hint').onclick = () => { canvas.focus(); engage(); };
// where a wallet is required, the wallet is the account: connect, sign one free message, play
let joining = ''; // remembered only once the server has let this wallet in
async function walletPlay() {
  const say = (m: string) => { $('#mode').textContent = m; }, w = await choose(touch, store.get('skyclaim.walletName')); if (!w) return; play.disabled = true; say(`Check ${w.name} to connect…`);
  try {
    const last = store.get('skyclaim.wallet'), address = await (last ? w.connect(true).catch(() => w.connect()) : w.connect()); let proof: any; if (!SERVER) soloFor(address); else if (last !== address || !store.get('skyclaim.token')) { say(`Sign the free message in ${w.name}. It moves no funds.`); proof = await signIn(w, address, SERVER); }
    store.set('skyclaim.walletName', w.name); w.onChange(a => { if (a && a !== address && net) { net.close(); store.del('skyclaim.wallet'); location.reload(); } }); play.disabled = false; joining = address; enter(!SERVER, proof ? { proof } : {});
  } catch (e: any) { play.disabled = false; say(/reject|denied|cancel|declin/i.test(e?.message || '') ? 'You cancelled in your wallet. Press the button to try again.' : e?.message || 'The wallet did not connect.'); }
}
(async () => {
  let n = 0; await loadModels(() => { play.textContent = `Loading the world… ${Math.round(++n / 8 * 90)}%`; }); sky = new Sky(scene, L().shadow); sky.shadows(L().shadow, L().half); photograph(R3); doll = turntable(skin); looksPicker($('#skins'), R3, () => skin, n => { S.setSkin(n); doll!.show(n); }); marks = new Landmarks(scene, () => S.world.open, touch); hire(); shareWorld(); buildFar();
  furnish(scene); for (const b of BUILDINGS) if (b.label) { const v = new THREE.Vector3(b.x, GROUND + b.h + 3.2, b.z); label(b.label, 't', () => v, 70); }
  for (const i of ISLANDS) if (i.id) { const d = dockOf(i); const v = new THREE.Vector3(i.x, 58, i.z); label(i.name, 't', () => { if (!started || Math.hypot(S.pos.x - i.x, S.pos.z - i.z) < 125) return v.setY(-500); const t = i.name + (S.world.open.has(i.id) ? '' : ' (locked)'); return v.setY(58); void t; }, 420); for (const s of [-1, 1]) { const f = prop('flag_blue', 14); const h = i.side[0] === 'x'; f.position.set(d.x + (h ? 0 : s * 4), GROUND, d.z + (h ? s * 4 : 0)); scene.add(f); } }
  play.textContent = 'Drawing the islands…'; await readyTo(Math.min(5, L().view)); play.disabled = false; document.querySelectorAll<HTMLButtonElement>('#onl button').forEach(b => { b.disabled = false; }); play.textContent = NEED ? (store.get('skyclaim.wallet') ? 'Play' : 'Connect wallet to play') : SERVER ? 'Play online' : 'Play solo'; requestAnimationFrame(frame);
})().catch(e => { play.textContent = 'Could not load'; $('#mode').textContent = 'This browser could not start the game: ' + (e?.message || e); });
if (import.meta.env.DEV || __SINGLE__ || location.hostname === 'localhost') (window as any).__S = { S, step: (n: number, dt = 1 / 30) => { for (let i = 0; i < n; i++) step(dt, last += dt * 1000); R3.render(scene, cam); }, look: (y: number, p: number) => { yaw = y; pitch = p; }, keys, aim: () => aim, st: () => ({ yaw, pitch, locked, playing, acting, headYaw, grounded, noLock }), me: () => me, others, net: () => net, mobs, info: R3.info, on, move, level: (n: number) => setLevel(n), full: () => [full, crew.length, near.size, R3.getPixelRatio()], ready: readyTo };
