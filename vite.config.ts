import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
export default defineConfig({ base: './', plugins: [react()], worker: { format: 'es' }, build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900, rollupOptions: { input: { site: resolve(__dirname, 'index.html'), play: resolve(__dirname, 'play/index.html') } } } });
