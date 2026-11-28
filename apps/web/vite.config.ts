import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
  },
  resolve: {
    alias: {
      '@cat-planet/shared': resolve(__dirname, '../../packages/shared/src/index.ts'),
    },
  },
  build: {
    chunkSizeWarningLimit: 1600,
  },
});
