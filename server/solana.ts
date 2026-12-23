// Token land purchases, devnet only. The server holds no private keys: players pay by burning half and sending the rest
// straight to the prize and operations wallets in one transaction, and the server checks that transaction on chain.
import { Connection, Keypair, PublicKey, Transaction, TransactionInstruction, type VersionedTransactionResponse } from '@solana/web3.js';
import { createBurnCheckedInstruction, createTransferCheckedInstruction, createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync, getMint, decodeInstruction, TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID, TokenInstruction } from '@solana/spl-token';
import { randomUUID } from 'node:crypto';
export const DEVNET = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
export const MEMO = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
export const SPLIT = { burn: 50, pool: 30, ops: 20 };
export type Quote = { id: string; player: string; wallet: string; plot: number; usd: number; price: number; raw: string; burn: string; pool: string; ops: string; ref: string; at: number; until: number; hold: number; sig?: string };
export type Chain = Pick<Connection, 'getGenesisHash' | 'getLatestBlockhash' | 'getAccountInfo' | 'getSignaturesForAddress'> & { getTransaction(sig: string, o: any): Promise<VersionedTransactionResponse | null> };
export class PriceFeed { // lower of live price and 30-minute average, so a pump never makes land cheaper
  s: { t: number; p: number }[] = []; add(p: number, t = Date.now()) { if (!(p > 0) || !Number.isFinite(p)) return; this.s.push({ t, p }); this.s = this.s.filter(x => x.t > t - 1800_000); }
  get(t = Date.now()) { const l = this.s.at(-1); if (!l || t - l.t > 300_000) return null; const a = this.s.reduce((x, y) => x + y.p, 0) / this.s.length; return Math.min(l.p, a); }
}
export class LandShop {
  c: Chain; mint: PublicKey; pool: PublicKey; ops: PublicKey; price: () => number | null; program = TOKEN_PROGRAM_ID; dec = 6; ready = false;
  constructor(c: Chain, o: { mint: string; pool: string; ops: string; price: () => number | null }) { this.c = c; this.mint = new PublicKey(o.mint); this.pool = new PublicKey(o.pool); this.ops = new PublicKey(o.ops); this.price = o.price; if (this.pool.equals(this.ops)) throw new Error('POOL_WALLET and OPS_WALLET must be different wallets.'); }
  async init() { const g = await this.c.getGenesisHash(); if (g !== DEVNET) throw new Error('This build only runs land purchases on devnet. Get the payment code reviewed before changing that.'); const a = await this.c.getAccountInfo(this.mint); if (!a) throw new Error('TOKEN_MINT was not found on devnet.'); if (a.owner.equals(TOKEN_2022_PROGRAM_ID)) this.program = TOKEN_2022_PROGRAM_ID; else if (!a.owner.equals(TOKEN_PROGRAM_ID)) throw new Error('TOKEN_MINT is not a token.'); this.dec = (await getMint(this.c as any, this.mint, 'confirmed', this.program)).decimals; this.ready = true; }
  ata(o: PublicKey) { return getAssociatedTokenAddressSync(this.mint, o, true, this.program); }
  async quote(player: string, wallet: string, plot: number, usd: number, now = Date.now()): Promise<{ q: Quote; tx: string }> {
    const price = this.price(); if (!this.ready || !price) throw new Error('No fresh token price right now. Try again in a minute.');
    const raw = BigInt(Math.ceil(usd / price * 1e6)) * 10n ** BigInt(this.dec) / 1_000_000n; if (raw < 100n) throw new Error('Price error.'); const burn = raw * BigInt(SPLIT.burn) / 100n, pool = raw * BigInt(SPLIT.pool) / 100n, ops = raw - burn - pool; const ref = Keypair.generate().publicKey; const w = new PublicKey(wallet);
    const q: Quote = { id: randomUUID(), player, wallet, plot, usd, price, raw: String(raw), burn: String(burn), pool: String(pool), ops: String(ops), ref: ref.toBase58(), at: now, until: now + 60_000, hold: now + 180_000 };
    const { blockhash, lastValidBlockHeight } = await this.c.getLatestBlockhash('confirmed'); const from = this.ata(w), P = this.program; const tx = new Transaction({ feePayer: w, blockhash, lastValidBlockHeight });
    const pay = createTransferCheckedInstruction(from, this.mint, this.ata(this.pool), w, pool, this.dec, [], P); pay.keys.push({ pubkey: ref, isSigner: false, isWritable: false });
    tx.add(createAssociatedTokenAccountIdempotentInstruction(w, this.ata(this.pool), this.pool, this.mint, P), createAssociatedTokenAccountIdempotentInstruction(w, this.ata(this.ops), this.ops, this.mint, P), createBurnCheckedInstruction(from, this.mint, w, burn, this.dec, [], P), pay, createTransferCheckedInstruction(from, this.mint, this.ata(this.ops), w, ops, this.dec, [], P), new TransactionInstruction({ programId: MEMO, keys: [{ pubkey: w, isSigner: true, isWritable: false }], data: Buffer.from('cubium:' + q.id) }));
    return { q, tx: tx.serialize({ requireAllSignatures: false }).toString('base64') };
  }
  // null = not on chain yet, string = refused, true = paid
  async check(q: Quote, sig: string): Promise<true | string | null> { const t = await this.c.getTransaction(sig, { commitment: 'finalized', maxSupportedTransactionVersion: 0 }); return t ? this.verify(q, t) : null; }
  verify(q: Quote, t: Pick<VersionedTransactionResponse, 'transaction' | 'meta'>): true | string {
    if (!t.meta || t.meta.err) return 'The transaction failed on chain.'; const m = t.transaction.message; if ((m as any).addressTableLookups?.length) return 'Unexpected transaction format.'; const keys = m.staticAccountKeys, n = m.header.numRequiredSignatures; const k = (i: number) => keys[i];
    const w = new PublicKey(q.wallet), from = this.ata(w), want = { burn: BigInt(q.burn), pool: BigInt(q.pool), ops: BigInt(q.ops) }; const got = { burn: 0n, pool: 0n, ops: 0n }; let memo = false;
    for (const ci of m.compiledInstructions) { const pid = k(ci.programIdIndex); const ins = new TransactionInstruction({ programId: pid, keys: ci.accountKeyIndexes.map(i => ({ pubkey: k(i), isSigner: i < n, isWritable: m.isAccountWritable(i) })), data: Buffer.from(ci.data) });
      if (pid.equals(MEMO)) { if (ins.data.toString() === 'cubium:' + q.id && ins.keys[0]?.pubkey.equals(w) && ins.keys[0].isSigner) memo = true; continue; } if (!pid.equals(this.program)) continue; let d: any; try { d = decodeInstruction(ins, this.program); } catch { continue; }
      const kind = d.data.instruction; if (kind !== TokenInstruction.BurnChecked && kind !== TokenInstruction.TransferChecked) continue; if (!d.keys.mint.pubkey.equals(this.mint)) continue; const auth = d.keys.owner.pubkey, src = kind === TokenInstruction.BurnChecked ? d.keys.account.pubkey : d.keys.source.pubkey; if (!auth.equals(w) || !d.keys.owner.isSigner || !src.equals(from)) continue;
      if (kind === TokenInstruction.BurnChecked) got.burn += d.data.amount; else if (d.keys.destination.pubkey.equals(this.ata(this.pool))) got.pool += d.data.amount; else if (d.keys.destination.pubkey.equals(this.ata(this.ops))) got.ops += d.data.amount; }
    if (!memo) return 'This payment does not belong to this purchase.'; if (got.burn < want.burn || got.pool < want.pool || got.ops < want.ops) return 'The payment amount is wrong.';
    // what actually arrived, in case the token charges a transfer fee
    const delta = (a: PublicKey) => { const i = keys.findIndex(x => x.equals(a)); const f = (l: any) => BigInt(l?.find((b: any) => b.accountIndex === i && b.mint === this.mint.toBase58())?.uiTokenAmount.amount || 0); return f(t.meta!.postTokenBalances) - f(t.meta!.preTokenBalances); }; if (delta(this.ata(this.pool)) < want.pool || delta(this.ata(this.ops)) < want.ops) return 'The full amount did not arrive.'; return true;
  }
  async find(q: Quote) { const s = await this.c.getSignaturesForAddress(new PublicKey(q.ref), { limit: 5 }, 'finalized'); return s.filter(x => !x.err).map(x => x.signature); }
}
