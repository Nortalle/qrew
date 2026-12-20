import optimizeLocales from '@react-aria/optimize-locales-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves a project site under /qrew/ (ADR-0020); the deployment
// gives the site's own path, which a custom domain empties.
const base = `${process.env['QREW_BASE_PATH'] ?? '/qrew'}/`;

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    // Only React Aria's strings for the catalogs' languages (ADR-0012, DR-14).
    { ...optimizeLocales.vite({ locales: ['en-US', 'fr-FR'] }), enforce: 'pre' },
    VitePWA({
      // A new version waits for the next start (ADR-0019, DR-09).
      registerType: 'prompt',
      injectRegister: false,
      // The precache pattern below already takes every file, the icons included.
      includeManifestIcons: false,
      // For Qrew installed on the home screen (ADR-0019, SC-31).
      manifest: {
        name: 'Qrew',
        short_name: 'Qrew',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#FFFFFF',
        theme_color: '#FFFFFF',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      // Every file of the build, whatever its type (ADR-0019).
      workbox: { globPatterns: ['**/*'] },
    }),
  ],
});
