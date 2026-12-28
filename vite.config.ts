import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import { APP_BRAND } from './src/config/brand';

export default defineConfig({
  plugins: [
    // The checked-in HTML also runs without a local server. Vite and Capacitor
    // always compile from the TypeScript source, even before portable/ exists.
    {
      name: 'player-source-entry',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          return html.replace('./public/favicon.png', '/favicon.png')
            .replace(/<!-- portable:start -->[\s\S]*?<!-- portable:end -->/,
              '<script type="module" src="/src/main.tsx"></script>');
        },
      },
    },
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: { globIgnores: ['radio/directory.js', '**/node_modules/**/*', 'sw.js', 'workbox-*.js'] },
      includeAssets: ['favicon.png', 'icons/app-icon-192.png', 'icons/app-icon-512.png', 'radio/*.{webp,svg}', 'fonts/*.ttf'],
      manifest: {
        name: APP_BRAND.displayName,
        short_name: APP_BRAND.shortName,
        description: APP_BRAND.description,
        theme_color: '#fff8ef',
        background_color: '#fff8ef',
        display: 'standalone',
        lang: 'zh-CN',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: '/icons/app-icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: '/icons/app-icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    css: true,
  },
});
