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
      icons: [{ src: '/icons/app.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }]
    },
    workbox: {
      globPatterns: ['**/*.{js,mjs,css,html,svg,woff2,wasm,gz}'],
      maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
      cleanupOutdatedCaches: true,
      skipWaiting: true,
      clientsClaim: true
    }
  })]
});
