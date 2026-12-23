// The land map: every island and all 500 plots on one grid you can drag, zoom, search and buy from.
import { ISLANDS, BUILDINGS, plotAt, plotRect, plotIsland, plotName, tierOf, dockOf, type Tier } from '../../shared/world.ts';
import { CROPS } from '../../shared/config.ts';
import { $, el, close, icon } from './ui.ts'; import { S } from './main.ts'; import { sfx } from './audio.ts'; import type { Aerial } from './aerial.ts';
const R = 376; const TC: Record<Tier, string> = { dock: '#ffc531', inner: '#ffffff', rim: '#7fd0ff' }; const TIERS: Tier[] = ['dock', 'inner', 'rim']; const hx = (n: number) => '#' + n.toString(16).padStart(6, '0');
let shown = false, cv: HTMLCanvasElement, g: CanvasRenderingContext2D, side: HTMLElement, tip: HTMLElement, ro: ResizeObserver | null = null;
let k = 1, ox = 0, oy = 0, sel = 0, hov = 0, raf = 0, q = ''; const show: Record<string, boolean> = { dock: true, inner: true, rim: true }; let who: 'all' | 'open' | 'owned' | 'mine' = 'all';
const playing = () => !!S.you && $('#title').hidden; const isMine = (p: number) => !!S.you && S.plots.get(p)?.owner === S.you.id; const isOpen = (p: number) => S.world.open.has(plotIsland(p));
const money = (t: Tier) => S.claimMode === 'token' ? '$' + S.cfg.tiers[t].usd : S.cfg.tiers[t].testGold.toLocaleString() + ' Gold';
function match(p: number) { const l = S.plots.get(p); if (!show[tierOf(p)]) return false; if (who === 'open' && (l || !isOpen(p))) return false; if (who === 'owned' && !l) return false; if (who === 'mine' && !isMine(p)) return false; if (q && !plotName(p).toLowerCase().includes(q) && !plotName(p).toLowerCase().split(' ')[1].startsWith(q) && !l?.name.toLowerCase().includes(q)) return false; return true; }
const all = Array.from({ length: 500 }, (_, i) => i + 100);

// ---------- the world itself, photographed from above by aerial.ts
let air: Aerial | null = null; export const landShown = () => shown;
export function landBlock() { if (shown) { aim(); void air?.work(); } }
const d16 = (n: number) => Math.min(2, Math.max(1, n)); const pics = new Map<string, HTMLImageElement>(); const img = (src: string) => { let i = pics.get(src); if (!i && src) { i = new Image(); i.onload = draw; i.src = src; pics.set(src, i); } return i?.complete && i.naturalWidth ? i : null; };
function aim() { if (!air || !cv.clientWidth) return; air.want = { x: -ox, z: -oy, w: cv.clientWidth / k, h: cv.clientHeight / k, k: k * d16(devicePixelRatio) }; void air.work(); }
const CLOUDS = Array.from({ length: 34 }, (_, i) => { const a = i * 2.399, r = 60 + Math.sqrt(i / 34) * 560; return { x: Math.cos(a) * r, z: Math.sin(a) * r * .85, s: 46 + (i * 37) % 60, n: i % 2, d: .8 + (i % 4) * .05 }; });

