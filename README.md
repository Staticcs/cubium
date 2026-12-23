# Cubium

A blocky multiplayer farming and building game on floating islands. Runs in the browser on desktop and phones.

## Run it
Needs Node 22.18 or newer.

```bash
npm install
VITE_SERVER_URL=same npm run build   # game client into dist/
npm run server                       # http://localhost:8787, world saved in data/world.json
```

- `npm test` runs the rule, server, payment and exploit tests.
- `npm run simulate` runs the economy simulation (`node tools/simulate.ts 1000 90` for 1,000 players over 90 days).
- `npm run build:single` makes one solo-play HTML file in `dist-single/`.
- `npm run dev` starts the client with live reload (solo play).

## Put it online
**Vercel (what cubium.vercel.app uses):** pushing to `main` builds the game and the multiplayer server together. `api/play.js` is the server, packed from `server/vercel.ts`. The world is saved in a private Blob store connected to the project (`BLOB_READ_WRITE_TOKEN` is set by Vercel). Vercel starts and stops servers by itself, so `server/home.ts` makes sure exactly one of them owns the world at a time. Preview builds use their own separate world. Players must connect a Solana wallet and sign a free text message to play; the wallet is their account.

**Any always-on host (Railway and similar):** run `server/schema.sql` in a Supabase project, copy the settings from `.env.example` (add `REQUIRE_WALLET=1`, also at build time, to require wallets) and deploy the `Dockerfile`. Run exactly one instance: the world lives in that server's memory.

## Token land (devnet only)
Set `TOKEN_MINT`, `POOL_WALLET` and `OPS_WALLET` to a devnet mint and two public wallet addresses. The server never needs a private key. A buyer signs one transaction that burns 50% and sends 30% to the prize wallet and 20% to operations. The server grants the plot after the network finalizes it, even if the buyer closed the tab. The server refuses to start land sales on any network except devnet.

`DEVNET_TOKEN_USD` is a fixed test price. `PriceFeed` in `server/solana.ts` has the "lower of live and 30-minute average" rule, but it is not connected to a live price source yet.

## Before real money
- Have someone who knows Solana review `server/solana.ts` and `server/server.ts`.
- Get legal advice on land that earns, and on prizes.
- Keep Gold-for-token selling off until bots are under control. See the simulation.

## Not built yet
Weekly contest payouts, free starter plots, plot resale between players, token cosmetics, Gold-for-token sales, bot detection beyond rate limits, admin and moderation tools (chat and names only have an automatic word filter).
