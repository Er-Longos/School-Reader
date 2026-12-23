import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['icons/*.svg'],
    manifest: {
      name: 'School Reader',
      short_name: 'School Reader',
      description: 'Lettore offline di circolari e documenti scolastici',
      lang: 'it',
      theme_color: '#102a43',
      background_color: '#f4f7fb',
      display: 'standalone',
      start_url: '/',
      icons: [
        { src: '/icons/app-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icons/app-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }
      ]
    },
    workbox: {
      globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2,wasm,gz,pdf}'],
      maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
      cleanupOutdatedCaches: true,
      skipWaiting: true,
      clientsClaim: true
    }
  })]
});
