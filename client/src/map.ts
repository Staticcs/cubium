// The land map: every island and all 500 plots on one grid you can drag, zoom, search and buy from.
import { World, ISLANDS, BUILDINGS, CS, H, plotAt, plotRect, plotIsland, plotName, tierOf, dockOf, type Tier } from '../../shared/world.ts';
import { BLOCKS } from '../../shared/blocks.ts'; import { CROPS } from '../../shared/config.ts';
import { $, el, close, icon } from './ui.ts'; import { S } from './main.ts'; import { sfx } from './audio.ts';
const R = 376, PX = 2, W = R * 2 * PX; const TC: Record<Tier, string> = { dock: '#ffc531', inner: '#ffffff', rim: '#7fd0ff' }; const TIERS: Tier[] = ['dock', 'inner', 'rim']; const hx = (n: number) => '#' + n.toString(16).padStart(6, '0');
let shown = false, base: HTMLCanvasElement | null = null, baseWorld: World | null = null, baseOpen = 0, cv: HTMLCanvasElement, g: CanvasRenderingContext2D, side: HTMLElement, tip: HTMLElement, ro: ResizeObserver | null = null;
let k = 1, ox = 0, oy = 0, sel = 0, hov = 0, raf = 0, q = ''; const show: Record<string, boolean> = { dock: true, inner: true, rim: true }; let who: 'all' | 'open' | 'owned' | 'mine' = 'all';
const playing = () => !!S.you && $('#title').hidden; const isMine = (p: number) => !!S.you && S.plots.get(p)?.owner === S.you.id; const isOpen = (p: number) => S.world.open.has(plotIsland(p));
const money = (t: Tier) => S.claimMode === 'token' ? '$' + S.cfg.tiers[t].usd : S.cfg.tiers[t].testGold.toLocaleString() + ' Gold';
function match(p: number) { const l = S.plots.get(p); if (!show[tierOf(p)]) return false; if (who === 'open' && (l || !isOpen(p))) return false; if (who === 'owned' && !l) return false; if (who === 'mine' && !isMine(p)) return false; if (q && !plotName(p).toLowerCase().includes(q) && !plotName(p).toLowerCase().split(' ')[1].startsWith(q) && !l?.name.toLowerCase().includes(q)) return false; return true; }
const all = Array.from({ length: 500 }, (_, i) => i + 100);

// ---------- terrain picture, seen from above
function top(c: Uint8Array, x: number, z: number) { for (let y = H - 1; y > 26; y--) { const b = c[World.idx(x, y, z)]; if (b && BLOCKS[b].style !== 'none') return [b, y]; } return [0, 0]; }
function paintAt(b: CanvasRenderingContext2D, x: number, z: number) { const c = S.world.chunk(x >> 4, z >> 4), [id, y] = top(c, x, z); if (!id) return false; const n = top(S.world.chunk(x >> 4, (z - 1) >> 4), x, z - 1)[1], w = top(S.world.chunk((x - 1) >> 4, z >> 4), x - 1, z)[1]; const px = (x + R) * PX, py = (z + R) * PX; b.fillStyle = hx(BLOCKS[id].top); b.fillRect(px, py, PX, PX); const s = (y - 31) * .012 + ((n && n > y) || (w && w > y) ? -.17 : (n && n < y) || (w && w < y) ? .12 : 0) + ((x + z) & 1 ? .012 : -.012); b.fillStyle = s > 0 ? `rgba(255,255,255,${s})` : `rgba(20,30,70,${-s})`; b.fillRect(px, py, PX, PX); return true; }
function build() {
  const land = document.createElement('canvas'); land.width = land.height = W; const b = land.getContext('2d')!; for (let cz = -Math.ceil(R / CS); cz < R / CS; cz++) for (let cx = -Math.ceil(R / CS); cx < R / CS; cx++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) paintAt(b, cx * CS + x, cz * CS + z);
  for (const o of BUILDINGS) { const w = 6, x = (o.x + R - w / 2) * PX, y = (o.z + R - w / 2) * PX; b.fillStyle = /red/.test(o.m) ? '#d9564b' : /yellow/.test(o.m) ? '#f0a83c' : /green/.test(o.m) ? '#37a86b' : '#3d7fd6'; b.fillRect(x, y, w * PX, w * PX); b.fillStyle = 'rgba(255,255,255,.28)'; b.fillRect(x, y, w * PX, w * PX / 2); b.fillStyle = 'rgba(20,30,70,.35)'; b.fillRect(x, y + w * PX / 2 - 1, w * PX, 2); }
  base = document.createElement('canvas'); base.width = base.height = W; const o = base.getContext('2d')!; o.shadowColor = 'rgba(28,70,130,.5)'; o.shadowBlur = 14; o.shadowOffsetY = 12; o.drawImage(land, 0, 0); baseWorld = S.world; baseOpen = S.world.open.size;
}
export function landBlock(x: number, z: number) { if (!base || baseWorld !== S.world) return; const b = base.getContext('2d')!; for (const [a, c] of [[0, 0], [1, 0], [0, 1]]) paintAt(b, x + a, z + c); if (shown) draw(); }

