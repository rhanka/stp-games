import type { Logger, Plugin } from 'vite';
import type { Language } from '../core/i18n.ts';
import { shareOf, sharesFor } from '../core/shares.ts';
import { servedPath } from '../voice/hop.ts';
import type { Pack } from './pack.ts';
import { PRIVACY_STYLES, privacyPages } from './privacy.ts';
import { type Bundle, checkBudgets, checkRecordedMusic, coreSize, CORNES_PRINT, DEBUGGER, DRAWN, findCards, findCities, findCode, findInstrumentSamples, findLanguages, findKept, findLater, findLaters, findMusic, findPacks, findPainter, findParents, findParts, findRecordedPlayer, findRest, findScene, findShowcase, findSound, findStories, findWords, type GameWeight, packsMeta, shareText, SPARE, transferSize } from './packs.ts';

/** The part of the bundler file API used here. */
export interface FileSystem {
  readdir(path: string, options: { withFileTypes: true }): Promise<{ name: string; isDirectory(): boolean }[]>;
  readFile(path: string): Promise<Uint8Array>;
  writeFile(path: string, data: string): Promise<void>;
}

async function sha256(data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(data)));
}

const integrityOf = async (data: Uint8Array) => `sha256-${btoa(String.fromCharCode(...(await sha256(data))))}`;

/** Hidden files are left out: a host may skip them, and one missing file would fail the whole install. */
const isPublished = (path: string) => path !== 'sw.js' && !path.endsWith('.map') && !/(^|\/)\./.test(path);

/** These files are served on request. The privacy pages should show the current policy without adding to the offline downloads. */
const onRequest = new Set(['games-list.json', 'scripts/streets/etoile.json', PRIVACY_STYLES, ...Object.values(privacyPages).map(({ file }) => file)]);
const isMusicLoop = (path: string) => /^music\/[^/]+\.mp3$/.test(path);

/** Optional downloads are published without adding their weight to the first install. */
const isStored = (path: string) => isPublished(path) && !onRequest.has(path) && !path.startsWith('instrument-samples/') && !path.startsWith('race-cars/') && !path.startsWith('kart-models/') && !isMusicLoop(path) && !DEBUGGER.test(path) && !SPARE.test(path);
const isRecording = (path: string) => path.startsWith(`${servedPath}/`);
async function listFiles(fs: FileSystem, directory: string, prefix = ''): Promise<string[]> {
  const entries = await fs.readdir(`${directory}/${prefix}`, { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => {
    const path = prefix + entry.name;
    return entry.isDirectory() ? listFiles(fs, directory, `${path}/`) : [path];
  }));
  return nested.flat().sort();
}

const inPage = (path: string) => `./${encodeURI(path)}`;

/** These languages can be switched offline. Any later language is downloaded on request. */
const OFFLINE_LANGUAGES: ReadonlySet<string> = new Set(['fr', 'en']);

/** Reads the files of each game and of each part in `directory`, writes their lists in shares, and the names of the shares in the page. `scene` names those of the 3D part, `rest` those of the rest of the shell, and `later` those that the page asks for by itself. */
export async function writePacks(
  fs: FileSystem, directory: string, games: readonly GameWeight[], files: ReadonlyMap<string, readonly string[]>, scene: readonly string[] = [],
  languages: ReadonlyMap<string, Language> = new Map(), later: readonly string[] = [], rest: readonly string[] = [],
): Promise<{ packs: Pack[]; shares: string[] }> {
  const packs = await Promise.all([...files].map(async ([id, list]): Promise<Pack> => {
    const large = games.some((game) => game.id === id && game.weight === 'large');
    const part = id.includes('/');
    const only: Partial<Record<Language, string[]>> = {};
    for (const path of list) {
      const language = languages.get(path);
      if (language && !((large || part) && OFFLINE_LANGUAGES.has(language))) (only[language] ??= []).push(inPage(path));
    }
    return {
      id,
      ...(large && { large: true }),
      ...(part && { part: true }),
      ...(Object.keys(only).length > 0 && { only }),
      files: await Promise.all(list.map(async (path) => {
        const data = await fs.readFile(`${directory}/${path}`);
        return [inPage(path), await integrityOf(data), data.length] as const;
      })),
    };
  }));
  packs.sort((a, b) => (a.id < b.id ? -1 : 1));
  const page = new TextDecoder().decode(await fs.readFile(`${directory}/index.html`));
  if (page.split('</head>').length !== 2) throw new Error('index.html must contain </head> exactly once');
  // A game and its parts are in the same share. The page names the shares, and asks for them once it is displayed.
  const count = sharesFor(new Set(packs.map(({ id }) => id.split('/')[0])).size);
  const shares = await Promise.all(Array.from({ length: count }, async (_, share) => {
    const own = packs.filter(({ id }) => shareOf(id.split('/')[0], count) === share);
    const text = shareText(own, scene.map(inPage), later.map(inPage), rest.map(inPage));
    const name = btoa(String.fromCharCode(...(await sha256(new TextEncoder().encode(text))))).slice(0, 8).replaceAll('+', '-').replaceAll('/', '_');
    const path = `assets/packs-${name}.json`;
    await fs.writeFile(`${directory}/${path}`, text);
    return path;
  }));
  await fs.writeFile(`${directory}/index.html`, page.replace('</head>', () => `${packsMeta(shares.map(inPage))}\n  </head>`));
  return { packs, shares };
}

