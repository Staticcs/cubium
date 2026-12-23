# Notes for whoever works on this next
- `shared/game.ts` is the only place rules live. Solo play, the server and the tests all run it. The client only sends requests.
- `shared/config.ts` holds every price, yield, fee and limit. Rerun `npm run simulate` after changing the economy.
- Gold is created in one place only: `round()`, from the daily pot. Never add another source. `tests/exploits.test.ts` checks that Gold is conserved.
- World generation in `shared/world.ts` is deterministic. Changing it moves terrain under existing builds.
- TypeScript runs directly in Node, so no enums, parameter properties or namespaces, and imports keep their `.ts` ending.
- Art must be CC0 and listed in CREDITS.md. Block textures and sounds are generated in code.
- Never ask for or store a private key. Never enable mainnet without an outside review.
- Run `npx tsc --noEmit` and `npm test` before finishing.
