import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      filename: 'sw.js', // same path as FORGE v4, so its installed worker is replaced
      includeAssets: ['icon.svg', 'icon-180.png'],
      manifest: {
        id: '/', name: 'FORGE', short_name: 'FORGE', description: 'Minimal-input training and nutrition quests.',
        start_url: '/', scope: '/', display: 'standalone', orientation: 'any', background_color: '#06080E', theme_color: '#06080E',
        categories: ['fitness', 'health'],
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        importScripts: ['sw-legacy.js'], clientsClaim: true, skipWaiting: true, cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,svg,png,bin}', '**/*-latin-wght-*.woff2'], globIgnores: ['sw-legacy.js'],
        maximumFileSizeToCacheInBytes: 4_000_000,
      },
    }),
  ],
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200 },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