/**
 * Writes `sw.js` for the files found in `directory`. The list comes from the disk, not from the bundler, so it also
 * holds the files copied from `public/`. The version is a hash of the worker and of every file: same build, same version.
 * The boxes that the games draw are listed apart: the worker takes them after a game that the player has opened, never at the first install.
 * The files that only large games and parts need are listed apart: the worker keeps them only for what the player has downloaded.
 * `later` names the files that the page asks for by itself: they come with the version, even those that a large game or a part shares.
 */
export async function writeServiceWorker(fs: FileSystem, template: string, directory: string, packs: readonly Pack[] = [], later: readonly string[] = [], recordedPlayer: readonly string[] = [], languages: ReadonlyMap<string, Language> = new Map()): Promise<string | undefined> {
  const onDemand = new Set([...languages].filter(([, language]) => !OFFLINE_LANGUAGES.has(language)).map(([path]) => inPage(path)));
  const small = new Set([...later.map(inPage), ...packs.flatMap(({ large, part, files }) => (large || part ? [] : files.map(([path]) => path)))]);
  const large = packs.filter((pack) => pack.large || pack.part).map(({ id, files }) => [id, files.filter(([path]) => !small.has(path) && !onDemand.has(path)).map(([path, integrity]) => [path, integrity])] as const);
  const apart = new Set(large.flatMap(([, files]) => files.map(([path]) => path)));
  const published = await listFiles(fs, directory);
  for (const path of published.filter((path) => CORNES_PRINT.test(path))) {
    const owners = large.filter(([, files]) => files.some(([url]) => url === inPage(path)));
    if (owners.length !== 1 || owners[0][0] !== 'par-les-cornes') {
      throw new Error(`${path} must be downloaded only with par-les-cornes`);
    }
  }
  const paths = published.filter((path) => {
    const url = inPage(path);
    return isStored(path) && !isRecording(path) && !apart.has(url) && !onDemand.has(url);
  });
  if (!paths.includes('index.html')) throw new Error(`No index.html in ${directory}`);
  const pairsOf = (names: readonly string[]) => Promise.all(names.map(async (path) =>
    [path === 'index.html' ? './' : inPage(path), await integrityOf(await fs.readFile(`${directory}/${path}`))] as const));
  const stored = await pairsOf(paths.filter((path) => !DRAWN.test(path)));
  const list = JSON.stringify(stored, null, 2);
  const boxes = JSON.stringify(await pairsOf(paths.filter((path) => DRAWN.test(path))), null, 2);
  // Without a kept marker the worker won't install these files. The manifest still lets
  // its existing cleanup preserve the copies that the page puts in the games cache.
  const music = published.filter(isMusicLoop);
  const musicSizes = new Map<string, number>();
  const musicFiles = await Promise.all(music.map(async (path) => {
    const data = await fs.readFile(`${directory}/${path}`);
    return [path, await integrityOf(data), data.length] as const;
  }));
  for (const [path, , bytes] of musicFiles) musicSizes.set(path, bytes);
  // The player comes with the app like the score worlds. Keep it with the loops in the pinball manifest too.
  const playerPaths = new Set(recordedPlayer.map(inPage));
  const playerFiles = stored.filter(([path]) => playerPaths.has(path));
  const games = JSON.stringify(Object.fromEntries([
    ...large,
    ...(musicFiles.length ? [['flipper/recorded-loops', [...playerFiles, ...musicFiles.map(([path, hash]) => [inPage(path), hash])]]] : []),
  ]), null, 2);
  // Voice recordings affect updates without appearing in the worker's file lists.
  const recordings: [string, string][] = [];
  for (const path of published.filter(isRecording)) {
    recordings.push([path, await integrityOf(await fs.readFile(`${directory}/${path}`))]);
  }
  const musicReport = musicSizes.size ? checkRecordedMusic(musicSizes) : undefined;
  const digest = await sha256(new TextEncoder().encode(template + list + games + boxes + JSON.stringify(recordings)));
  const version = [...digest.slice(0, 6)].map((byte) => byte.toString(16).padStart(2, '0')).join('');

  let worker = template;
  for (const [placeholder, value] of [["'__VERSION__'", `'${version}'`], ["'__FILES__'", list], ["'__GAMES__'", games], ["'__BOXES__'", boxes]]) {
    if (worker.split(placeholder).length !== 2) throw new Error(`sw.js must contain ${placeholder} exactly once`);
    worker = worker.replace(placeholder, () => value);
  }
  await fs.writeFile(`${directory}/sw.js`, worker);
  return musicReport;
}

