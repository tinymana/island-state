import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
// @ts-expect-error plain module
import { stamp } from './tools/build/stamp.mjs';
// @ts-expect-error plain module
import { front, fronts } from './tools/build/front.mjs';
const at = (p: string) => resolve(__dirname, p);
/** Records which source the build came from, and writes the root pages. All paths are relative, so any address works. */
const publish: Plugin = { name: 'publish', apply: 'build', writeBundle: { sequential: true, order: 'post', handler() {
  writeFileSync(at('docs/source.txt'), stamp(__dirname) + '\n'); writeFileSync(at('.nojekyll'), '');
  for (const p of fronts) { mkdirSync(dirname(at(p)), { recursive: true }); writeFileSync(at(p), front(p, readFileSync(at('docs/' + p), 'utf8'))); }
} } };
export default defineConfig({ root: at('src'), publicDir: at('public'), base: './', plugins: [react(), publish], worker: { format: 'es' }, build: { outDir: at('docs'), emptyOutDir: true, target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900, rollupOptions: { input: { site: at('src/index.html'), play: at('src/play/index.html') } } } });
