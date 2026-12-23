// Saves only the rows that changed. File storage for local use, Supabase when its two variables are set.
import fs from 'node:fs'; import path from 'node:path';
export interface Store { load(): Promise<Record<string, any>>; save(up: Record<string, any>, del: string[]): Promise<void> }
export class FileStore implements Store {
  data: Record<string, any> = {}; file: string; constructor(file: string) { this.file = file; }
  async load() { try { this.data = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch (e: any) { if (e.code !== 'ENOENT') throw new Error('Save file is damaged, refusing to start: ' + e.message); } return structuredClone(this.data); }
  async save(up: Record<string, any>, del: string[]) { Object.assign(this.data, up); for (const k of del) delete this.data[k]; fs.mkdirSync(path.dirname(this.file), { recursive: true }); const t = this.file + '.tmp', f = fs.openSync(t, 'w'); fs.writeSync(f, JSON.stringify(this.data)); fs.fsyncSync(f); fs.closeSync(f); fs.renameSync(t, this.file); }
}
export class SupabaseStore implements Store {
  url: string; h: Record<string, string>;
  constructor(url: string, key: string) { this.url = url.replace(/\/$/, '') + '/rest/v1/game_kv'; this.h = { apikey: key, authorization: 'Bearer ' + key, 'content-type': 'application/json' }; }
  async load() { const o: Record<string, any> = {}; let after = ''; for (;;) { const r = await fetch(`${this.url}?select=key,value&order=key.asc&limit=1000${after ? '&key=gt.' + encodeURIComponent('"' + after + '"') : ''}`, { headers: this.h }); if (!r.ok) throw new Error('Supabase load failed: ' + r.status); const a = await r.json() as { key: string; value: any }[]; for (const x of a) o[x.key] = x.value; if (a.length < 1000) return o; after = a.at(-1)!.key; } }
  async save(up: Record<string, any>, del: string[]) {
    const rows = Object.entries(up).map(([key, value]) => ({ key, value })); const r = await fetch(this.url.replace('/game_kv', '/rpc/game_save'), { method: 'POST', headers: this.h, body: JSON.stringify({ ups: rows, dels: del }) }); if (!r.ok) throw new Error('Supabase save failed: ' + r.status + ' ' + (await r.text()).slice(0, 200));
  }
}
export class Saver {
  last = new Map<string, string>(); store: Store; busy: Promise<void> = Promise.resolve(); constructor(s: Store) { this.store = s; }
  prime(o: Record<string, any>) { for (const k in o) this.last.set(k, JSON.stringify(o[k])); }
  // Calls queue up, so a later save can never be overtaken by an earlier one.
  flush(get: () => Record<string, any>) { const run = async () => { const o = get(), up: Record<string, any> = {}, str = new Map<string, string>(); for (const k in o) { const s = JSON.stringify(o[k]); if (this.last.get(k) !== s) { up[k] = JSON.parse(s); str.set(k, s); } } const del = [...this.last.keys()].filter(k => !(k in o)); if (!str.size && !del.length) return; await this.store.save(up, del); for (const [k, s] of str) this.last.set(k, s); for (const k of del) this.last.delete(k); }; const p = this.busy.then(run); this.busy = p.catch(() => {}); return p; }
}
