import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

interface BuildInfoData {
  version: string;
  buildNumber: number;
  date: string;
}

function readBuildInfoFile(): BuildInfoData {
  const buildInfoPath = path.resolve(__dirname, 'src/data/buildInfo.json');
  try {
    const raw = fs.readFileSync(buildInfoPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<BuildInfoData>;
    const current = Number(parsed.buildNumber);
    return {
      version:
        typeof parsed.version === 'string' && parsed.version.trim()
          ? parsed.version.trim()
          : 'v1.05',
      buildNumber: Number.isFinite(current) && current >= 1 ? Math.floor(current) : 1,
      date:
        typeof parsed.date === 'string' && parsed.date.trim()
          ? parsed.date.trim()
          : '25/12/26',
    };
  } catch {
    return {version: 'v1.05', buildNumber: 1, date: '25/12/26'};
  }
}

function incrementBuildInfoOnBuild(): BuildInfoData {
  const buildInfoPath = path.resolve(__dirname, 'src/data/buildInfo.json');
  try {
    const raw = fs.readFileSync(buildInfoPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<BuildInfoData>;
    const current = Number(parsed.buildNumber);
    const nextBuildNumber =
      Number.isFinite(current) && current >= 0 ? Math.floor(current) + 1 : 1;
    const nextData: BuildInfoData = {
      version:
        typeof parsed.version === 'string' && parsed.version.trim()
          ? parsed.version.trim()
          : 'v1.05',
      buildNumber: nextBuildNumber,
      date:
        typeof parsed.date === 'string' && parsed.date.trim()
          ? parsed.date.trim()
          : '25/12/26',
    };
    fs.writeFileSync(buildInfoPath, `${JSON.stringify(nextData, null, 2)}\n`, 'utf-8');
    return nextData;
  } catch {
    return readBuildInfoFile();
  }
}

export default defineConfig(({command}) => {
  const activeBuildInfo =
    command === 'build' ? incrementBuildInfoOnBuild() : readBuildInfoFile();
  const builtAt = Date.now();
  const appBuildId =
    command === 'build'
      ? `${activeBuildInfo.version}-b${String(activeBuildInfo.buildNumber).padStart(3, '0')}-${builtAt}`
      : 'dev';
  return {
    define: {
      __APP_BUILD_ID__: JSON.stringify(appBuildId),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'Canasta • Hand and Foot 1.05',
          short_name: 'Canasta',
          description:
            'Playable iPhone-first Canasta Hand and Foot card game built around the Rimouski scoring rules.',
          theme_color: '#082A1A',
          background_color: '#082A1A',
          display: 'standalone',
          start_url: '/',
          scope: '/',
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
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          // Never serve stale precached index.html Cache-First on iOS Home Screen shortcuts.
          // Navigations use NetworkFirst below (with 3s timeout offline fallback) and never intercept /__/.
          navigateFallback: null,
          globPatterns: [
            'assets/**/*.{js,css,ico,png,webp,svg,woff,woff2}',
            'src/assets/**/*.{png,webp,svg}',
          ],
          globIgnores: ['assets/aistudio/**', 'version.json'],
          runtimeCaching: [
            {
              urlPattern: ({request, url}) =>
                request.mode === 'navigate' && !url.pathname.startsWith('/__/'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'app-shell-html',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 6,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  // Only cache clean 200 HTML responses; never cache auth redirects or opaque errors.
                  statuses: [200],
                },
              },
            },
            {
              urlPattern: /\/version\.json(?:\?.*)?$/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /\/assets\/aistudio\/.*\.(?:png|jpe?g|webp|svg)$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'avatar-assets-cache',
                expiration: {
                  maxEntries: 64,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          // vite-plugin-pwa's registerDevSW calls import.meta.hot.send(), which throws
          // in @vite/client when HMR is disabled via DISABLE_HMR=true.
          // Production builds always generate the full Workbox SW and manifest regardless.
          enabled: process.env.DISABLE_HMR !== 'true',
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          if (fs.existsSync(distDir)) {
            const versionPayload = {
              buildId: appBuildId,
              version: activeBuildInfo.version,
              buildNumber: activeBuildInfo.buildNumber,
              date: activeBuildInfo.date,
              builtAt,
            };
            fs.writeFileSync(
              path.resolve(distDir, 'version.json'),
              `${JSON.stringify(versionPayload, null, 2)}\n`,
              'utf-8'
            );
          }
        },
      },
    ],
    build: {
      assetsInlineLimit: 16384,
    },
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
