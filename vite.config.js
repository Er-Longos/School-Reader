import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['icons/*.svg'],
    manifest: {
      id: '/',
      name: 'School Reader - Circolari e calendario',
      short_name: 'School Reader',
      description: 'Leggi circolari, individua impegni e scadenze e consultali nel calendario, anche offline.',
      lang: 'it-IT',
      dir: 'ltr',
      categories: ['education', 'productivity'],
      theme_color: '#102a43',
      background_color: '#f4f7fb',
      display: 'standalone',
      orientation: 'any',
      scope: '/',
      start_url: '/',
      icons: [
        { src: '/icons/app.svg', sizes: '192x192', type: 'image/svg+xml', purpose: 'any' },
        { src: '/icons/app.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'any maskable' }
      ]
    },
    workbox: {
      globPatterns: ['**/*.{js,mjs,css,html,svg,woff2,wasm,gz}'],
      maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
      navigateFallback: '/index.html'
    }
  })]
});
