// Shrinks the CC0 KayKit packs to only what the game uses. Usage: node tools/pack-models.mjs <packs dir>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, resample, mergeDocuments, unpartition, textureCompress, quantize } from '@gltf-transform/functions';
import sharp from 'sharp';
const packs = process.argv[2];
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const out = 'client/models/';
const A = `${packs}/adv/addons/kaykit_character_pack_adventures/Characters/gltf/`;
const S = `${packs}/skel/addons/kaykit_character_pack_skeletons/Characters/gltf/`;
const H = `${packs}/hex/addons/kaykit_medieval_hexagon_pack/Assets/gltf/`;
const KEEP = ['Idle', 'Running_A', 'Jump_Idle', '1H_Melee_Attack_Chop', 'Interact', 'Hit_A', 'Death_A'];
const tex = textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 90 });
async function char(src, name) {
  const doc = await io.read(src);
  const names = doc.getRoot().listAnimations().map(a => a.getName());
  if (process.env.LIST) console.log(name, names.join(','), '| nodes', doc.getRoot().listNodes().filter(n => n.getMesh()).map(n => n.getName()).join(','));
  for (const a of doc.getRoot().listAnimations()) if (!KEEP.includes(a.getName())) { a.listChannels().forEach(c=>c.dispose()); a.listSamplers().forEach(s=>s.dispose()); a.dispose(); }
  await doc.transform(resample(), prune(), dedup(), tex, quantize(), unpartition());
  await io.write(out + name + '.glb', doc);
}
await char(A + 'Knight.glb', 'knight'); await char(A + 'Barbarian.glb', 'barbarian');
await char(A + 'Mage.glb', 'mage'); await char(A + 'Rogue_Hooded.glb', 'rogue');
await char(A + 'Rogue.glb', 'scout');
if (process.env.ONLY === 'scout') process.exit(0);
await char(S + 'Skeleton_Minion.glb', 'minion'); await char(S + 'Skeleton_Warrior.glb', 'warrior');
const props = ['buildings/blue/building_market_blue','buildings/red/building_tavern_red','buildings/blue/building_blacksmith_blue','buildings/yellow/building_windmill_yellow','buildings/red/building_home_A_red','buildings/blue/building_home_B_blue','buildings/green/building_well_green','buildings/yellow/building_church_yellow',
 'decoration/props/barrel','decoration/props/crate_A_big','decoration/props/sack','decoration/props/wheelbarrow','decoration/props/flag_blue','decoration/props/flag_red','decoration/props/tent','decoration/props/weaponrack','decoration/props/resource_lumber','decoration/nature/cloud_big','decoration/nature/cloud_small','decoration/nature/tree_single_A','decoration/nature/tree_single_B','decoration/nature/rock_single_A','decoration/nature/rock_single_C'];
let base = null;
for (const p of props) {
  let d; try { d = await io.read(H + p + '.gltf'); } catch (e) { console.log('missing', p); continue; }
  const sc = d.getRoot().listScenes()[0]; const nm = p.split('/').pop();
  const g = d.createNode('P_' + nm); sc.listChildren().forEach(c => g.addChild(c)); sc.addChild(g);
  if (!base) base = d; else mergeDocuments(base, d);
}
const scenes = base.getRoot().listScenes();
for (const s of scenes.slice(1)) { s.listChildren().forEach(c => scenes[0].addChild(c)); s.dispose(); }
await base.transform(dedup(), prune(), tex, quantize(), unpartition());
await io.write(out + 'props.glb', base);
const { getBounds } = await import('@gltf-transform/core');
for (const n of scenes[0].listChildren()) { const b = getBounds(n); console.log(n.getName(), b.min.map(x=>x.toFixed(2)).join(','), b.max.map(x=>x.toFixed(2)).join(',')); }