// ---------- drawing
const sx = (x: number) => (x + ox) * k, sy = (z: number) => (z + oy) * k; const INK = '#1f2f57';
function draw() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (shown) paint(); }); }
const font = (px: number, w = 600, f = '"Fredoka Variable"') => `${w} ${px}px ${f},sans-serif`;
function fit(t: string, max: number) { if (g.measureText(t).width <= max) return t; while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; }
function rr(x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); }
// a rounded tag. x, y = its middle
function tag(t: string, x: number, y: number, px: number, o: { bg?: string; col?: string; f?: string; sub?: string; subCol?: string; pic?: string; shadow?: boolean; w?: number } = {}) {
  g.font = o.f || font(px); const tw = g.measureText(t).width, sp = Math.max(12, px * .72); let sw = 0; if (o.sub) { g.font = font(sp); sw = g.measureText(o.sub).width; } const p = o.pic ? img(o.pic) : null, ps = px * (o.sub ? 1.9 : 1.4), pad = px * .62, w = Math.max(tw, sw) + pad * 2 + (o.pic ? ps + px * .2 : 0), h = o.sub ? px * 1.18 + sp * 1.18 + px * .5 : px * 1.62; const X = x - w / 2, Y = y - h / 2;
  g.save(); if (o.shadow !== false) { g.shadowColor = 'rgba(31,47,87,.28)'; g.shadowBlur = 9; g.shadowOffsetY = 3; } g.fillStyle = o.bg || '#f4fbf9'; rr(X, Y, w, h, h / 2); g.fill(); g.restore(); if (p) g.drawImage(p, X + pad * .6, y - ps / 2, ps, ps); const tx = X + (o.pic ? ps + px * .2 + pad * .6 + (w - ps - px * .2 - pad * .6 - pad) / 2 : w / 2);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = o.col || INK; g.font = o.f || font(px); g.fillText(t, tx, o.sub ? Y + px * .25 + px * .62 : y + px * .04); if (o.sub) { g.font = font(sp); g.fillStyle = o.subCol || '#566488'; g.fillText(o.sub, tx, Y + h - px * .25 - sp * .6); } return { w, h };
}
function paint() {
  const d = d16(devicePixelRatio), w = cv.clientWidth, h = cv.clientHeight; if (!w) return; if (cv.width !== Math.round(w * d)) cv.width = Math.round(w * d); if (cv.height !== Math.round(h * d)) cv.height = Math.round(h * d); g.setTransform(d, 0, 0, d, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#6fc3f0'); sky.addColorStop(1, '#b9e8fa'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  if (air?.cloud.length) for (const c of CLOUDS) { const X = w / 2 + (sx(c.x) - w / 2) * c.d, Y = h / 2 + (sy(c.z) - h / 2) * c.d, q = c.s * k * c.d; if (X + q < 0 || X - q > w || Y + q < 0 || Y - q > h) continue; g.globalAlpha = .62 + (c.d - .8) * 1.4; g.drawImage(air.cloud[c.n], X - q / 2, Y - q / 2, q, q); } g.globalAlpha = 1;
  for (const i of ISLANDS) { const q = i.half * k * .98, X = sx(i.x), Y = sy(i.z) + 15 * k; if (X + q < 0 || X - q > w || Y - q > h || Y + q < 0) continue; g.save(); g.shadowColor = 'rgba(24,62,120,.42)'; g.shadowBlur = 26 * Math.min(3, k); g.fillStyle = 'rgba(40,86,140,.35)'; rr(X - q, Y - q, q * 2, q * 2, i.id ? q * .3 : q); g.fill(); g.restore(); }
  // the skyship routes to islands that are not open yet
  for (const i of ISLANDS) if (i.kind === 'land' && !S.world.open.has(i.id)) { const o = dockOf(i), a = Math.hypot(o.x, o.z); g.setLineDash([1, Math.max(8, k * 5)]); g.lineCap = 'round'; g.strokeStyle = '#ffffffd9'; g.lineWidth = Math.max(3, k * 1.1); g.beginPath(); g.moveTo(sx(o.x / a * 47), sy(o.z / a * 47)); g.lineTo(sx(o.x), sy(o.z)); g.stroke(); g.setLineDash([]); g.lineCap = 'butt'; }
  air?.paint(g, -ox, -oy, k, w, h); plots(w, h); names(w); people();
}
function plots(w: number, h: number) {
  const s = 16 * k, near = Math.max(0, Math.min(1, (s - 34) / 60)), r = Math.min(9, s * .13), pad = Math.max(.5, s * .02), filtering = who !== 'all' || !!q || !show.dock || !show.inner || !show.rim;
  for (const p of all) {
    const c = plotRect(p), x = sx(c.x) + pad, y = sy(c.z) + pad, z = s - pad * 2; if (x > w || y > h || x + s < 0 || y + s < 0) continue; const l = S.plots.get(p), t = tierOf(p), on = match(p), op = isOpen(p), mine = isMine(p);
    if (filtering && !on) { g.fillStyle = 'rgba(31,47,87,.34)'; rr(x, y, z, z, r); g.fill(); continue; }
    if (l) { const col = hx(l.color); g.globalAlpha = mine ? .75 - near * .7 : .9 - near * .52; g.fillStyle = col; rr(x, y, z, z, r); g.fill(); g.globalAlpha = 1; g.lineWidth = Math.max(1.6, Math.min(5, s * .045)); g.strokeStyle = near > .4 ? col : '#fff'; rr(x + g.lineWidth / 2, y + g.lineWidth / 2, z - g.lineWidth, z - g.lineWidth, r); g.stroke(); if (mine) { g.strokeStyle = '#ffd34d'; g.lineWidth = Math.max(2.2, Math.min(6, s * .06)); rr(x, y, z, z, r); g.stroke(); } }
    else if (op) { g.globalAlpha = .42 - near * .3; g.fillStyle = TC[t]; rr(x, y, z, z, r); g.fill(); g.globalAlpha = .95; g.strokeStyle = TC[t]; g.lineWidth = Math.max(1.2, Math.min(3.5, s * .035)); rr(x + g.lineWidth / 2, y + g.lineWidth / 2, z - g.lineWidth, z - g.lineWidth, r); g.stroke(); g.globalAlpha = 1; }
    else { g.strokeStyle = `rgba(255,255,255,${.1 + near * .3})`; g.lineWidth = 1; rr(x + .5, y + .5, z - 1, z - 1, r); g.stroke(); }
    if (s > 46) { const code = plotName(p).split(' ')[1], f = Math.max(12, Math.min(17, s * .13)); g.font = font(f, 700); const cw = g.measureText(code).width + f * .9, m = Math.max(3, s * .05); g.fillStyle = l ? hx(l.color) : '#f4fbf9ee'; if (l) { g.fillStyle = '#f4fbf9ee'; } rr(x + m, y + m, cw, f * 1.45, f * .5); g.fill(); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(code, x + m + cw / 2, y + m + f * .76);
      if (s > 82) { const F = Math.max(12, Math.min(16, s * .12)); g.font = font(F); const full = l ? (mine ? 'You' : l.name) : op ? money(t) : 'Opens later', room = z - F * 1.9, T = !l && op && g.measureText(full).width > room ? full.replace(' Gold', '') : fit(full, room); tag(T, x + z / 2, y + z - F * 1.25, F, { bg: mine ? '#ffd34d' : l ? hx(l.color) : op ? '#0c7f72' : '#f4fbf9d9', col: mine ? INK : l ? ink(l.color) : op ? '#fff' : '#566488', shadow: false }); } }
  }
  for (const [p, col, lw] of [[hov, '#ffffff', 3], [sel, '#ff6f59', 4]] as const) if (p) { const c = plotRect(p); g.save(); g.shadowColor = 'rgba(31,47,87,.55)'; g.shadowBlur = 8; g.strokeStyle = col; g.lineWidth = lw; rr(sx(c.x) - 1, sy(c.z) - 1, s + 2, s + 2, r + 2); g.stroke(); g.restore(); }
}
const ink = (n: number) => ((n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11) > 150 ? INK : '#ffffff';
function names(w: number) {
  const F = Math.max(14, Math.min(24, 11 + k * 5)), D = '"Titan One"'; const place = (x: number, half: number) => Math.min(Math.max(sx(x), Math.min(w / 2, 100)), w - 100) * +(half > 0);
  for (const i of ISLANDS) { const y = i.id ? Math.max(sy(i.z - i.half) - F * .7, Math.min(sy(i.z), 28)) : sy(i.z - i.half) - F * .7; if (y > sy(i.z + i.half) || sx(i.x + i.half) < 0 || sx(i.x - i.half) > w || sy(i.z + i.half) < 0) continue; const x = place(i.x, i.half); const stuck = sy(i.z - i.half) < 0, f = stuck ? Math.min(F, 17) : F; if (i.kind === 'land') { const n = all.filter(p => plotIsland(p) === i.id && !S.plots.has(p)).length, op = S.world.open.has(i.id); tag(i.name, x, y, f, { f: font(f, 400, D), sub: op ? `${n} open` : 'Opens later', subCol: op ? '#0c7f72' : '#566488', pic: icon(i.crop!) }); } else tag(i.name, x, y, f, { f: font(f, 400, D) }); }
  if (k > 2) { const a = ISLANDS[6], n = { bg: '#1f2f57d9', col: '#fff', shadow: false }; tag('Free farm beds', sx(a.x - 27), sy(a.z + 62), 14, n); tag('Deep Wilds: skeletons', sx(a.x), sy(a.z - 45), 15, { ...n, bg: '#b52c18e6' }); tag('Trees and stone', sx(a.x + 30), sy(a.z + 35), 14, n); for (const i of ISLANDS) if (i.id) { const o = dockOf(i); tag('Dock', sx(o.x), sy(o.z), 14, n); } }
  if (k > 2.6) { for (const b of BUILDINGS) if (b.label) tag(b.label, sx(b.x), sy(b.z) - 7 * k, 15); tag('Free farm beds', sx(11), sy(35), 14, { bg: '#1f2f57d9', col: '#fff', shadow: false }); }
}
// a round portrait on a pin, turned the way you face
function pin(x: number, y: number, face: string, r: number, ring: string, turn?: number) {
  g.save(); g.shadowColor = 'rgba(31,47,87,.45)'; g.shadowBlur = 8; g.shadowOffsetY = 2; if (turn !== undefined) { g.save(); g.translate(x, y); g.rotate(-turn); g.fillStyle = ring; g.beginPath(); g.moveTo(-r * .62, r * .82); g.lineTo(0, r * 1.62); g.lineTo(r * .62, r * .82); g.closePath(); g.fill(); g.restore(); } g.fillStyle = ring; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.restore(); g.fillStyle = '#e6f5f7'; g.beginPath(); g.arc(x, y, r * .84, 0, 7); g.fill(); const i = img(face); if (i) { g.save(); g.beginPath(); g.arc(x, y, r * .84, 0, 7); g.clip(); g.drawImage(i, x - r * .9, y - r * .9, r * 1.8, r * 1.8); g.restore(); }
}
function people() { if (!playing()) return; for (const m of S.mates()) pin(sx(m.x), sy(m.z), S.face(m.skin), 13, '#ffffff'); const x = sx(S.pos.x), y = sy(S.pos.z); pin(x, y, S.face(S.skin), k < 1.8 ? 16 : 21, '#ff6f59', S.pos.ry); }
// ---------- camera
function clamp() { const w = cv.clientWidth, h = cv.clientHeight; ox = Math.min(R + w / k / 2, Math.max(-R + w / k / 2 - w / k + w / k / 2, ox)); oy = Math.min(R + h / k / 2, Math.max(-R + h / k / 2 - h / k + h / k / 2, oy)); }
const minK = () => Math.min(cv.clientWidth / 762, cv.clientHeight / 706);
function zoom(f: number, x = cv.clientWidth / 2, y = cv.clientHeight / 2) { const n = Math.max(minK(), Math.min(20, k * f)); ox += x / n - x / k; oy += y / n - y / k; k = n; clamp(); aim(); draw(); }
function look(x: number, z: number, nk: number) { tip.hidden = true; hov = 0; k = Math.max(minK(), Math.min(16, nk)); ox = cv.clientWidth / 2 / k - x; oy = cv.clientHeight / 2 / k - z; clamp(); aim(); draw(); }
const whole = () => look(0, -4, minK()); const goIsland = (i: number) => look(ISLANDS[i].x, ISLANDS[i].z - 6, Math.min(cv.clientWidth / (ISLANDS[i].half * 2.1), cv.clientHeight / (ISLANDS[i].half * 2.35)));
function pickPlot(p: number, move = false) { sel = p; sfx('click'); if (move) { const r = plotRect(p); look(r.x + 8, r.z + 8, Math.max(k, 4.4)); } sideUI(); draw(); }

// ---------- side panel
// small live pictures in the panel, cut from the same aerial tiles
type Shot = { c: HTMLCanvasElement; x: number; z: number; w: number }; let shots: Shot[] = []; function photo(x: number, z: number, w: number, W: number, H: number, cls: string) { const c = el('canvas', { cls }) as HTMLCanvasElement; c.width = W * 2; c.height = H * 2; shots.push({ c, x, z, w }); return c; }
function photos() { shots = shots.filter(s => s.c.isConnected); for (const s of shots) { const G = s.c.getContext('2d')!, W = s.c.width, H = s.c.height, z = W / s.w; G.setTransform(1, 0, 0, 1, 0, 0); G.fillStyle = '#9ad8f5'; G.fillRect(0, 0, W, H); air?.paint(G, s.x - s.w / 2, s.z - s.w * H / W / 2, z, W, H); } }
const st = (a: string, b: string | Node) => el('div', { cls: 'stat' }, el('span', {}, a), el('b', {}, b));
function sideUI() {
  if (!shown || (side.contains(document.activeElement) && document.activeElement instanceof HTMLInputElement)) return; const y = side.scrollTop; const kids: any[] = []; const free = all.filter(p => isOpen(p) && !S.plots.has(p));
  if (sel) {
    const l = S.plots.get(sel), t = tierOf(sel), T = S.cfg.tiers[t], i = ISLANDS[plotIsland(sel)], op = isOpen(sel), here = playing() && plotAt(S.pos.x, S.pos.z) === sel, r = plotRect(sel), dk = dockOf(i), token = S.claimMode === 'token'; const crop = CROPS[i.crop!];
    kids.push(el('button', { cls: 'back', onclick: () => { sel = 0; sideUI(); draw(); } }, '‹ All land'), photo(r.x + 8, r.z + 7, 34, 320, 170, 'shot'), el('h2', {}, plotName(sel)), el('p', { cls: 'pill' + (l ? ' own' : op ? ' ok' : '') }, l ? (isMine(sel) ? 'This is yours' : 'Owned by ' + l.name) : op ? 'Open to claim' : 'Opens later'));
    if (!l) kids.push(el('div', { cls: 'price' }, token ? '$' + T.usd : T.testGold.toLocaleString(), el('small', {}, token ? ' paid in tokens' : ' test Gold')));
    if (!l && op) { const need = T.testGold - (S.you?.gold || 0), can = token || need <= 0; kids.push(!playing() ? el('button', { cls: 'go wide', onclick: closeLand }, 'Start playing to claim it') : el('button', { cls: 'go wide', disabled: !can, onclick: () => token ? S.buyLand(sel) : S.send({ t: 'claim', plot: sel }) }, token ? 'Buy with wallet' : can ? 'Claim this plot' : `You need ${need.toLocaleString()} more Gold`)); }
    if (!l && !op) kids.push(el('p', {}, `${i.name} opens when ${Math.round(S.cfg.openNextAt * 100)}% of the open land is claimed and paid up.`));
    if (playing() && op) kids.push(el('div', { cls: 'line' }, here ? null : el('button', { onclick: () => { S.guide(sel); close(); } }, 'Guide me there'), el('button', { onclick: () => { S.send({ t: 'travel', to: i.id }); close(); } }, 'Skyship to ' + i.name)));
    kids.push(st('Area', T.name), st('Size', '16 × 16 blocks'), st('Grows', el('span', {}, el('img', { src: icon(i.crop!), alt: '', cls: 'mini' }), i.crop === 'wheat' ? 'Sunwheat' : `${crop.name}, Sunwheat`)), st('Public farm beds', 'Up to ' + T.publicBeds), st('Private farm beds', 'Up to ' + S.cfg.privateBeds), st('Weekly upkeep', T.upkeep + ' Gold'), st('Walk from the dock', `${Math.round(Math.hypot(r.x + 8 - dk.x, r.z + 8 - dk.z))} blocks`));
    if (l && l.paid && isMine(sel)) { const fr = el('input', { id: 'friend', placeholder: 'Player name', maxlength: 16 }) as HTMLInputElement, fee = el('input', { id: 'fee', type: 'number', min: 0, max: S.cfg.maxForgeFee, value: l.fee, 'aria-label': 'Forge fee in Gold' }) as HTMLInputElement;
      kids.push(st('Upkeep paid until', new Date(l.paid).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + (l.active ? '' : ' (overdue)')), el('button', { cls: 'go wide', onclick: () => S.send({ t: 'upkeep', plot: sel, weeks: 1 }) }, `Pay 1 week (${T.upkeep} Gold)`), el('h3', {}, 'Friends who can build'), el('p', {}, l.friends.join(', ') || 'Only you.'), el('div', { cls: 'line' }, fr, el('button', { onclick: () => { S.send({ t: 'friend', plot: sel, name: fr.value }); fr.blur(); } }, 'Add or remove')), el('h3', {}, 'Forge fee in Gold'), el('div', { cls: 'line' }, fee, el('button', { onclick: () => { S.send({ t: 'fee', plot: sel, fee: +fee.value }); fee.blur(); } }, 'Save')));
      const rel = el('button', { cls: 'warn' }, 'Give up this plot'); let sure = false; rel.onclick = () => { if (sure) S.send({ t: 'release', plot: sel }); else { sure = true; rel.textContent = 'Tap again. Blocks return to your bag'; } }; kids.push(el('div', { cls: 'line' }, rel)); }
  } else {
    const mine = all.filter(isMine); kids.push(el('h2', {}, 'Land'), el('p', {}, `${free.length} plots are open to claim now. Tap any square to see it.`)); if (mine.length) kids.push(el('h3', {}, 'Your land'), el('div', { cls: 'chips' }, ...mine.map(p => el('button', { onclick: () => pickPlot(p, true) }, plotName(p)))));
    kids.push(el('h3', {}, 'Prices')); for (const t of TIERS) { const n = free.filter(p => tierOf(p) === t); kids.push(el('div', { cls: 'tier' }, el('i', { style: `background:${TC[t]}` }), el('div', {}, S.cfg.tiers[t].name, el('small', {}, `${n.length} open`)), el('b', {}, money(t)), el('button', { disabled: !n.length, onclick: () => pickPlot(n[0], true) }, 'Find'))); }
    kids.push(el('h3', {}, 'Islands')); for (const i of ISLANDS) if (i.kind === 'land') { const o = S.world.open.has(i.id), n = all.filter(p => plotIsland(p) === i.id && S.plots.has(p)).length; kids.push(el('button', { cls: 'isle', onclick: () => goIsland(i.id) }, photo(i.x, i.z, i.half * 1.5, 54, 54, 'thumb'), el('span', {}, i.name, el('small', {}, o ? `${n} of 100 claimed` : 'Opens later')), el('span', { cls: 'meter' }, el('i', { style: `width:${n}%` })))); } else kids.push(el('button', { cls: 'isle two', onclick: () => goIsland(i.id) }, photo(i.x, i.z, i.half * 1.5, 54, 54, 'thumb'), el('span', {}, i.name, el('small', {}, i.blurb))));
  }
  side.replaceChildren(...kids.filter(Boolean)); side.scrollTop = y; photos();
}
// ---------- shell
function tools() {
  const seg = (v: typeof who, n: string) => el('button', { 'aria-pressed': String(who === v), onclick: () => { who = v; bar(); draw(); } }, n); const t = (v: Tier) => el('button', { cls: 'key', 'aria-pressed': String(show[v]), onclick: () => { show[v] = !show[v]; bar(); draw(); } }, el('i', { style: `background:${TC[v]}` }), S.cfg.tiers[v].name);
  return [seg('all', 'All'), seg('open', 'Open'), seg('owned', 'Owned'), ...(playing() ? [seg('mine', 'Mine')] : []), el('span', { cls: 'gap' }), ...TIERS.map(t)];
}
const bar = () => $('#lfilters').replaceChildren(...tools());
export function openLand() {
  const L = $('#land'); shown = true; L.hidden = false; sel = playing() ? plotAt(S.pos.x, S.pos.z) || 0 : 0; hov = 0;
  if (!cv) {
    const s = el('input', { id: 'lsearch', placeholder: 'Find a plot (C7) or player', autocomplete: 'off', 'aria-label': 'Find a plot or player' }) as HTMLInputElement; s.oninput = () => { q = s.value.trim().toLowerCase(); draw(); }; s.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') s.blur(); if (e.key === 'Enter') { const m = all.filter(match).sort((a, b) => +isOpen(b) - +isOpen(a))[0]; if (m) { s.blur(); pickPlot(m, true); } } };
    cv = el('canvas', { id: 'lmap', tabindex: 0, 'aria-label': 'World map' }) as HTMLCanvasElement; g = cv.getContext('2d')!; side = el('aside', { id: 'lside' }); tip = el('div', { id: 'ltip', hidden: true });
    L.replaceChildren(el('div', { id: 'ltop' }, el('h1', {}, 'World map'), s, el('div', { id: 'lfilters' }), el('button', { cls: 'x', 'aria-label': 'Close map', onclick: () => playing() ? close() : closeLand() }, '×')), el('div', { id: 'lmain' }, el('div', { id: 'lwrap' }, cv, tip, el('div', { id: 'lzoom' }, el('button', { 'aria-label': 'Zoom in', onclick: () => zoom(1.5) }, '+'), el('button', { 'aria-label': 'Zoom out', onclick: () => zoom(1 / 1.5) }, '−'), el('button', { onclick: whole }, 'Whole map'), el('button', { id: 'lme', onclick: () => look(S.pos.x, S.pos.z, 4) }, 'Find me'))), side)); inputs();
    let first = true; ro = new ResizeObserver(() => { if (!shown || !cv.clientWidth) return; if (first) { first = false; whole(); } else { k = Math.max(k, minK()); clamp(); aim(); draw(); } }); ro.observe(cv);
  } else whole();
  air = S.aerial(); air.sketch(); air.onTile = () => { draw(); photos(); }; aim(); $('#lme').hidden = !playing(); bar(); sideUI(); draw(); cv.focus();
}
export function closeLand() { if (!shown) return; shown = false; $('#land').hidden = true; if (air) air.want = null; S.mapClosed(); }
export function refreshLand() { if (shown) { sideUI(); draw(); } }
function inputs() {
  const P = new Map<number, { x: number; y: number }>(); let moved = 0, pd = 0; const at = (e: { clientX: number; clientY: number }) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }; const hit = (p: { x: number; y: number }) => plotAt(Math.floor(p.x / k - ox), Math.floor(p.y / k - oy)) || 0;
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); P.set(e.pointerId, at(e)); if (P.size === 1) moved = 0; pd = 0; };
  cv.onpointermove = e => { const n = at(e), o = P.get(e.pointerId); if (!o) { const p = hit(n); if (p !== hov) { hov = p; cv.style.cursor = p ? 'pointer' : 'grab'; draw(); } tip.hidden = !p; if (p) { const l = S.plots.get(p); tip.textContent = `${plotName(p)} · ${l ? l.name : isOpen(p) ? money(tierOf(p)) : 'Opens later'}`; tip.style.transform = `translate(${Math.min(n.x + 14, cv.clientWidth - 220)}px,${n.y + 16}px)`; } return; }
    if (P.size === 1) { ox += (n.x - o.x) / k; oy += (n.y - o.y) / k; moved += Math.hypot(n.x - o.x, n.y - o.y); if (moved > 5) tip.hidden = true; clamp(); aim(); draw(); } P.set(e.pointerId, n); if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pd) zoom(d / pd, (a.x + b.x) / 2, (a.y + b.y) / 2); pd = d; moved = 99; } };
  cv.onpointerup = cv.onpointercancel = e => { const n = at(e); P.delete(e.pointerId); pd = 0; if (e.type === 'pointerup' && moved < 6 && !P.size) { const p = hit(n); if (p) pickPlot(p); else { sel = 0; sideUI(); draw(); } } }; cv.onpointerleave = () => { hov = 0; tip.hidden = true; draw(); };
  cv.addEventListener('wheel', e => { e.preventDefault(); const p = at(e); zoom(Math.exp(-e.deltaY * .0016), p.x, p.y); }, { passive: false }); cv.ondblclick = e => { const p = at(e); zoom(2, p.x, p.y); };
  cv.onkeydown = e => { const m: Record<string, [number, number]> = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }; if (m[e.key]) { e.preventDefault(); ox += m[e.key][0] / k; oy += m[e.key][1] / k; clamp(); aim(); draw(); } else if (e.key === '+' || e.key === '=') zoom(1.4); else if (e.key === '-') zoom(1 / 1.4); else if (e.key === 'Escape' && !playing()) closeLand(); };
}
