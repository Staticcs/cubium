// Works with Phantom, Solflare and Backpack through their injected providers.
import { Transaction } from '@solana/web3.js';
import { Buffer } from 'buffer';
(globalThis as any).Buffer ||= Buffer;
const provider = () => { const w = window as any; const p = w.phantom?.solana || w.solflare || w.backpack?.solana || w.solana; if (!p) throw new Error('No Solana wallet found. Install Phantom, Solflare or Backpack.'); return p; };
export async function login(server: string) {
  const p = provider(); const r = await p.connect(); const wallet = String(r?.publicKey || p.publicKey);
  // this connection stays open while you sign, so the server keeps the code it gave you
  const ask = () => new Promise<any>((ok, no) => { const ws = new WebSocket(server); const t = setTimeout(() => { ws.close(); no(new Error('The server did not answer.')); }, 15_000); ws.onopen = () => ws.send('{"t":"nonce"}'); ws.onerror = () => no(new Error('Could not reach the server.')); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'nonce') { clearTimeout(t); ok({ ...m, ws }); } else if (m.t === 'busy' || m.t === 'moved') { clearTimeout(t); ws.close(); ok(null); } }; });
  let got: any = null; for (let i = 0; i < 12 && !got; i++) { got = await ask(); if (!got) await new Promise(f => setTimeout(f, 400)); } if (!got) throw new Error('The online world is busy right now. Try again in a minute.'); const { nonce, text, ws } = got; setTimeout(() => ws.close(), 60_000);
  const s = await p.signMessage(new TextEncoder().encode(text), 'utf8'); const b = s.signature || s; return { wallet, nonce, sig: Buffer.from(b).toString('base64') };
}
let waiting: ((m: any) => void) | null = null; export const onQuote = (m: any) => { waiting?.(m); waiting = null; };
export async function buy(plot: number, S: any) {
  const p = provider(); if (!S.you.wallet) throw new Error('Sign in with your wallet first. Reload and choose Sign in with wallet.'); if (!p.publicKey) await p.connect(); if (String(p.publicKey) !== S.you.wallet) throw new Error('Switch your wallet to the one you signed in with.');
  const m = await new Promise<any>((ok, no) => { waiting = ok; S.send({ t: 'quote', plot }); setTimeout(() => { if (waiting === ok) { waiting = null; no(new Error('No quote yet. Check the message on screen.')); } }, 12000); });
  const n = Number(m.q.raw) / 10 ** m.q.dec; const { toast } = await import('./ui.ts'); toast(`$${m.q.usd} is ${n.toLocaleString(undefined, { maximumFractionDigits: 2 })} test tokens. Approve it in your wallet.`);
  await p.signAndSendTransaction(Transaction.from(Buffer.from(m.tx, 'base64'))); toast('Sent. Your plot appears once the network finalizes it, usually within a minute.');
}
