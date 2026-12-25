// `node build.ts`: the service as one script in dist/.
import { join } from 'node:path';
import { build } from 'vite';

await build({ root: import.meta.dirname, configFile: false, publicDir: false, logLevel: 'warn', build: { ssr: join(import.meta.dirname, 'main.ts'), target: 'node24', outDir: 'dist', emptyOutDir: true } });
