import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Cat Planet — A Little Universe for Your Cat',
        short_name: 'Cat Planet',
        description: 'Create a beautiful miniature 3D world inspired by the cat you love.',
        theme_color: '#0a0d16',
        background_color: '#0a0d16',
        display: 'standalone',
        start_url: '.',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        runtimeCaching: [
          {
            // self-hosted variable fonts — immutable per content hash
            urlPattern: /\.woff2$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'cp-fonts',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
          {
            // planet thumbnails — immutable per content hash
            urlPattern: /\/thumbs\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'cp-thumbs',
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 },
              rangeRequests: true,
            },
          },
          {
            // read-only API — stale-while-revalidate keeps the feed & starfield warm offline
            urlPattern: /\/(planets\/(feed|starfield)|planets\/[^/]+\/comments|me\/(cats|planets)|u\/[^/]+)$/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'cp-api',
              expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 },
              backgroundSync: { name: 'cp-api-queue', options: { maxRetentionTime: 24 * 60 } },
            },
          },
        ],
      },
    }),
  ],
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
