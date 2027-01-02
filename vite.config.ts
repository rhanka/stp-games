import { execFileSync } from 'node:child_process';
import type { Plugin } from 'vite';
import { configDefaults, defineConfig } from 'vitest/config';
import UnitSequencer from './e2e/unit-sequencer.ts';
import { securityHeaders } from './src/pwa/headers.ts';
import { publishLicences } from './src/pwa/licencesBuild.ts';
import { serviceWorker } from './src/pwa/plugin.ts';
import { publishPrivacyPages } from './src/pwa/privacyBuild.ts';
import { versionMeta } from './src/pwa/version.ts';
import { gameCode } from './src/shell/build/code.ts';
import { appIds, apps } from './src/shell/build/apps.ts';
import { gamesListFile } from './src/shell/build/gamesList.ts';
import { pageCode } from './src/shell/build/pageCode.ts';
import { gameCatalogue, modelAssets } from './src/shell/build/plugin.ts';
import { shellLanguages } from './src/shell/build/languages.ts';
import { leanShaders } from './src/shell/build/shaders.ts';
import { leanSheets } from './src/shell/build/sheets.ts';
import { stories } from './src/shell/build/stories.ts';
import { usedVariables } from './src/shell/build/variables.ts';

/** Commit and time of the commit, never the present time: the same commit gives the same build. */
function gitVersion() {
  try {
    return execFileSync('git', ['log', '-1', '--no-show-signature', '--format=%H %ct'], {
      cwd: import.meta.dirname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return undefined; // no git, or no repository
  }
}

const catalogue = gameCatalogue();

// Check the emitted graph. Acyclic source modules can still form a cycle when grouped into chunks.
const kartChunkImports: Plugin = {
  name: 'stp-games:kart-chunk-imports',
  generateBundle(_options, bundle) {
    const checked = new Set<string>();
    const visiting = new Set<string>();
    const check = (file: string) => {
      if (visiting.has(file)) this.error(`Circular kart chunk imports: ${[...visiting, file].join(' -> ')}`);
      const chunk = bundle[file];
      if (checked.has(file) || chunk?.type !== 'chunk') return;
      visiting.add(file);
      chunk.imports.forEach(check);
      visiting.delete(file);
      checked.add(file);
    };
    for (const chunk of Object.values(bundle)) {
      if (chunk.type === 'chunk' && Object.keys(chunk.modules).some(id => id.includes('/src/games/degringolade/'))) {
        check(chunk.fileName);
      }
    }
  },
};
/** The noise of the package is our core random: materials get it from there, so it stands once, in the page. */
const sceneRandom = {
  name: 'stp-games:scene-random',
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    if (!/@sentropic\/scene\/dist\/[^/]+\.js$/.test(id) || !code.includes('./random.js')) return null;
    const ours = code.replace("from './random.js'", `from '${import.meta.dirname}/src/core/random.ts'`);
    // A new form of this import would bring a second copy without a word.
    if (ours.includes('./random.js')) throw new Error(`${id}: its import of random.js is not the one replaced here`);
    return ours;
  },
};
/** Games whose unit tests run, beside all the shared ones; none named for every game (e2e/units.ts). */
const tested = (process.env.TEST_GAMES ?? '').split(',').filter(Boolean);

export default defineConfig({
  base: './',
  // This build-wide opt-in currently controls the Flipper purchase integration.
  define: { 'import.meta.env.VITE_FLIPPER_PLAY_BILLING': JSON.stringify(process.env.VITE_PLAY_BILLING === '1' ? '1' : '0') },
  assetsInclude: modelAssets,
  // STP_VERSION="<commit> <seconds since the epoch>" replaces what git says.
  plugins: [sceneRandom, kartChunkImports, versionMeta(process.env.STP_VERSION, gitVersion()), shellLanguages(), stories(), gameCode(), catalogue, apps(), gamesListFile(), usedVariables(), leanSheets(), leanShaders(), publishPrivacyPages(appIds), publishLicences(), serviceWorker(catalogue.cards)],
  build: {
    target: 'es2022',
    // The builder of the cities in a file of its own, as the 3D part: src/pwa/packs.ts counts it once. A place and its look are parts of a game.
    // The parts of the pinball need its kit, and what the kart race loads later needs the race: without a file of its own, the bundler cuts the game in two that compress less well, with the list of all they exchange.
    // Put the machines with the helpers they use at module initialization so they never import the race.
    // Keep the pinball selection in its own deferred pack, like the kart selection.
    // The parent purchase panel and its storage follow the chooser, outside the opening pack.
    // The 3D renderer too: a look of a game models its things without drawing them, and the bundler cut it in two for that.
    rolldownOptions: { output: { codeSplitting: { includeDependenciesRecursively: false, groups: [{ name: 'turntable', test: /\/src\/gl3d\/turntable\.ts$/ }, { name: 'solid3d', test: /(\/src\/gl3d\/(renderer|scene|shadows|shaders|wcr1\/atlasShaders)\.ts$|\/@sentropic\/scene\/dist\/(scene|geometry|materials|matrix|moods|quality)\.js$)/ }, { name: 'cities', test: /\/src\/cities\/(?!places\/|themes\/)/ }, { name: 'kartMachines', test: /\/src\/games\/degringolade\/(kartMachines|karts3d|solid)\.ts$/ }, { name: 'degringolade', test: /\/src\/games\/degringolade\/(?![Ss]election|look\.|box\.|later\.|ghost\.|podium\.|sounds\.|expert\.|twoButtons\.|parisRoad\.|kartMachines\.|kartModels\.|machineEffects\.|karts3d\.|solid\.|parts\/)[^?]*$/ }, { name: 'ski-classic', test: /\/src\/games\/poudre-d-escampette\/(?:sculptor|sky|far3d|maths)\.ts$/ }, { name: 'flipper', test: /\/src\/(games\/flipper\/(?![Ss]election|purchase\/|memory\.|look\.|later\.|flat\.|lamps\.|show\.|sounds\.|view2d\.|parts\/|scenes\/|stories\/|tables\/(?!ready|index)))[^?]*$/ }, pageCode] } } },
    assetsInlineLimit: 0, // the security policy refuses data: addresses
    // @sentropic/design-system-themes 0.23.0 ships a malformed `prefers-color-scheme: dark` block that the
    // minifier rejects. Browsers skip that block; src/shell/colorMode.ts selects the valid explicit dark block.
    cssMinify: false,
  },
  preview: { headers: securityHeaders },
  // A loaded runner is five times slower than a workstation: 5 s, the default, once stopped a release on a test that was right.
  test: {
    testTimeout: 20_000, include: ['src/**/*.test.ts', 'scripts/**/*.test.ts', 'e2e/**/*.unit.ts'], environment: 'node', css: true,
    sequence: { sequencer: UnitSequencer },
    exclude: [...configDefaults.exclude, ...(tested.length > 0 ? [`src/games/!(${tested.join('|')})/**`] : [])],
  },
});
