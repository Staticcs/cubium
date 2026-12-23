import { BY, itemName } from '../../shared/blocks.ts';
import { CROPS, RECIPES, TOOLS } from '../../shared/config.ts';
import { ISLANDS } from '../../shared/world.ts';
import { itemIcon, toolCanvas } from './textures.ts';
import { openLand, closeLand, refreshLand } from './map.ts';
import { sfx } from './audio.ts';
import type { State } from './main.ts';
export const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
type Kid = Node | string | null | undefined | false;
export function el(tag: string, a: Record<string, any> = {}, ...kids: Kid[]) { const e = document.createElement(tag); for (const k in a) if (k.startsWith('on')) (e as any)[k] = a[k]; else if (k === 'cls') e.className = a[k]; else if (a[k] !== undefined && a[k] !== false) e.setAttribute(k, a[k] === true ? '' : String(a[k])); for (const c of kids) if (c || c === '') e.append(c as any); return e; }
const icons: Record<string, string> = {}; let blockIcons: Record<string, string> = {};
export const setIcons = (i: Record<string, string>) => { blockIcons = i; };
export const icon = (k: string) => blockIcons[k] || (icons[k] ||= itemIcon(k));
const gold = (n: number) => el('span', {}, el('span', { cls: 'coin' }), ' ' + Math.round(n).toLocaleString());
export function toast(m: string, bad = false) { const d = el('div', { cls: bad ? 'bad' : '' }, m); const t = $('#toasts'); if (t.lastElementChild?.textContent === m) t.lastElementChild.remove(); t.append(d); while (t.children.length > 3) t.firstElementChild!.remove(); setTimeout(() => d.remove(), 3600); if (bad) sfx('no'); }
export function chat(n: string, m: string) { const l = $('#log'); l.append(el('div', {}, el('b', {}, n + ' '), m)); while (l.children.length > 7) l.firstElementChild!.remove(); }

let open = '', S: State, dq = 0;
export const panelOpen = () => open;
export function initUI(s: State) {
  S = s; const items: [string, string, string][] = [['bag', 'Bag & craft', 'B'], ['map', 'Land map', 'M'], ['market', 'Market', 'K'], ['orders', 'Town orders', 'O'], ['help', 'Help', 'H']];
  $('#menu').replaceChildren(...items.map(([k, n, key]) => el('button', { onclick: () => show(k) }, n, el('kbd', {}, key)))); $('#panel .x').onclick = close; $('#panel').onclick = e => { if (e.target === $('#panel')) close(); };
}
export function close() { closeLand(); open = ''; $('#panel').hidden = true; S.onPanel(false); }
export function show(k: string) { if (open === k) return close(); close(); open = k; document.exitPointerLock?.(); S.onPanel(true); sfx('click'); if (k === 'map') return openLand(); $('#panel').hidden = false; render(true); }
export function refresh() { hud(); refreshLand(); if (open && open !== 'map' && !$('#panel .body').contains(document.activeElement?.matches?.('input,select') ? document.activeElement : null)) { cancelAnimationFrame(dq); dq = requestAnimationFrame(() => open && render()); } }
function render(top = false) { const b = $('#panel .body'); const y = b.scrollTop; $('#panel h2').textContent = ({ bag: 'Bag and crafting', market: 'Market', orders: 'Town orders', help: 'How to play' } as any)[open]; b.replaceChildren(...(views as any)[open]()); b.scrollTop = top ? 0 : y; }

export function hud() {
  const y = S.you; if (!y) return; $('#lv').textContent = 'Lv ' + y.level; const bar = (id: string, v: number, m: number, t: string) => { ($(id + ' s') as HTMLElement).style.width = Math.max(0, v / m * 100) + '%'; $(id + ' em').textContent = t; };
  bar('#hp', y.hp, S.cfg.maxHp, `Health ${Math.ceil(y.hp)}`); bar('#en', y.energy, S.cfg.energyPerDay, `Energy ${y.energy}`); $('#gold b').textContent = Math.round(y.gold).toLocaleString();
  $('#bar').replaceChildren(...S.hot.map((k, i) => { const n = k === 'tool' ? '' : String(y.inv[k] || 0); return el('button', { cls: 'slot' + (i === S.slot ? ' on' : ''), title: k === 'tool' ? TOOLS[y.tool].name : itemName(k), 'aria-label': k === 'tool' ? TOOLS[y.tool].name : itemName(k), onclick: () => { S.slot = i; hud(); S.onSlot(); } }, el('u', {}, String(i + 1)), k ? el('img', { src: k === 'tool' ? toolIcon(y.tool) : icon(k), alt: '' }) : null, k ? el('span', {}, n) : null); }));
  goals();
}
const ti: string[] = []; export const toolIcon = (t: number) => ti[t] ||= toolCanvas(t).toDataURL();
const G: [string, (s: State) => boolean][] = [
  ['Plant seeds in a free farm bed south of the well. Pick the seeds, look at a bed and press E.', s => s.did.plant],
  ['Water the bed with E, then harvest it when it is grown.', s => s.did.harvest],
  ['Open Town orders and deliver your crops for Gold.', s => s.did.deliver],
  ['Open the land map, pick an open plot on Meadow and claim it.', s => s.myPlots().length > 0],
  ['Place your two farm beds and some planks on your land.', s => s.did.place],
  ['Visit the Wilds for wood and stone, then craft stone tools.', s => s.you.tool > 0],
  ['Craft a public bed and stock it with seeds. You earn a share when others farm it.', s => s.did.public],
];
function goals() { const i = G.findIndex(g => !g[1](S)); const e = $('#goal'); if (i < 0) { e.replaceChildren(); return; } e.replaceChildren(el('b', {}, `Goal ${i + 1} of ${G.length}`), G[i][0]); }

