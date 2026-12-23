import { defineConfig } from 'vite';
import path from 'node:path';
import fs from 'node:fs';
import { ONLINE } from '../shared/config.ts';
const single = process.env.SINGLE === '1'; // SINGLE=1 builds one self-contained solo-play HTML file
export default defineConfig({
  root: import.meta.dirname, base: './',
  server: { fs: { allow: [path.resolve(import.meta.dirname, '..')] } },
  build: { outDir: single ? '../dist-single' : '../dist', emptyOutDir: true, chunkSizeWarningLimit: 3000, assetsInlineLimit: single ? 1e8 : 0, cssCodeSplit: !single, rollupOptions: single ? { output: { inlineDynamicImports: true } } : {} },
  define: { __SINGLE__: JSON.stringify(single), __SERVER__: JSON.stringify(single ? '' : process.env.VITE_SERVER_URL || (process.env.VERCEL && ONLINE ? '/api/play' : '')), __WALLET__: JSON.stringify(!single && (!!process.env.VERCEL || process.env.REQUIRE_WALLET === '1')) }, // 'same', a path on this site, or a full wss:// address
  plugins: single ? [{ name: 'inline', closeBundle() { const d = path.resolve(import.meta.dirname, '../dist-single'); let h = fs.readFileSync(d + '/index.html', 'utf8');
    h = h.replace(/<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/g, (_, f) => '<style>' + fs.readFileSync(d + '/' + f, 'utf8') + '</style>'); let js = '';
    h = h.replace(/<script type="module"[^>]*src="\.\/([^"]+)"[^>]*><\/script>/g, (_, f) => { js += '<script type="module">' + fs.readFileSync(d + '/' + f, 'utf8').replaceAll('</script', '<\\/script') + '</script>'; return ''; });
    h = h.replace('</body>', () => js + '</body>'); fs.rmSync(d + '/assets', { recursive: true, force: true }); fs.writeFileSync(d + '/index.html', h); } }] : [],
});
