// Packs the multiplayer server into one file for Vercel. Runs during install there, before the function is built.
import { build } from 'esbuild';
await build({ entryPoints: ['server/vercel.ts'], outfile: '.server/play.mjs', bundle: true, platform: 'node', format: 'esm', target: 'node22', define: { __BUILD__: JSON.stringify(Date.now().toString(36) + Math.random().toString(36).slice(2, 6)) }, external: ['bufferutil', 'utf-8-validate'], banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" }, logLevel: 'info' });
