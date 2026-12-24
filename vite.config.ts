import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
// @ts-expect-error plain module
import { stamp } from './tools/build/stamp.mjs';
/** GitHub Pages serves the docs folder of main, so that is where the build goes. Relative paths let it run at any address. */
const mark: Plugin = { name: 'source-stamp', apply: 'build', writeBundle(o) { writeFileSync(resolve(o.dir!, 'source.txt'), stamp(__dirname) + '\n'); } };
export default defineConfig({ base: './', plugins: [react(), mark], worker: { format: 'es' }, build: { outDir: 'docs', emptyOutDir: true, target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900, rollupOptions: { input: { site: resolve(__dirname, 'index.html'), play: resolve(__dirname, 'play/index.html') } } } });
