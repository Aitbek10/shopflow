import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // Dev-only proxy target: the Docker Compose nginx (which fronts the FastAPI app) by default.
  // Read from the shell or from frontend/.env* files (Vite doesn't load those into process.env).
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const proxyTarget = process.env.VITE_PROXY_TARGET || env.VITE_PROXY_TARGET || 'http://localhost';

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': { target: proxyTarget, changeOrigin: true },
        '/docs': { target: proxyTarget, changeOrigin: true },
      },
    },
    preview: {
      proxy: {
        '/api': { target: proxyTarget, changeOrigin: true },
        '/docs': { target: proxyTarget, changeOrigin: true },
      },
    },
    build: {
      sourcemap: false,
      target: 'es2022',
      // three.js (about 600 kB, 160 kB compressed) is part of the 3D worker, a file of its own loaded only for the scenes.
      chunkSizeWarningLimit: 700,
    },
    test: {
      environment: 'jsdom',
      // Unit tests only: e2e/ belongs to Playwright (npm run test:e2e).
      include: ['src/**/*.test.{ts,tsx}'],
      globals: true,
      setupFiles: ['./src/test/setup.ts'],
      // Styles are empty in tests, except the design tokens: lib/theme.test.ts compares the themes.
      css: { include: [/tokens\.css/], modules: { classNameStrategy: 'non-scoped' } },
      restoreMocks: true,
      env: { VITE_CURRENCY: 'RUB' },
    },
  };
});
