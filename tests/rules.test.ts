import test from 'node:test'; import assert from 'node:assert/strict';
import { rig } from './helpers.ts'; import { Game, countPoints } from '../shared/game.ts';
import { plotRect, GROUND, ISLANDS, tierOf } from '../shared/world.ts'; import { ID } from '../shared/blocks.ts'; import { CFG } from '../shared/config.ts';
const T = 140, G = GROUND - 1; // a Rim plot on Meadow
function landed(o: any = {}) { const r = rig(o); r.add('ann', 5000); r.add('bob', 100); const q = r.onPlot('ann', T); r.do('ann', { t: 'claim', plot: T }); return { ...r, q, ann: r.g.players.get('ann')!, bob: r.g.players.get('bob')! }; }
test('claiming charges the tier price, once, up to the plot limit', () => {
  const r = landed(); assert.equal(r.ann.gold, 5000 - CFG.tiers.rim.testGold); assert.equal(r.g.plots.get(T)!.owner, 'ann');
  r.onPlot('bob', T); r.bob.gold = 9999; r.do('bob', { t: 'claim', plot: T }); assert.match(r.last('bob'), /already owns/); assert.equal(r.bob.gold, 9999);
  for (const p of [141, 142, 143, 144]) { r.onPlot('ann', p); r.do('ann', { t: 'claim', plot: p }); } assert.equal([...r.g.plots.values()].length, 4); assert.match(r.last('ann'), /up to 4/);
  r.do('bob', { t: 'claim', plot: 250 }); assert.match(r.last('bob'), /not open/);
});
test('only the owner and friends can build', () => {
  const r = landed(); const { q } = r; r.onPlot('bob', T, 5, 5); r.bob.inv.planks = 5; const at = { x: q.x + 7, y: GROUND, z: q.z + 5 };
  r.do('bob', { t: 'place', ...at, b: 'planks' }); assert.equal(r.g.world.get(at.x, at.y, at.z), 0); r.do('bob', { t: 'break', x: q.x + 6, y: G, z: q.z + 5 }); assert.equal(r.g.world.get(q.x + 6, G, q.z + 5), ID.grass);
  r.do('ann', { t: 'friend', plot: T, name: 'Bob' }); r.do('bob', { t: 'place', ...at, b: 'planks' }); assert.equal(r.g.world.get(at.x, at.y, at.z), ID.planks); assert.equal(r.bob.inv.planks, 4);
});
test('public beds: farmer keeps 9, owner gets 1, nothing extra is minted', () => {
  const r = landed(); const { q } = r; r.ann.inv.pbed = 1; r.ann.inv.wheat_seed = 10; const b = { x: q.x + 5, y: GROUND, z: q.z + 3 }; r.do('ann', { t: 'place', ...b, b: 'pbed' }); r.do('ann', { t: 'farm', ...b, crop: 'wheat' }); assert.equal(r.ann.inv.wheat_seed, undefined);
  r.onPlot('bob', T, 3, 5); r.do('bob', { t: 'farm', ...b }); r.clock.t += CFG.growMs + 1; r.do('ann', { t: 'farm', ...b }); assert.match(r.last('ann'), /tended/); r.do('bob', { t: 'farm', ...b });
  assert.equal(r.bob.inv.wheat, 9); assert.equal(r.ann.inv.wheat, 1); assert.equal(r.bob.energy, CFG.energyPerDay - 1); assert.equal(r.g.beds.get(`${b.x},${b.y},${b.z}`)!.stock, 8);
});
test('free beds give 8 and private beds give 10', () => {
  const r = landed(); const { q } = r; const b = { x: q.x + 5, y: GROUND, z: q.z + 3 }; r.do('ann', { t: 'place', ...b, b: 'bed' }); r.do('ann', { t: 'farm', ...b, crop: 'wheat' }); r.do('ann', { t: 'farm', ...b }); r.clock.t += CFG.growMs + 1; r.do('ann', { t: 'farm', ...b }); assert.equal(r.ann.inv.wheat, 10);
  r.put('bob', 5.5, 27.5); const f = { x: 5, y: G, z: 25 }; assert.equal(r.g.world.get(f.x, f.y, f.z), ID.pbed); r.do('bob', { t: 'farm', ...f, crop: 'wheat' }); r.do('bob', { t: 'farm', ...f }); r.clock.t += CFG.growMs + 1; r.do('bob', { t: 'farm', ...f }); assert.equal(r.bob.inv.wheat, 8);
});
test('island crops only grow at home', () => { const r = landed(); const b = { x: r.q.x + 5, y: GROUND, z: r.q.z + 3 }; r.do('ann', { t: 'place', ...b, b: 'bed' }); r.ann.inv.pepper_seed = 3; r.do('ann', { t: 'farm', ...b, crop: 'pepper' }); assert.match(r.last('ann'), /Ember/); assert.equal(r.ann.inv.pepper_seed, 3); });
test('energy stops endless farming and refills the next day', () => { const r = rig({ energyPerDay: 1 }); const p = r.add('a'); r.put('a', 5.5, 27.5); const f = { x: 5, y: G, z: 25 }; const cyc = () => { r.do('a', { t: 'farm', ...f, crop: 'wheat' }); r.do('a', { t: 'farm', ...f }); r.clock.t += CFG.growMs + 1; r.do('a', { t: 'farm', ...f }); }; cyc(); cyc(); assert.equal(p.inv.wheat, 8); assert.match(r.last('a'), /energy/); r.clock.t += 86400_000; r.do('a', { t: 'farm', ...f }); assert.equal(p.inv.wheat, 16); });
test('town pays from the pot, capped by price and by the pot', () => {
  const r = rig({ potStart: 1000, potFloorEnd: 0, pointSteps: [[1e9, 1]] }); const a = r.add('a'), b = r.add('b'); a.inv.berry = 100; b.inv.berry = 300; r.put('a', 0, 12); r.put('b', 0, 12); r.do('a', { t: 'deliver', crop: 'berry', n: 100 }); r.do('b', { t: 'deliver', crop: 'berry', n: 300 }); r.g.round(r.clock.t);
  assert.ok(a.gold + b.gold <= 500 && a.gold + b.gold > 490, `${a.gold}+${b.gold}`); assert.ok(Math.abs(b.gold / a.gold - 3) < .05); assert.equal(r.g.eco.paid, a.gold + b.gold);
});
test('market moves Gold and goods exactly and burns the fee', () => {
  const r = landed(); r.put('ann', 0, 12); r.put('bob', 0, 12); r.ann.inv.log = 10; const g0 = r.ann.gold + r.bob.gold, s0 = r.g.eco.sunk; r.do('ann', { t: 'list', item: 'log', n: 10, price: 100 }); const id = [...r.g.market.keys()][0]; assert.equal(r.ann.inv.log, undefined); r.do('bob', { t: 'buy', id }); assert.equal(r.bob.inv.log, 10); assert.equal(r.bob.gold, 0); assert.equal(r.g.eco.sunk - s0, 5); assert.equal(r.ann.gold + r.bob.gold, g0 - 5); r.do('bob', { t: 'buy', id }); assert.match(r.last('bob'), /gone/);
});
test('unpaid land goes to sleep, then returns with the builds refunded', () => {
  const r = landed(); r.do('ann', { t: 'place', x: r.q.x + 5, y: GROUND, z: r.q.z + 3, b: 'planks' }); assert.equal(r.ann.inv.planks, 15); r.clock.t += 8 * 86400_000; r.g.tick(); r.do('ann', { t: 'place', x: r.q.x + 6, y: GROUND, z: r.q.z + 3, b: 'planks' }); assert.match(r.last('ann'), /Upkeep/); r.clock.t += 31 * 86400_000; r.g.tick(); assert.equal(r.g.plots.size, 0); assert.equal(r.ann.inv.planks, 16); assert.equal(r.g.world.get(r.q.x + 5, GROUND, r.q.z + 3), 0);
});
test('a new island opens at 80% claimed and active', () => { const r = rig({ maxPlots: 999 }); const p = r.add('a'); for (let i = 0; i < 79; i++) r.g.grantPlot(p, 100 + i); assert.equal(r.g.world.open.has(2), false); r.g.grantPlot(p, 179); assert.equal(r.g.world.open.has(2), true); });
test('skeletons spawn, chase, die and drop bones but never Gold', () => {
  const r = rig(); const p = r.add('a'); r.put('a', 132.5, -262.5); p.tool = 2; let hits = 0; for (let i = 0; i < 1500; i++) { r.clock.t += 100; r.g.tick(); p.hp = 100; for (const m of r.g.mobs.values()) if (!m.dead && Math.hypot(m.x - p.x, m.z - p.z) < 3) { r.do('a', { t: 'attack', id: m.id }); hits++; } } assert.ok(hits > 5, 'they reached the player'); assert.ok((p.inv.bone || 0) > 2, `bones ${p.inv.bone}`); assert.equal(p.gold, 0);
});
test('save and load keep everything', () => { const r = landed(); r.do('ann', { t: 'place', x: r.q.x + 5, y: GROUND, z: r.q.z + 3, b: 'bed' }); r.do('ann', { t: 'farm', x: r.q.x + 5, y: GROUND, z: r.q.z + 3, crop: 'wheat' }); const d = JSON.parse(JSON.stringify(r.g.dump())); const g2 = new Game({ now: () => r.clock.t }); g2.load(d); assert.deepEqual(JSON.parse(JSON.stringify(g2.dump())), d); assert.equal(g2.world.get(r.q.x + 5, GROUND, r.q.z + 3), ID.bed); });
test('plot tiers add up to 10, 30 and 60', () => { const c: any = {}; for (let i = 100; i < 200; i++) c[tierOf(i)] = (c[tierOf(i)] || 0) + 1; assert.deepEqual(c, { dock: 10, inner: 30, rim: 60 }); assert.equal(ISLANDS.filter(i => i.kind === 'land').length, 5); void plotRect; });
test('later deliveries in a day count for less, however they are split', () => { const s = CFG.pointSteps; assert.equal(countPoints(0, 100, s), 100); assert.equal(countPoints(0, 300, s), 180); let a = 0; for (let i = 0; i < 400; i += 7) a += countPoints(i, 7, s); assert.ok(Math.abs(a - countPoints(0, 406, s)) < 1e-6); });
test('looks: every character and colour is allowed, junk is not', () => { const r = rig(); const p = r.add('a'); for (const n of [0, 3, 15, 815]) { r.do('a', { t: 'skin', skin: n }); assert.equal(p.skin, n); } for (const n of [16, 99, 900, -1, 1.5, '3', null, 1e9]) { r.do('a', { t: 'skin', skin: n }); assert.equal(p.skin, 815); } });
test('a player trapped in a pit gets out, once every few seconds', () => {
  const r = rig(); const p = r.add('a'); r.g.grantPlot(p, 140); const q = r.onPlot('a', 140); const x = Math.floor(p.x), z = Math.floor(p.z), top = p.y; for (let d = 1; d <= 4; d++) r.g.world.set(x, top - d, z, 0); p.y = top - 4; assert.ok(!r.g.world.boxHits(p.x, p.y + .05, p.z, .25, 1.5)); r.do('a', { t: 'unstuck' }); assert.ok(p.y >= top - 1, 'back on the surface'); assert.ok(Math.hypot(p.x - x - .5, p.z - z - .5) < 4); assert.ok(!r.g.world.boxHits(p.x, p.y + .05, p.z)); r.do('a', { t: 'unstuck' }); assert.match(r.last('a'), /Wait/); void q;
});
test('swearing in chat is masked', async () => { const { maskChat, okName } = await import('../server/words.ts'); assert.equal(maskChat('nice farm, want wheat?'), 'nice farm, want wheat?'); assert.ok(!/fuck/i.test(maskChat('what the fuck'))); assert.equal(okName('Dog'), 'Dog'); assert.equal(okName('Town'), 'Player'); });
test('Town is solid where things stand and open where they do not', async () => {
  const { World, BUILDINGS, PROPS, ISLANDS, dockOf, beaconOf, GROUND } = await import('../shared/world.ts'); const w = new World(); const at = (x: number, z: number) => w.boxHits(x, GROUND + .05, z, .28, 1.6);
  for (const b of BUILDINGS) assert.ok(at(b.x, b.z), b.m + ' is solid'); for (const [m, x, z] of PROPS) if (m !== 'tent' && m !== 'flag_red') { let hit = false; for (let a = 0; a < 6.3; a += .5) hit ||= at(x + Math.cos(a) * .5, z + Math.sin(a) * .5); assert.ok(hit, m + ' is solid'); } for (const i of ISLANDS) if (i.id) { const b = beaconOf(i), d = dockOf(i); assert.ok(at(b.x, b.z)); assert.ok(!at(d.x + .5, d.z + .5), i.name + ' dock is open'); }
  // everywhere people arrive or need to stand can be reached on foot from the spawn point
  const Q = 4, key = (a: number, b: number) => a * 4096 + b, seen = new Set<number>(), q: [number, number][] = [[2, 46]]; assert.ok(!at(.5, 11.5), 'spawn is open'); while (q.length) { const [a, b] = q.pop()!; if (Math.abs(a) > 42 * Q || Math.abs(b) > 42 * Q || seen.has(key(a, b)) || at(a / Q, b / Q) || !w.boxHits(a / Q, GROUND - .6, b / Q, .28, .5)) continue; seen.add(key(a, b)); q.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); }
  for (const b of BUILDINGS.filter(b => b.use)) { let ok = false; for (let a = 0; a < 6.3; a += .1) for (const r of [6, 7, 8]) ok ||= seen.has(key(Math.round((b.x + Math.cos(a) * r) * Q), Math.round((b.z + Math.sin(a) * r) * Q))); assert.ok(ok, 'can walk up to ' + b.label); } assert.ok(seen.has(key(11 * Q, 21 * Q)), 'can walk to the farm beds'); assert.ok(seen.has(key(38 * Q, 0)), 'can walk to the bridge');
});
