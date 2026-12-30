import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  cacheDir: 'tmp/.kart-machines-work/vite',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { host: '127.0.0.1', watch: null, hmr: false },
});