// ---------- drawing
const sx = (x: number) => (x + ox) * k, sy = (z: number) => (z + oy) * k;
function draw() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (shown) paint(); }); }
function text(t: string, x: number, y: number, px: number, col = '#22304d', halo = '#ffffffe6', w = 600) { g.font = `${w} ${px}px "Fredoka Variable",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; if (halo) { g.strokeStyle = halo; g.lineWidth = Math.max(3, px * .28); g.strokeText(t, x, y); } g.fillStyle = col; g.fillText(t, x, y); }
function fit(t: string, px: number, max: number) { g.font = `600 ${px}px "Fredoka Variable",sans-serif`; if (g.measureText(t).width <= max) return t; while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; }
function paint() {
  const d = Math.min(2, devicePixelRatio), w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.round(w * d)) cv.width = Math.round(w * d); if (cv.height !== Math.round(h * d)) cv.height = Math.round(h * d); if (!base || baseWorld !== S.world || baseOpen !== S.world.open.size) build();
  g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#a5daf8'; g.fillRect(0, 0, w, h);
  // world grid in the sky, 18 blocks a square like the plots
  g.strokeStyle = '#ffffff66'; g.lineWidth = 1; g.beginPath(); const st = k > .9 ? 18 : 36; for (let x = Math.ceil(-ox / st) * st; sx(x) < w; x += st) { g.moveTo(sx(x), 0); g.lineTo(sx(x), h); } for (let z = Math.ceil(-oy / st) * st; sy(z) < h; z += st) { g.moveTo(0, sy(z)); g.lineTo(w, sy(z)); } g.stroke();
  g.imageSmoothingEnabled = k < PX; g.drawImage(base!, sx(-R), sy(-R), R * 2 * k, R * 2 * k);
  for (const i of ISLANDS) if (i.kind === 'land' && !S.world.open.has(i.id)) { const o = dockOf(i), a = Math.hypot(o.x, o.z); g.setLineDash([6, 7]); g.strokeStyle = '#ffffffcc'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(sx(o.x / a * 42), sy(o.z / a * 42)); g.lineTo(sx(o.x), sy(o.z)); g.stroke(); g.setLineDash([]); }
  const s = 16 * k; for (const p of all) {
    const r = plotRect(p), x = sx(r.x), y = sy(r.z); if (x > w || y > h || x + s < 0 || y + s < 0) continue; const l = S.plots.get(p), t = tierOf(p), on = match(p), op = isOpen(p); g.globalAlpha = on ? 1 : .22;
    if (l) { g.globalAlpha *= k > 5 ? .38 : .82; g.fillStyle = hx(l.color); g.fillRect(x, y, s, s); g.globalAlpha = on ? 1 : .22; g.strokeStyle = hx(l.color); g.lineWidth = Math.max(1.5, k * .8); g.strokeRect(x, y, s, s); if (isMine(p)) { g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, k * .6); g.strokeRect(x + k, y + k, s - 2 * k, s - 2 * k); } }
    else { g.globalAlpha *= op ? .62 : .3; g.fillStyle = TC[t]; g.fillRect(x, y, s, s); g.globalAlpha = on ? (op ? 1 : .6) : .22; g.strokeStyle = '#22304d'; g.lineWidth = k > 3 ? 1.5 : .6; g.strokeRect(x, y, s, s); }
    if (s > 30) { const code = plotName(p).split(' ')[1], cx = x + s / 2, cy = y + s / 2, f = Math.min(18, s * .27); if (s > 62) { text(code, cx, cy - f * .75, f); const T = l ? fit(l.name, f * .85, s - 8) : op ? money(t) : 'Locked'; let tf = f * .85; g.font = `600 ${tf}px "Fredoka Variable",sans-serif`; tf *= Math.min(1, (s - 12) / g.measureText(T).width); text(T, cx, cy + f * .6, tf, l ? '#22304d' : op ? '#17713c' : '#5b6985'); } else text(code, cx, cy, f); } g.globalAlpha = 1;
  }
  for (const [p, c, lw] of [[hov, '#22304d', 2.5], [sel, '#f4603f', 4]] as const) if (p) { const r = plotRect(p); g.strokeStyle = c; g.lineWidth = lw; g.strokeRect(sx(r.x) - 1, sy(r.z) - 1, s + 2, s + 2); }
  // names
  const f = Math.max(13, Math.min(26, 17 + k * 2.2)); for (const i of ISLANDS) { const y = sy(i.z - i.half) - f * 1.45; if (i.kind === 'land') { const n = all.filter(p => plotIsland(p) === i.id && !S.plots.has(p)).length; text(i.name, sx(i.x), y, f, '#22304d', '#fff', 700); text(S.world.open.has(i.id) ? `${n} open` : 'Opens later', sx(i.x), y + f * .95, Math.max(12, f * .62), S.world.open.has(i.id) ? '#17713c' : '#5b6985', '#fff'); } else text(i.name, sx(i.x), i.id ? y + f * .4 : y + f * .5, f, '#22304d', '#fff', 700); }
  if (k > 1.5) { const a = ISLANDS[6]; text('Free farm beds', sx(a.x - 27), sy(a.z + 62), 13); text('Deep Wilds: skeletons', sx(a.x), sy(a.z - 45), 15, '#b23317'); text('Trees and stone', sx(a.x + 30), sy(a.z + 35), 13); for (const i of ISLANDS) if (i.id) { const o = dockOf(i); text('Dock', sx(o.x), sy(o.z), 13); } }
  if (k > 2.2) { for (const b of BUILDINGS) if (b.label) text(b.label, sx(b.x), sy(b.z) - 5 * k, 14); text('Free farm beds', sx(11), sy(35), 13); }
  if (playing()) { const x = sx(S.pos.x), y = sy(S.pos.z); g.save(); g.translate(x, y); g.rotate(-S.pos.ry); g.fillStyle = '#f4603f'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 13); g.lineTo(9, -9); g.lineTo(0, -4); g.lineTo(-9, -9); g.closePath(); g.stroke(); g.fill(); g.restore(); text('You', x, y - 21, 14, '#f4603f', '#fff', 700); }
}
// ---------- camera
function clamp() { const w = cv.clientWidth, h = cv.clientHeight; ox = Math.min(R + w / k / 2, Math.max(-R + w / k / 2 - w / k + w / k / 2, ox)); oy = Math.min(R + h / k / 2, Math.max(-R + h / k / 2 - h / k + h / k / 2, oy)); }
const minK = () => Math.min(cv.clientWidth, cv.clientHeight) / (R * 2.12);
function zoom(f: number, x = cv.clientWidth / 2, y = cv.clientHeight / 2) { const n = Math.max(minK(), Math.min(16, k * f)); ox += x / n - x / k; oy += y / n - y / k; k = n; clamp(); draw(); }
function look(x: number, z: number, nk: number) { k = Math.max(minK(), Math.min(16, nk)); ox = cv.clientWidth / 2 / k - x; oy = cv.clientHeight / 2 / k - z; clamp(); draw(); }
const whole = () => look(0, -6, minK()); const goIsland = (i: number) => look(ISLANDS[i].x, ISLANDS[i].z - 6, Math.min(cv.clientWidth / (ISLANDS[i].half * 2.1), cv.clientHeight / (ISLANDS[i].half * 2.35)));
function pickPlot(p: number, move = false) { sel = p; sfx('click'); if (move) { const r = plotRect(p); look(r.x + 8, r.z + 8, Math.max(k, 4.4)); } sideUI(); draw(); }

// ---------- side panel
const st = (a: string, b: string | Node) => el('div', { cls: 'stat' }, el('span', {}, a), el('b', {}, b));
function sideUI() {
  if (!shown || (side.contains(document.activeElement) && document.activeElement instanceof HTMLInputElement)) return; const y = side.scrollTop; const kids: any[] = []; const free = all.filter(p => isOpen(p) && !S.plots.has(p));
  if (sel) {
    const l = S.plots.get(sel), t = tierOf(sel), T = S.cfg.tiers[t], i = ISLANDS[plotIsland(sel)], op = isOpen(sel), here = playing() && plotAt(S.pos.x, S.pos.z) === sel, r = plotRect(sel), dk = dockOf(i), token = S.claimMode === 'token'; const crop = CROPS[i.crop!];
    kids.push(el('button', { cls: 'back', onclick: () => { sel = 0; sideUI(); draw(); } }, '‹ All land'), el('h2', {}, plotName(sel)), el('p', { cls: 'pill' + (l ? ' own' : op ? ' ok' : '') }, l ? (isMine(sel) ? 'This is yours' : 'Owned by ' + l.name) : op ? 'Open to claim' : 'Opens later'));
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
    kids.push(el('h3', {}, 'Prices')); for (const t of TIERS) { const n = free.filter(p => tierOf(p) === t); kids.push(el('div', { cls: 'tier' }, el('i', { style: `background:${TC[t]}` }), el('div', {}, S.cfg.tiers[t].name, el('small', {}, `${n.length} open · ${S.cfg.tiers[t].publicBeds} public beds`)), el('b', {}, money(t)), el('button', { disabled: !n.length, onclick: () => pickPlot(n[0], true) }, 'Find one'))); }
    kids.push(el('h3', {}, 'Islands')); for (const i of ISLANDS) if (i.kind === 'land') { const o = S.world.open.has(i.id), n = all.filter(p => plotIsland(p) === i.id && S.plots.has(p)).length; kids.push(el('button', { cls: 'isle', onclick: () => goIsland(i.id) }, el('img', { src: icon(i.crop!), alt: '' }), el('span', {}, i.name, el('small', {}, o ? `${n} of 100 claimed` : 'Opens later')), el('span', { cls: 'meter' }, el('i', { style: `width:${n}%` })))); } else kids.push(el('button', { cls: 'isle', onclick: () => goIsland(i.id) }, el('span', {}, i.name, el('small', {}, i.blurb))));
  }
  side.replaceChildren(...kids.filter(Boolean)); side.scrollTop = y;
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
    let first = true; ro = new ResizeObserver(() => { if (!shown || !cv.clientWidth) return; if (first) { first = false; whole(); } else { k = Math.max(k, minK()); clamp(); draw(); } }); ro.observe(cv);
  } else whole();
  $('#lme').hidden = !playing(); bar(); sideUI(); draw(); cv.focus();
}
export function closeLand() { if (!shown) return; shown = false; $('#land').hidden = true; }
export function refreshLand() { if (shown) { sideUI(); draw(); } }
function inputs() {
  const P = new Map<number, { x: number; y: number }>(); let moved = 0, pd = 0; const at = (e: { clientX: number; clientY: number }) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }; const hit = (p: { x: number; y: number }) => plotAt(Math.floor(p.x / k - ox), Math.floor(p.y / k - oy)) || 0;
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); P.set(e.pointerId, at(e)); if (P.size === 1) moved = 0; pd = 0; };
  cv.onpointermove = e => { const n = at(e), o = P.get(e.pointerId); if (!o) { const p = hit(n); if (p !== hov) { hov = p; cv.style.cursor = p ? 'pointer' : 'grab'; draw(); } tip.hidden = !p; if (p) { const l = S.plots.get(p); tip.textContent = `${plotName(p)} · ${l ? l.name : isOpen(p) ? money(tierOf(p)) : 'Opens later'}`; tip.style.transform = `translate(${Math.min(n.x + 14, cv.clientWidth - 220)}px,${n.y + 16}px)`; } return; }
    if (P.size === 1) { ox += (n.x - o.x) / k; oy += (n.y - o.y) / k; moved += Math.hypot(n.x - o.x, n.y - o.y); if (moved > 5) tip.hidden = true; clamp(); draw(); } P.set(e.pointerId, n); if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pd) zoom(d / pd, (a.x + b.x) / 2, (a.y + b.y) / 2); pd = d; moved = 99; } };
  cv.onpointerup = cv.onpointercancel = e => { const n = at(e); P.delete(e.pointerId); pd = 0; if (e.type === 'pointerup' && moved < 6 && !P.size) { const p = hit(n); if (p) pickPlot(p); else { sel = 0; sideUI(); draw(); } } }; cv.onpointerleave = () => { hov = 0; tip.hidden = true; draw(); };
  cv.addEventListener('wheel', e => { e.preventDefault(); const p = at(e); zoom(Math.exp(-e.deltaY * .0016), p.x, p.y); }, { passive: false }); cv.ondblclick = e => { const p = at(e); zoom(2, p.x, p.y); };
  cv.onkeydown = e => { const m: Record<string, [number, number]> = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }; if (m[e.key]) { e.preventDefault(); ox += m[e.key][0] / k; oy += m[e.key][1] / k; clamp(); draw(); } else if (e.key === '+' || e.key === '=') zoom(1.4); else if (e.key === '-') zoom(1 / 1.4); else if (e.key === 'Escape' && !playing()) closeLand(); };
}
