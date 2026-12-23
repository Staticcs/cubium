// Works with Phantom, Solflare and Backpack through their injected providers.
import { Transaction } from '@solana/web3.js';
import { Buffer } from 'buffer';
(globalThis as any).Buffer ||= Buffer;
import { chosen } from './connect.ts';
const provider = () => { const w = window as any; const p = chosen()?.raw || w.phantom?.solana || w.solflare || w.backpack?.solana || w.solana; if (!p) throw new Error('This wallet cannot buy land yet. Use Phantom, Solflare or Backpack.'); return p; };
let waiting: ((m: any) => void) | null = null; export const onQuote = (m: any) => { waiting?.(m); waiting = null; };
export async function buy(plot: number, S: any) {
  const p = provider(); if (!S.you.wallet) throw new Error('Sign in with your wallet first. Reload and choose Sign in with wallet.'); if (!p.publicKey) await p.connect(); if (String(p.publicKey) !== S.you.wallet) throw new Error('Switch your wallet to the one you signed in with.');
  const m = await new Promise<any>((ok, no) => { waiting = ok; S.send({ t: 'quote', plot }); setTimeout(() => { if (waiting === ok) { waiting = null; no(new Error('No quote yet. Check the message on screen.')); } }, 12000); });
  const n = Number(m.q.raw) / 10 ** m.q.dec; const { toast } = await import('./ui.ts'); toast(`$${m.q.usd} is ${n.toLocaleString(undefined, { maximumFractionDigits: 2 })} test tokens. Approve it in your wallet.`);
  await p.signAndSendTransaction(Transaction.from(Buffer.from(m.tx, 'base64'))); toast('Sent. Your plot appears once the network finalizes it, usually within a minute.');
}
