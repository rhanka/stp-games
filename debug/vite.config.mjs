// Standalone debug server. The main build has no reference to this page or its data.
import { defineConfig } from 'vite';

const work = process.env.CITY_TILES_WORK_DIR ?? 'tmp/city-tiles';

export default defineConfig({
  publicDir: false,
  define: { STP_CITY_DEBUG: 'true' },
  cacheDir: `${work}/vite`,
  optimizeDeps: { noDiscovery: true, include: [] },
  build: { outDir: `${work}/debug-dist`, rolldownOptions: { input: 'debug/city-tiles.html' } },
  server: { host: '127.0.0.1', port: 4186, strictPort: true, watch: null, hmr: false },
});
