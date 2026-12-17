import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const base = env.VITE_BASE_PATH || './';

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', '404.html'],
        manifest: {
          name: 'Word Expansion — Personal Vocabulary Graph',
          short_name: 'Word Expansion',
          description:
            'Local-first English vocabulary knowledge graph and personal learning studio.',
          theme_color: '#0f172a',
          background_color: '#f8fafc',
          display: 'standalone',
          start_url: './',
          scope: './',
          icons: [
            {
              src: 'icon.svg',
              sizes: 'any',
              type: 'image/svg+xml',
              purpose: 'any maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}', 'data/oxford-5000-pack.json', 'data/dict/index.json'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: /\/data\/dict\/[a-z]\.json$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'wordset-local-dict-shards',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
              },
            },
            {
              urlPattern: /^https:\/\/api\.dictionaryapi\.dev\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'free-dictionary-cache',
                expiration: {
                  maxEntries: 500,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
            {
              urlPattern: /^https:\/\/api\.datamuse\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'datamuse-cache',
                expiration: {
                  maxEntries: 500,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
          ],
        },
      }),
    ],
    build: {
      target: 'es2022',
      rollupOptions: {
        output: {
          manualChunks: {
            reactflow: ['@xyflow/react'],
            elk: ['elkjs/lib/elk.bundled.js'],
            dexie: ['dexie', 'dexie-react-hooks'],
          },
        },
      },
    },
  };
});
