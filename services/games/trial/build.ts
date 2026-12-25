// `npm run families`: builds the site with the accounts of the service, the rules and the trial of the service in e2e-output/families/, then starts it.
// `--build` only builds.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build, type Plugin } from 'vite';
import { buildRules } from '../../../src/shell/build/rules.ts';

const root = join(import.meta.dirname, '../../..');
const out = join(root, 'e2e-output/families');
const { source, sha256 } = await buildRules(root);
const provided: Plugin = {
  name: 'stp-games:families',
  enforce: 'pre',
  resolveId(id, importer) {
    if (id.endsWith('/duo/stop')) return join(root, 'src/duo/trial/stop.ts');
    if (id.endsWith('/duo/open')) return join(root, 'src/duo/trial/open.ts');
    return id === './pages' && importer?.endsWith('/duo/trial/open.ts') ? join(import.meta.dirname, 'pages.ts') : null;
  },
  transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'rules', content: sha256 }, injectTo: 'head' }],
};
process.env.NODE_ENV = 'production';
await build({ root, logLevel: 'warn', plugins: [provided], build: { outDir: join(out, 'site'), emptyOutDir: true } });
await build({ root, configFile: false, publicDir: false, logLevel: 'warn', build: { ssr: join(import.meta.dirname, 'main.ts'), target: 'node24', outDir: join(out, 'service'), emptyOutDir: true } });
writeFileSync(join(out, 'rooms.js'), source);
writeFileSync(join(out, 'service/package.json'), '{"type":"module"}\n'); // it starts from any folder
if (!process.argv.includes('--build')) {
  const service = spawn(process.execPath, [join(out, 'service/main.js'), '--trial', out, '--here'], { stdio: 'inherit' });
  service.once('exit', (code) => process.exit(code ?? 1));
}