const views: Record<string, () => Node[]> = {
  bag() {
    const y = S.you; const cells = Object.entries(y.inv as Record<string, number>).filter(e => e[1] > 0).map(([k, n]) => el('button', { cls: 'cell', title: 'Put in the selected slot', onclick: () => { if (k === 'bread') return S.send({ t: 'eat' }); const at = S.hot.indexOf(k); if (at > 0) S.hot[at] = ''; if (S.slot === 0) S.slot = Math.max(1, S.hot.indexOf('')); S.hot[S.slot] = k; S.saveHot(); hud(); sfx('click'); } }, el('img', { src: icon(k), alt: '' }), itemName(k), el('span', {}, String(n))));
    const T = TOOLS[y.tool], cost = Math.max(1, Math.ceil(T.repair * (1 - y.dur / T.dur)));
    return [el('div', { cls: 'two' }, el('div', {}, el('h3', {}, 'Bag'), el('p', {}, 'Tap an item to put it in your selected slot. Tap bread to eat it.'), el('div', { cls: 'cells' }, ...cells), el('h3', {}, T.name), el('div', { cls: 'meter' }, el('i', { style: `width:${y.dur / T.dur * 100}%` })), el('div', { cls: 'line' }, `${y.dur} of ${T.dur} uses left`, el('button', { onclick: () => S.send({ t: 'repair' }), disabled: y.dur >= T.dur }, `Repair for ${cost} Gold`))),
      el('div', {}, el('h3', {}, 'Craft'), ...RECIPES.filter(r => !r.tool || r.tool > y.tool).map(r => { const ok = Object.entries(r.in).every(([k, n]) => (y.inv[k] || 0) >= n) && y.gold >= r.gold; return el('div', { cls: 'row' }, el('img', { src: r.tool ? toolIcon(r.tool) : icon(r.out), alt: '' }), el('div', {}, (r.n > 1 ? r.n + ' ' : '') + itemName(r.out), el('small', {}, ...Object.entries(r.in).flatMap(([k, n], i) => [i ? ', ' : '', el('span', { cls: (y.inv[k] || 0) >= n ? '' : 'miss' }, `${n} ${itemName(k)}`)]), r.gold ? `, ${r.gold} Gold` : '', r.forge ? ' · needs a forge' : '')), el('button', { cls: 'go', disabled: !ok, onclick: () => S.send({ t: 'craft', id: r.id, fee: S.fee }) }, 'Craft')); })))];
  },
  market() {
    const y = S.you, inv = Object.entries(y.inv as Record<string, number>).filter(e => e[1] > 0); const item = el('select', { id: 'mi', 'aria-label': 'Item' }, ...inv.map(([k, n]) => el('option', { value: k }, `${itemName(k)} (${n})`))) as HTMLSelectElement, n = el('input', { id: 'mn', type: 'number', min: 1, value: 1, 'aria-label': 'Amount' }) as HTMLInputElement, pr = el('input', { id: 'mp', type: 'number', min: 1, value: 10, 'aria-label': 'Total price in Gold' }) as HTMLInputElement;
    const ls = [...S.market.values()].reverse(); return [el('div', { cls: 'two' }, el('div', {}, el('h3', {}, 'For sale by players'), ls.length ? el('div', {}, ...ls.map(l => el('div', { cls: 'row' }, el('img', { src: icon(l.item), alt: '' }), el('div', {}, `${l.n} ${itemName(l.item)}`, el('small', {}, 'from ' + l.name)), l.seller === y.id ? el('button', { onclick: () => S.send({ t: 'cancel', id: l.id }) }, 'Take back') : el('button', { cls: 'go', disabled: y.gold < l.price, onclick: () => S.send({ t: 'buy', id: l.id }) }, `${l.price} Gold`)))) : el('p', {}, S.solo ? 'Other players sell here when you play online.' : 'Nothing listed yet.'), el('h3', {}, 'Sell something'), el('div', { cls: 'line' }, item, n), el('div', { cls: 'line' }, pr, el('button', { cls: 'go', onclick: () => { S.send({ t: 'list', item: item.value, n: +n.value, price: +pr.value }); (document.activeElement as any)?.blur?.(); } }, 'List for this much Gold')), el('p', {}, `The sale fee is ${S.cfg.marketFee * 100}%, or ${S.cfg.stallFee * 100}% when the buyer is at your shop stall.`)),
      el('div', {}, el('h3', {}, 'Seed shop'), ...Object.entries(CROPS).map(([k, c]) => el('div', { cls: 'row' }, el('img', { src: icon(k + '_seed'), alt: '' }), el('div', {}, c.name + ' seeds', el('small', {}, c.island ? `Grows on ${ISLANDS[c.island].name} land` : 'Grows anywhere')), el('button', { onclick: () => S.send({ t: 'seeds', crop: k, n: 10 }), disabled: y.gold < c.seed * 10 }, `10 for ${c.seed * 10}`)))))];
  },
  orders() {
    const e = S.eco, y = S.you, left = Math.max(0, Math.ceil((e.roundAt - S.now()) / 1000)), mine = y.pts || 0; const have = Object.keys(CROPS).filter(k => y.inv[k]);
    return [el('div', { cls: 'two' }, el('div', {}, el('h3', {}, 'Deliver crops'), have.length ? el('div', {}, ...have.map(k => el('div', { cls: 'row' }, el('img', { src: icon(k), alt: '' }), el('div', {}, `${y.inv[k]} ${CROPS[k].name}`, el('small', {}, `${CROPS[k].points} ${CROPS[k].points > 1 ? 'points' : 'point'} each` + (e.bonus === k ? ', 25% bonus today' : ''))), el('button', { cls: 'go', onclick: () => { S.send({ t: 'deliver', crop: k, n: y.inv[k] }); S.mark('deliver'); } }, 'Deliver all')))) : el('p', {}, 'You have no crops yet. Harvest some, then bring them here.')),
      el('div', {}, el('h3', {}, 'Today’s Gold pot'), el('div', { cls: 'meter' }, el('i', { style: `width:${100 - e.paid / e.pot * 100}%` })), el('div', { cls: 'stat' }, el('span', {}, 'Pot for today'), el('b', {}, e.pot.toLocaleString() + ' Gold')), el('div', { cls: 'stat' }, el('span', {}, 'Already paid out'), el('b', {}, e.paid.toLocaleString())), el('div', { cls: 'stat' }, el('span', {}, 'Your points this round'), el('b', {}, String(Math.round(mine)))), el('div', { cls: 'stat' }, el('span', {}, 'Everyone’s points'), el('b', {}, String(Math.round(e.pts)))), el('div', { cls: 'stat' }, el('span', {}, 'Next payout'), el('b', {}, left > 90 ? Math.ceil(left / 60) + ' min' : left + ' s')), el('p', {}, `Town pays up to ${S.cfg.maxGoldPerPoint} Gold a point. When deliveries outgrow the pot, everyone shares it.` + (S.solo ? '' : ' Your first 100 crop points each day pay the most.'))))];
  },
  help() {
    const k = (a: string, b: string) => el('div', { cls: 'stat' }, el('span', {}, a), el('b', {}, b)); const r = el('button', { cls: 'warn' }, 'Delete my solo save'); let sure = false; r.onclick = () => { if (!sure) { sure = true; r.textContent = 'Tap again to delete everything'; } else S.reset(); };
    return [el('div', { cls: 'two' }, el('div', {}, el('h3', {}, 'Controls'), ...(S.touch ? [k('Move', 'Left stick'), k('Look', 'Drag the right side'), k('Break or fight', 'Hold Hit'), k('Place, plant, harvest', 'Use')] : [k('Move', 'W A S D'), k('Look', 'Move the mouse, or right-drag'), k('Break or fight', 'Hold left click'), k('Place, plant, harvest', 'E or right click'), k('Jump, sprint', 'Space, Shift'), k('Pick a slot', '1 to 9 or scroll'), k('Zoom', 'Z'), k('Free the mouse', 'Esc')])),
      el('div', {}, el('h3', {}, 'How it works'), el('p', {}, 'Free beds give 8 crops. Beds on claimed land give 10. When you farm a public bed on someone’s land, you keep 9 and they get 1.'), el('p', {}, 'The town pays for crops from one daily pot of Gold, so more farmers means smaller shares, not more Gold.'), el('p', {}, 'Skeletons live past the ridge in the Wilds. If they knock you out, you drop a fifth of your raw materials.'), el('p', {}, S.claimMode === 'token' ? 'Land here is bought with devnet test tokens. They have no value.' : 'Land here is claimed with test Gold. No wallet or real money is involved.'), el('div', { cls: 'line' }, el('button', { onclick: () => { S.send({ t: 'home' }); close(); } }, 'Go back to Town'), S.solo ? r : null)))];
  },
};
