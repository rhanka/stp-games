// Standalone debug server. The main build has no reference to this page or its data.
import { defineConfig } from 'vite';

const city = process.env.CITY_TILES_WORK_DIR;
const work = city ?? 'tmp/city-tiles';

export default defineConfig(({ configLoader }) => ({
  publicDir: false,
  define: { STP_CITY_DEBUG: 'true' },
  cacheDir: configLoader === 'native' ? 'tmp/.kart-machines-work/vite' : `${work}/vite`,
  optimizeDeps: { noDiscovery: true, include: [] },
  build: { outDir: `${work}/debug-dist`, rolldownOptions: { input: 'debug/city-tiles.html' } },
  server: { host: '127.0.0.1', watch: null, hmr: false, ...(configLoader !== 'native' && { port: 4186, strictPort: true }) },
}));