/** Lists the files of the games and publishes src/pwa/sw.js, once the build has written everything else. `cards` gives the games. */
export function serviceWorker(cards: () => Promise<{ meta: GameWeight }[]> = async () => []): Plugin {
  let root = '';
  let logger: Logger;
  return {
    name: 'stp-games:service-worker',
    apply: 'build',
    configResolved(config) {
      ({ root, logger } = config);
    },
    writeBundle: {
      order: 'post',
      sequential: true,
      async handler({ dir }, bundle) {
        if (!dir) throw new Error('The service worker needs an output directory');
        const games = (await cards()).map(({ meta }) => meta);
        const files = findPacks(bundle as unknown as Bundle, games);
        const scene = findScene(bundle as unknown as Bundle);
        const later = findLater(bundle as unknown as Bundle, files);
        const rest = findRest(bundle as unknown as Bundle);
        const recordedPlayer = findRecordedPlayer(bundle as unknown as Bundle);
        const stories = findStories(bundle as unknown as Bundle);
        const languages = new Map([...stories, ...findWords(bundle as unknown as Bundle)]);
        const { packs, shares } = await writePacks(this.fs, dir, games, files, scene, languages, later, rest);
        const sizes = new Map(await Promise.all([...new Set([...Object.keys(bundle), ...shares, 'index.html'])].map(async (path) =>
          [path, isPublished(path) ? transferSize(path, await this.fs.readFile(`${dir}/${path}`)) : 0] as const)));
        const inLanguage = [...findLanguages(bundle as unknown as Bundle).keys()].map((language) => `page in ${language}: ${(coreSize(bundle as unknown as Bundle, sizes, language) / 1000).toFixed(1)} kB`).join(', ');
        logger.info(`Sizes as transferred; ${inLanguage}\n${checkBudgets(coreSize(bundle as unknown as Bundle, sizes), games, files, sizes, later, scene, findParts(bundle as unknown as Bundle, games), findSound(bundle as unknown as Bundle), findMusic(bundle as unknown as Bundle), findCities(bundle as unknown as Bundle), findLaters(bundle as unknown as Bundle, files.keys()), languages, findPainter(bundle as unknown as Bundle), rest,
          { recordedPlayer, instrumentSamples: findInstrumentSamples(bundle as unknown as Bundle), showcase: findShowcase(bundle as unknown as Bundle), cards: [...findCards(bundle as unknown as Bundle).values()], shares, code: findCode(bundle as unknown as Bundle), parents: findParents(bundle as unknown as Bundle) })}`);
        const template = new TextDecoder().decode(await this.fs.readFile(`${root}/src/pwa/sw.js`));
        const musicReport = await writeServiceWorker(this.fs, template, dir, packs, [...later, ...findKept(bundle as unknown as Bundle, games)], recordedPlayer, languages);
        if (musicReport) logger.info(musicReport);
      },
    },
  };
}
