// Builds world geometry off the main thread, so the game never stutters while the world loads.
import { World } from '../../shared/world.ts';
import { meshChunk, meshFar, setLush, type Geo } from './mesher.ts';
import { layerOf } from './textures.ts';
let w = new World(); const post = (m: any, gs: (Geo | null)[]) => (self as any).postMessage(m, gs.flatMap(g => g ? [...Object.values(g.a).map(x => x[0].buffer), g.i.buffer] : []));
self.onmessage = ({ data: m }) => {
  if (m.t === 'layers') m.l.forEach((x: any, i: number) => { layerOf[i] = x; });
  else if (m.t === 'world') { w = new World(m.open); for (const [k, e] of m.edits) w.edits.set(k, new Map(e)); }
  else if (m.t === 'set') w.set(m.x, m.y, m.z, m.b); else if (m.t === 'open') w.openIsland(m.id); else if (m.t === 'lush') setLush(m.n);
  else if (m.t === 'chunk') { const g = meshChunk(w, m.cx, m.cz); post({ t: 'chunk', k: m.k, v: m.v, g }, [g.ground, g.built, g.clear]); }
  else if (m.t === 'far') { const g = meshFar(w, m.s); post({ t: 'far', v: m.v, g }, [g]); }
};
