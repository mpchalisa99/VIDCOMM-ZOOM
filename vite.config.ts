import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ command }) => {
  return {
    plugins: [
      {
        name: 'suppress-vite-hmr-ws-error',
        resolveId(id) {
          if (id.includes('pwa-entry-point-loaded')) {
            return '\0stub-pwa-entry-point-loaded';
          }
          return null;
        },
        load(id) {
          if (id === '\0stub-pwa-entry-point-loaded') {
            return 'export default function registerDevSW() {};';
          }
          return null;
        },
        transform(code, id) {
          if (id.includes('vite/dist/client/client.mjs')) {
            return code
              .replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR WebSocket disabled in preview */'
              )
              .replace(
                'setupForwardConsoleHandler(transport, forwardConsole);',
                '/* Forward console disabled in preview */'
              )
              .replace(
                'else throw new SendBeforeConnectError("send was called before connect");',
                'else return;'
              )
              .replace(
                'else throw new SendBeforeConnectError("invoke was called before connect");',
                'else return undefined;'
              );
          }
          if (id.includes('pwa-entry-point-loaded')) {
            return 'export default function registerDevSW() {};';
          }
          return null;
        },
      },
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'auto',
        includeAssets: [
          'favicon.ico',
          'favicon.png',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-192x192.png',
          'pwa-maskable-512x512.png',
          'icons/icon-192x192.png',
          'icons/icon-512x512.png',
          'assets/aistudio/1794622160588_bf320b0e-picsay__1__166e4b0f.png',
          'assets/aistudio/1795761235586_bbd00e2e.jpg',
          'assets/aistudio/1792503945296_954409ac.jpg',
          'assets/aistudio/Doubao_610df45c-2cb6-4e2c-94ed-e7105329cfd8-picsay__1__56324253.png',
        ],
        manifest: {
          id: '/',
          name: 'TACTICAL VIDCOMM DISKOMLEKAU',
          short_name: 'VIDCOMM',
          description:
            'Tactical Video Teleconference (VTC) Command & Platoon Communication System DISKOMLEKAU.',
          theme_color: '#004fe1',
          background_color: '#004fe1',
          display: 'standalone',
          orientation: 'any',
          start_url: '/',
          scope: '/',
          categories: ['utilities', 'productivity', 'communications'],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/icons/icon-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/icons/icon-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallbackDenylist: [/^\/api\//],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      hmr: false,
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
