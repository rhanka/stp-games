// Standalone debug server. The main build has no reference to this page or its data.
import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  define: { STP_CITY_DEBUG: 'true' },
  cacheDir: 'tmp/city-tiles/vite',
  optimizeDeps: { noDiscovery: true, include: [] },
  build: { outDir: 'tmp/city-tiles/debug-dist', rolldownOptions: { input: 'debug/city-tiles.html' } },
  server: { host: '127.0.0.1', port: 4186, strictPort: true, watch: null, hmr: false },
});
