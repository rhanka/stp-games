// `node build.ts`: the real start command in tmp/service/real/.
import { join } from 'node:path';
import { build } from 'vite';

await build({ root: import.meta.dirname, configFile: false, envDir: false, publicDir: false, logLevel: 'warn', build: { ssr: join(import.meta.dirname, 'main.ts'), target: 'node24', outDir: join(import.meta.dirname, '../../tmp/service/real'), emptyOutDir: true } });
