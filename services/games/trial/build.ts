// Build the loopback trial into tmp/service/trial.
import { renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { buildRules } from './rules.ts';
import { gameCatalogue, modelAssets } from '../../../src/shell/build/plugin.ts';
import { apps } from '../../../src/shell/build/apps.ts';

const root = join(import.meta.dirname, '../../..');
const out = join(root, 'tmp/service/trial');
const site = join(out, 'site');
const { source, sha256 } = await buildRules(root);
await build({
  root, configFile: false, envDir: false, base: '/', publicDir: false, assetsInclude: modelAssets, logLevel: 'warn',
  plugins: [
    gameCatalogue(), apps(),
    {
      name: 'games-trial',
      // The trial imports Aligne 4 directly. It has no catalogue game loader.
      resolveId: (id) => id === 'virtual:game-code' ? '\0trial-game-code' : null,
      load: (id) => id === '\0trial-game-code' ? 'export default []' : null,
      transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'rules', content: sha256 }, injectTo: 'head' }],
    },
  ],
  build: { outDir: site, emptyOutDir: true, cssMinify: false, rolldownOptions: { input: join(import.meta.dirname, 'index.html') } },
});
renameSync(join(site, 'services/games/trial/index.html'), join(site, 'index.html'));
await build({
  root, configFile: false, envDir: false, publicDir: false, logLevel: 'warn',
  build: { ssr: join(import.meta.dirname, 'main.ts'), target: 'node24', outDir: join(out, 'service'), emptyOutDir: true },
});
writeFileSync(join(out, 'rooms.js'), source);
