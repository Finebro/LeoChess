import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { offline } from './plugins/offline.ts';

// Relative base: the same build works at /LeoChess/next/ on GitHub Pages and inside Capacitor.
export default defineConfig({
  base: './',
  plugins: [react(), offline()],
  build: { target: 'es2022', sourcemap: true, chunkSizeWarningLimit: 900 },
  worker: { format: 'es' },
});
