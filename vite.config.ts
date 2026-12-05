import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['goalstream.svg'],
      manifest: {
        name: 'GoalStream Football',
        short_name: 'GoalStream',
        description: 'Your home for football scores, fixtures and news.',
        theme_color: '#090d16',
        background_color: '#090d16',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: '/goalstream.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }
        ]
      },
      workbox: {
        navigateFallback: '/index.html',
        // HLS.js is loaded only after an approved broadcast is selected.
        // Do not download its large lazy chunk during PWA installation/startup.
        globIgnores: ['**/VideoPlayer-*.js']
      }
    })
  ]
})