// Applying a version in a tab must take no file away from another one. src/shell/loading/versions.test.ts checks the caches; this
// file checks the other half: what is on screen during a round or a tutorial has nothing left to load.
import { expect, it } from 'vitest';

const sources = import.meta.glob<string>(['../**/*.ts', '../**/*.tsx', '!../**/*.test.ts', '!../**/*.e2e.ts', '!../**/test*.ts', '!../**/testing/**', '!../**/*.d.ts'], { query: '?raw', import: 'default', eager: true });
const LAZY = /\bimport\s*\(|import\.meta\.glob|new (Shared)?Worker\(|\bimportScripts\(|\bfetch\(|XMLHttpRequest|new (Image|Audio|FontFace|EventSource|WebSocket)\b|new URL\([^)]*import\.meta\.url|\?url\b|modulepreload|\?worker\b/;
/** Runs when the site is built, never in the page. */
const isBuildOnly = (path: string) => path.startsWith('../shell/build/') || path === './plugin.ts' || path === './packs.ts';
const page = Object.entries(sources).filter(([path]) => !isBuildOnly(path));

it('loads files only from the listed places, including optional models', () => {
  expect(page.length).toBeGreaterThan(100);
  expect(page.filter(([, code]) => LAZY.test(code)).map(([path]) => path).sort()).toEqual([
    './library.ts', // downloads the files of a game, before it opens
    './outdated.ts', // the version of the site, once a page has not come: no round is under way
    '../start.ts', // the texts of the language, then the page: nothing is shown before
    '../shell/firstLoad.ts', // the files of a first page that has not come: nothing is shown yet
    '../main.tsx', // gives `fetch` to the library, and loads debuggers when the address asks for them
    '../shell/loadRest.ts', // the page of a game with its round and its tutorial, whole before a game opens, and the page of the settings when it is opened
    '../shell/catalogue/pictures.ts', // asked for before the first display; nothing depends on it
    '../shell/catalogue/allCards.ts', // the cards beyond the first screen, right after it, or with the page when its first screen needs them
    '../shell/loading/early.ts', // the 3D part before the first 3D game, which has it in its own list: nothing depends on it
    '../shell/sound/sound.ts', // the audio engine, once a round with some sound is there: a round goes on in silence without it
    '../audio/door.ts', // the recorded player, only for rounds that open recordings
    '../audio/recorded-file.ts', // the MP3 of the selected table
    '../audio/pitched.ts', // the sample loader for a round that plays pitched effects
    '../audio/pitched-samples.ts', // individual instrument samples, when effects are enabled
    '../shell/voice/recorded.ts', // optional French recordings, with device speech as fallback
    '../audio/worlds/index.ts', // the music of the round: it goes on in silence without it
    '../gl3d/wcr1/models.ts', // shared optional model downloads; offline rounds have built-in geometry
    '../games/degringolade/kartModels.ts', // lists the available optional karts after the garage opens
    '../games/degringolade/ways.ts', // seat transforms in the game pack, requested only by later.ts
    '../games/degringolade/preview.ts', // the checked Étoile course awaits its drawing before the grid
    '../games/degringolade/detail/load.ts', // private review server only, excluded from the production bundle
    '../shell/theme/pictures.ts', // the addresses of the painted pictures, all decoration: a missing one leaves a quiet ground
    '../opinions/load.ts', // the opinions panel, loaded only when OPINIONS_ON is true
    '../opinions/OpinionPanel.tsx', // all my opinions, when the player asks for them: the panel says so when they do not come
    '../games/poudre-d-escampette/descent/panorama.ts', // the mountains and the rider of the descent, from its own offline pack: the round goes on without them
    '../games/par-les-cornes/descent/rigs.ts', // the same for the race: simple riders and a plain sky until they come
  ].sort());
});

it('finishes street and seat imports before the corresponding loaders resolve', () => {
  const kart = '../games/degringolade/';
  expect(sources[kart+'parts/streets/course.ts']).toContain('await Promise.all([streetDrawing(id), prepareSheet()])');
  expect(sources[kart+'later.ts']).toContain('await loadKarts()');
  expect(sources[kart+'detail/public.ts']).not.toMatch(LAZY);
});

it('imports the code of a game in one place, once its files are there', () => {
  const users = page.filter(([, code]) => /\bloadGame\b/.test(code)).map(([path]) => path).sort();
  expect(users).toEqual(['../shell/games.ts', '../shell/loading/opening.ts']);
  // The page knows no game by its file: src/shell/build/code.ts gives a share of the list, once a game is asked for.
  expect(sources['../shell/games.ts']).not.toContain('import.meta.glob');
  expect(sources['../shell/games.ts']).toContain('insist(shares[shareOf(id, shares.length)])');
  const opening = sources['../shell/loading/opening.ts'];
  expect(opening.indexOf('await games.ensure(id)')).toBeGreaterThan(0);
  expect(opening.indexOf('await load(card)')).toBeGreaterThan(opening.indexOf('await games.ensure(id)'));
  // So does a part of a game.
  expect(opening.indexOf('await games.ensure(`${id}/${value}`)')).toBeGreaterThan(0);
  expect(opening.indexOf('await parts.load(id, value)')).toBeGreaterThan(opening.indexOf('await games.ensure(`${id}/${value}`)'));
  expect(page.filter(([, code]) => /\bloadPart\b/.test(code)).map(([path]) => path).sort()).toEqual(users);
});

it('shows the catalogue without the code of any game, nor what only the build uses', () => {
  for (const [path, code] of page) {
    if (path.startsWith('../games/')) continue;
    const imports = [...code.matchAll(/\b(?:from|import)\s+'([^']+)'/g)].map((match) => match[1]);
    const wrong = imports.filter((from) => /\/games\/|\/build\/|\/(plugin|packs)(\.ts)?$/.test(from) && !code.includes(`import type { Pack } from '${from}'`));
    expect(wrong, path).toEqual([]);
    // The rounds of the pictures are played by the build.
    if (path !== '../shell/catalogue/cover.ts') expect(imports.filter((from) => /\/(cover|existingGames)$/.test(from)), path).toEqual([]);
  }
});

it('opens a game only once its page, its round and its tutorial are in memory', () => {
  const opening = sources['../shell/loading/opening.ts'];
  expect(opening).toMatch(/await Promise\.all\(\[loadGame\(card\), loadRest\(\)\]\)/);
  expect(sources['../shell/loading/GameEntry.tsx']).toContain("opening.phase === 'open' && rest.value");
  // build.test.ts checks that neither is in the first script by another way.
});

// The ergonomics debugger is asked for by the address alone, and awaited before the first page is shown: nobody else waits.
it('waits for nothing before the first display, except for the debugger when the address asks for it', () => {
  const [before, after] = sources['../main.tsx'].split('render(<Site ');
  expect(before.match(/\bimport\(.*?\)/g)).toEqual(["import('./ergo/ergo')", "import('./gl/renderer')"]);
  expect(before.match(/\bawait\b/g)).toHaveLength(1);
  expect(before).toMatch(/if \(debug === 'ergo' \|\| debug === 'ergo-data' \|\| debug === 'images'\) \{\s+try \{\s+const \[tools, \{ GLRenderer \}\] = await Promise\.all\(\[import\('\.\/ergo\/ergo'\), import\('\.\/gl\/renderer'\)\]\);/);
  expect(after.match(/\bimport\(.*?\)/g)).toEqual(["import('./core/profileSpaces')"]);
  expect(after).toMatch(/if \(debug === 'spaces'\) \{\s+void import\('\.\/core\/profileSpaces'\)/);
  expect(after).not.toMatch(/\bawait\b/);
});
