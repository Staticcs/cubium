import path from 'node:path'; import fs from 'node:fs'; import { Connection } from '@solana/web3.js';
import { startServer } from './server.ts'; import { FileStore, SupabaseStore } from './store.ts'; import { LandShop } from './solana.ts';
const E = process.env, root = path.resolve(import.meta.dirname, '..'); let shop: LandShop | undefined;
if (E.TOKEN_MINT) { const usd = Number(E.DEVNET_TOKEN_USD || '0.001'); shop = new LandShop(new Connection(E.SOLANA_RPC || 'https://api.devnet.solana.com', 'confirmed') as any, { mint: E.TOKEN_MINT, pool: E.POOL_WALLET || '', ops: E.OPS_WALLET || '', price: () => usd > 0 ? usd : null }); await shop.init(); }
if (!!E.SUPABASE_URL !== !!E.SUPABASE_SERVICE_KEY) throw new Error('Set both SUPABASE_URL and SUPABASE_SERVICE_KEY, or neither.');
const store = E.SUPABASE_URL ? new SupabaseStore(E.SUPABASE_URL, E.SUPABASE_SERVICE_KEY!) : new FileStore(E.DATA_FILE || path.join(root, 'data/world.json')); const dist = path.join(root, 'dist');
const s = await startServer({ store, port: Number(E.PORT || 8787), origins: E.ALLOWED_ORIGINS?.split(',').map(x => x.trim()).filter(Boolean), origin: E.PUBLIC_ORIGIN, trustProxy: E.TRUST_PROXY === '1', needWallet: E.REQUIRE_WALLET === '1', shop, dist: fs.existsSync(dist) ? dist : undefined });
let ending = false; for (const x of ['SIGINT', 'SIGTERM'] as const) process.on(x, async () => { if (ending) return; ending = true; await s.stop(); process.exit(0); });
