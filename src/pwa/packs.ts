// Runs when the site is built: which files belong to each game, and whether they stay within their budget.
import { gzipSync } from 'node:zlib';
import type { GameMeta } from '../core/contract';
import { type Language, LANGUAGES } from '../core/i18n.ts';
import { shareOf } from '../core/shares.ts';
import type { Pack, PackList } from './pack.ts';

/** The part of an entry of the bundle used here. */
export interface BundleFile {
  type: 'chunk' | 'asset';
  isEntry?: boolean;
  facadeModuleId?: string | null;
  moduleIds?: string[];
  imports?: string[];
  dynamicImports?: string[];
  viteMetadata?: { importedCss: Set<string>; importedAssets: Set<string> };
}
export type Bundle = Readonly<Record<string, BundleFile>>;

export interface GameWeight {
  showcase?: object;
  id: string;
  weight?: 'light' | 'large';
  parts?: GameMeta['parts'];
  skins?: GameMeta['skins'];
}

/**
 * Every file reached from these ones, each one after those it needs. The files of `loaded` are there already: neither they nor what they
 * reach is followed. The files of the page do not count its dynamic imports: those are the games.
 */
function reach(bundle: Bundle, starts: readonly string[], dynamic: boolean, loaded: ReadonlySet<string> = new Set()): Set<string> {
  const found = new Set<string>();
  const seen = new Set(loaded);
  const visit = (name: string) => {
    if (seen.has(name)) return;
    seen.add(name);
    const file = bundle[name];
    if (file?.type === 'chunk') {
      for (const next of [...(file.imports ?? []), ...(dynamic ? file.dynamicImports ?? [] : [])]) visit(next);
      for (const next of [...(file.viteMetadata?.importedCss ?? []), ...(file.viteMetadata?.importedAssets ?? [])]) visit(next);
    }
    found.add(name);
  };
  starts.forEach(visit);
  return found;
}

/** The files whose first module has this name. */
const startingWith = (bundle: Bundle, name: string) => Object.keys(bundle).filter((path) => bundle[path].facadeModuleId?.replaceAll('\\', '/').endsWith(name));

/** The files that the page itself loads before its first display, without the texts of its language. The first script asks for the one of the page itself: src/start.ts. */
export function findCore(bundle: Bundle): Set<string> {
  return reach(bundle, [...Object.keys(bundle).filter((name) => bundle[name].isEntry), ...startingWith(bundle, '/src/main.tsx')], false);
}

/**
 * The rest of the shell, beside the first page: src/shell/rest.ts and all that it needs. The page asks for it early, and every game has it in its list, first.
 */
export const findRest = (bundle: Bundle): string[] => [...reach(bundle, startingWith(bundle, '/src/shell/rest.ts'), false, findCore(bundle))];

/** The page of the settings for the parents, beside the rest of the shell: the page asks for it when it is opened. What guards a child is never in it. */
export const findParents = (bundle: Bundle): string[] => [...reach(bundle, startingWith(bundle, '/src/shell/learning/ParentsPage.tsx'), false, findShell(bundle))];

/** The shares of the list that says where the code of each game is, in order: src/shell/build/code.ts. A game needs its own only. */
export const findCode = (bundle: Bundle): string[] => {
  const found: string[] = [];
  for (let share = 0; ; share++) {
    const [path] = startingWith(bundle, `virtual:game-code-${share}`);
    if (!path) return found;
    found.push(path);
  }
};

/** The cards of all the games, by language: the page asks for one of these files right after its first display. */
export const findCards = (bundle: Bundle): Map<string, string> => new Map(LANGUAGES.flatMap((language) =>
  startingWith(bundle, `virtual:cards-${language}`).map((path) => [language, path] as const)));

/** What is there before the code of any game runs. */
const findShell = (bundle: Bundle) => new Set([...findCore(bundle), ...findRest(bundle)]);

/** The texts of the shell and the cards of the games, by language: the page loads one of these files. */
export const findLanguages = (bundle: Bundle): Map<string, string> => new Map(LANGUAGES.flatMap((language) =>
  startingWith(bundle, `virtual:language-${language}`).map((path) => [language, path] as const)));

/** The files that one language alone needs beside the texts of the shell: the stories of the escape games, src/shell/build/stories.ts. */
export const findStories = (bundle: Bundle): Map<string, Language> => new Map(LANGUAGES.flatMap((language) =>
  Object.keys(bundle).filter((path) => /\/scenario\.json\?language=(\w+)/.exec(bundle[path].facadeModuleId ?? '')?.[1] === language).map((path) => [path, language] as const)));
/** The files with the texts of a game or part: the page loads one before the code. */
const wordsOf = (bundle: Bundle, name: string, language: Language) => startingWith(bundle, `virtual:words-${language}/${name}`);
const allWordsOf = (bundle: Bundle, name: string) => LANGUAGES.flatMap((language) => wordsOf(bundle, name, language));
/** The language of each of these files. The weight of a game counts one of them, as for the stories. */
export const findWords = (bundle: Bundle): Map<string, Language> => new Map(LANGUAGES.flatMap((language) =>
  Object.entries(bundle).filter(([, file]) => file.facadeModuleId?.startsWith(`\0virtual:words-${language}/`)).map(([path]) => [path, language] as const)));

/** The games whose code is in this file. */
const gamesIn = (file: BundleFile | undefined) =>
  [...new Set((file?.moduleIds ?? []).flatMap((id) => /\/src\/games\/([^/]+)\//.exec(id.replaceAll('\\', '/'))?.[1] ?? []))].sort();

const isGame = (path: string, name: string) => path.replaceAll('\\', '/').endsWith(`/src/games/${name}.ts`);
/** The file that begins with this module. */
const startOf = (bundle: Bundle, name: string) => Object.keys(bundle).find((path) => isGame(bundle[path].facadeModuleId ?? '', name));

/** The four CSS background prints that ship with the ski race. */
export const CORNES_PRINT = /^assets\/place-(?:descent|turn)-(?:light|dark)-[\w-]{8}\.webp$/;

/**
 * The files of each part of the games, by `<game>/<value>`: what neither the shell nor the game itself has. A file that two parts share is in
 * both lists. The build stops when the game carries the code of a part, or when no option names it.
 */
export function findParts(bundle: Bundle, games: readonly GameWeight[]): Map<string, string[]> {
  const core = findShell(bundle);
  const found = new Map<string, string[]>();
  for (const { id, parts, skins } of games) {
    const inside = new RegExp(`/src/games/${id}/parts/([^/]+)\\.ts$`);
    const values = Object.values(bundle).flatMap(({ moduleIds = [] }) => moduleIds.flatMap((path) => inside.exec(path.replaceAll('\\', '/'))?.[1] ?? [])).sort();
    if (!parts && !skins) {
      if (values.length > 0) throw new Error(`The game ${id} has parts, but does not say which option names them`);
      continue;
    }
    for (const value of [parts?.first, ...(parts?.only ?? []), ...(parts?.variants?.only ?? []), ...(skins?.only ?? [])]) if (value !== undefined && !values.includes(value)) throw new Error(`The game ${id} has no part ${value}`);
    const own = reach(bundle, [startOf(bundle, `${id}/index`) ?? ''], true, core);
    for (const value of values) {
      const start = startOf(bundle, `${id}/parts/${value}`);
      if (!start || own.has(start) || core.has(start)) throw new Error(`The part ${value} of ${id} has no file of its own in the build`);
      found.set(`${id}/${value}`, [...allWordsOf(bundle, `${id}/${value}`), ...reach(bundle, [start], true, new Set([...core, ...own]))]);
    }
  }
  return found;
}

/**
 * The files of each game that the page has not loaded already, each one after those it needs. A file shared by several games is in each of
 * their lists. The bundler puts what the page and the games share in the main script: the games import it, and it leads to every game,
 * so the search has to stop there. The rest of the shell is in each list, before the game, with the share that says where its code is. The first part of a game is among its files; each other one has its own entry. The build stops when a file holds the code of two games, or when the page loads the code of one.
 */
export function findPacks(bundle: Bundle, games: readonly GameWeight[]): Map<string, string[]> {
  const core = findShell(bundle);
  const rest = findRest(bundle);
  const code = findCode(bundle);
  for (const [name, file] of Object.entries(bundle)) {
    const inside = gamesIn(file);
    if (inside.length > 1) throw new Error(`${name} holds the code of several games: ${inside.join(', ')}`);
    if (inside.length > 0 && core.has(name)) throw new Error(`The page loads the code of the game ${inside[0]}, in ${name}`);
  }
  const lists = new Map(games.map(({ id, showcase }) => {
    const start = startOf(bundle, `${id}/index`);
    if (!start || core.has(start)) throw new Error(`The game ${id} has no file of its own in the build`);
    // The page loads the story before the game: src/shell/games.ts. Both languages are kept.
    const stories = LANGUAGES.flatMap((language) => startingWith(bundle, `/src/games/${id}/scenario.json?language=${language}`));
    const exhibit = showcase ? startingWith(bundle, '/src/shell/Showcase.tsx') : [];
    if (showcase && !exhibit.length) throw new Error(`The showcase of ${id} needs its own file`);
    const own = reach(bundle, [...stories, ...exhibit, start], true, core);
    // The artwork belongs with the race even if the bundler omits CSS URLs from chunk metadata.
    if (id === 'par-les-cornes') {
      for (const path of Object.keys(bundle)) if (CORNES_PRINT.test(path)) own.add(path);
    }
    return [id, [...rest, ...(code.length > 0 ? [code[shareOf(id, code.length)]] : []), ...allWordsOf(bundle, id), ...own]];
  }));
  const firsts = new Set(games.map(({ id, parts }) => `${id}/${parts?.first}`));
  for (const [name, files] of findParts(bundle, games)) {
    if (firsts.has(name)) lists.get(name.split('/')[0])!.push(...files);
    else lists.set(name, files);
  }
  for (const [pack, files] of lists) {
    const [id] = pack.split('/');
    for (const name of files) {
      const other = gamesIn(bundle[name]).find((inside) => inside !== id);
      if (other) throw new Error(`The game ${id} loads the code of the game ${other}, in ${name}`);
      // An old page asks for its files by address alone: the address has to change with the content.
      if (!/^assets\/[^/]+-[\w-]{8}\.\w+$/.test(name)) throw new Error(`No hash in the name of ${name}`);
    }
  }
  return lists;
}

/**
 * The 3D part: the shared 3D renderer, its shaders, and all that they need beside the page. The games in 3D import it, so it is in the list of
 * each of them. The build stops when the page itself loads it.
 */
export function findScene(bundle: Bundle): string[] {
  const start = Object.keys(bundle).find((name) => bundle[name].moduleIds?.some((id) => id.replaceAll('\\', '/').endsWith('/src/gl3d/renderer.ts')));
  if (!start) return [];
  const core = findShell(bundle);
  if (core.has(start)) throw new Error(`The page loads the 3D renderer, in ${start}`);
  return [...reach(bundle, [start], false, core)];
}

/** The builder of the cities (src/cities, without its places and its themes): one file for all the games that race or walk in a city, counted once. */
export const findCities = (bundle: Bundle): string[] =>
  Object.keys(bundle).filter((name) => bundle[name].moduleIds?.some((id) => id.replaceAll('\\', '/').endsWith('/src/cities/city.ts')));

/** Debug chunks are loaded only when the address asks for them. */
export const DEBUGGER = /^assets\/(?:ergo|profileSpaces)-[^/]*\.js$/;

/** The drawings behind the painted boxes, loaded only when a box cannot be (src/shell/catalogue/pictures.ts). */
export const SPARE = /^assets\/_virtual_spare-pictures[^/]*\.js$/;

/** The boxes that the games have drawn, one file for each shelf, loaded when a box of the shelf comes near the screen. */
export const DRAWN = /^assets\/_virtual_shelf-[^/]*\.js$/;
/** What draws them, with all that it imports beside the shell, which has the 2D renderer: the bundler can put a part of it in a file that games share. */
export function findPainter(bundle: Bundle): string[] {
  const start = Object.keys(bundle).find((name) => bundle[name].moduleIds?.some((id) => id.replaceAll('\\', '/').endsWith('/src/shell/catalogue/solidPainter.ts')));
  return start ? [...reach(bundle, [start], true, findShell(bundle))] : [];
}

const startOfSound = (bundle: Bundle) => Object.keys(bundle).find((name) => bundle[name].moduleIds?.some((id) => id.replaceAll('\\', '/').endsWith('/src/audio/door.ts')));

/** The audio engine, without its music, loaded once a round with some sound is there (src/shell/sound/sound.ts). The build stops when the page itself loads it. */
export function findSound(bundle: Bundle): string[] {
  const start = startOfSound(bundle);
  if (!start) return [];
  const core = findShell(bundle);
  if (core.has(start)) throw new Error(`The page loads the audio engine, in ${start}`);
  return [...reach(bundle, [start], false, core)];
}

/** The player, loader and fingerprints for the pinball recordings share a lazy entry. */
export const findRecordedPlayer = (bundle: Bundle): string[] => startingWith(bundle, '/src/audio/recorded-file.ts');

/** The instrument sample bank is requested by pitched effects, which can play synthesized notes meanwhile. */
export const findInstrumentSamples = (bundle: Bundle): string[] => startingWith(bundle, '/src/audio/pitched-samples.ts');

/** The files of each music, by the name of its score: a round asks for its own only (src/audio/worlds/index.ts). They are kept offline with the app. */
export function findMusic(bundle: Bundle): Map<string, string[]> {
  const start = startOfSound(bundle);
  const loaded = new Set([...findShell(bundle), ...findSound(bundle)]);
  const otherAudio = [...findRecordedPlayer(bundle), ...findInstrumentSamples(bundle)];
  return new Map((start ? bundle[start].dynamicImports ?? [] : []).filter((path) => !otherAudio.includes(path)).map((path) => {
    const name = /\/src\/audio\/worlds\/([^/]+)\.ts$/.exec(bundle[path]?.facadeModuleId?.replaceAll('\\', '/') ?? '')?.[1];
    if (!name || loaded.has(path)) throw new Error(`${path} is not a music with a file of its own`);
    return [name, [...reach(bundle, [path], true, loaded)]];
  }));
}

/** The files that the page asks for by itself once it is displayed: the painted pictures, and what the games without one draw. */
export function findLater(bundle: Bundle, packs: ReadonlyMap<string, readonly string[]>): string[] {
  const core = findCore(bundle);
  const exhibits = startingWith(bundle, '/src/shell/Showcase.tsx');
  const others = new Set([findRest(bundle), findCode(bundle), [...findCards(bundle).values()], ...packs.values(), exhibits, findSound(bundle), ...findMusic(bundle).values(), findRecordedPlayer(bundle), findInstrumentSamples(bundle), [...findLanguages(bundle).values()], ...findLaters(bundle, packs.keys()).values()].flat());
  const starts = [...core].flatMap((name) => bundle[name]?.dynamicImports ?? []).filter((name) => !others.has(name) && !DEBUGGER.test(name) && !SPARE.test(name));
  return [...reach(bundle, starts, true, findShell(bundle))];
}

/**
 * Optional code beside the game's opening pack: selection.ts on its start page, later.ts for the round,
 * and laterGestures.ts and the deferred texts for an escape game's later places. The page asks for
 * these without holding up the opening pack. It is kept offline with the app from the start. The build stops when the game already has it, or when it holds another game.
 */
export function findLaters(bundle: Bundle, ids: Iterable<string>): Map<string, string[]> {
  const core = findShell(bundle);
  const found = new Map<string, string[]>();
  for (const id of ids) {
    const texts = LANGUAGES.flatMap((language) => startingWith(bundle, `/src/games/${id}/scenario.json?language=${language}&rest`));
    if (texts.length) found.set(`${id}, texts later`, texts);
    const own = reach(bundle, [startOf(bundle, `${id}/index`) ?? ''], true, core);
    if (startOf(bundle, `${id}/laterGestures`) && !startOf(bundle, `${id}/later`)) throw new Error(`The game ${id} has laterGestures.ts without later.ts: the page would never ask for it`);
    for (const [file, name] of [['later', 'later'], ['laterGestures', 'gestures later'], ['selection', 'selection']]) {
      const start = startOf(bundle, `${id}/${file}`);
      if (!start) {
        if (Object.values(bundle).some(({ moduleIds = [] }) => moduleIds.some((path) => isGame(path, `${id}/${file}`)))) throw new Error(`What ${id} shows later has no file of its own in the build`);
        continue;
      }
      if (own.has(start) || core.has(start)) throw new Error(`What ${id} shows later is loaded from the start`);
      const words = allWordsOf(bundle, `${id}/${file}.ts`);
      const files = [...words, ...reach(bundle, [start], true, new Set([...core, ...own]))];
      const other = files.flatMap((path) => gamesIn(bundle[path])).find((inside) => inside !== id);
      if (other) throw new Error(`The game ${id} loads the code of the game ${other} later`);
      found.set(`${id}, ${name}`, files);
    }
  }
  return found;
}

/**
 * What the device keeps from the start for the small games, beside the games themselves: what they show later, and each part that is made of it. The
 * bundler gives such a part a file of its own that only leads to the shared one: without it, the part cannot be opened offline.
 */
export function findKept(bundle: Bundle, games: readonly GameWeight[]): string[] {
  return [...new Set(games.filter(({ weight }) => weight !== 'large').flatMap((game) => {
    const shown = [...findLaters(bundle, [game.id]).values()].flat();
    return [...shown, ...[...findParts(bundle, [game]).values()].filter((files) => files.some((name) => shown.includes(name))).flat()];
  }))];
}

const KB = 1000;
/**
 * Limits in bytes, as transferred. A game above `light` says that it is `large`, a visible line of its code, or has its limit in OWN_LIMITS.
 * `cards` are those of all the games in one language, `lists` all the lists of files, and `code` one share of the addresses of the games: they grow with the number of games, and
 * come after the first display. `rest` is what the shell adds to the page before the first game, and `scene` the 3D part, each counted once: neither in the page nor in the games that need it. So is `cities`, the builder of the cities. `sound` is the audio engine, apart
 * too, and `music` one score. `recordedPlayer` is the player and loop data that rounds with recordings ask for. `part` is what one choice of a game adds to it, or what it loads later. Split game and part texts count in one language.
 * The extra 0.2 kB in `rest` covers the solo and garage start controls together.
 */
export const LIMITS = { core: 130 * KB, cards: 30 * KB, lists: 40 * KB, code: 5 * KB, rest: 30.2 * KB, parents: 5 * KB, scene: 21 * KB, cities: 12 * KB, sound: 14 * KB, music: 2.5 * KB, recordedPlayer: 8 * KB, instrumentSamples: 1.5 * KB, recordedPiece: 565 * KB, recordedMusic: 2600 * KB, light: 40 * KB, part: 15 * KB, large: 8000 * KB, file: 2000 * KB } as const;

/** The five optional pinball recordings are charged at their full file size. */
export function checkRecordedMusic(sizes: ReadonlyMap<string, number>): string {
  let total = 0;
  for (const [path, size] of sizes) {
    if (size > LIMITS.recordedPiece) throw new Error(`${path}: ${size} bytes, over the limit of ${LIMITS.recordedPiece}`);
    total += size;
  }
  if (total > LIMITS.recordedMusic) throw new Error(`Recorded music: ${total} bytes, over the limit of ${LIMITS.recordedMusic}`);
  return `Recorded music: ${total} / ${LIMITS.recordedMusic} bytes (${sizes.size} files)`;
}

/**
 * The small games with a limit of their own, in bytes: the only place to declare one, with its reason. They stay kept offline with the app.
 * Petit Saut is featured on the home page and must stay playable offline, so it cannot be `large`.
 * The two shell and pool games sit just under 40 kB and pass it with the shared share of 170 games; they stay offline.
 * Gomme brûlée includes the bilingual gadget and sabotage cues in its base pack.
 */
/** Artwork in the alpine part is streamed by the scene and kept in the part's offline pack. */
const ALPINE = 'poudre-d-escampette/combe';
const ALPINE_ART = /^assets\/(?:sacha-(?:ski|board)-(?:near|far)-[\w-]{8}\.car|alpine-(?:ridges|near)-[\w-]{8}\.webp)$/;
const ALPINE_ART_LIMIT = 1_500_000;

export const OWN_LIMITS: Readonly<Record<string, number>> = { 'petit-saut': 80 * KB, 'le-code-des-coquillages': 41 * KB, 'les-bassins': 41 * KB, degringolade: 49 * KB };

/** Limits in bytes for the painted pictures: all those of one light, then one file of each kind. docs/design/PICTURES.md gives their sizes. */
export const PAINTED = { all: 280 * KB, box: 8 * KB, hero: 28 * KB, place: 18 * KB, shade: 6.5 * KB, level: 10 * KB, shelf: 2.5 * KB, star: 4.5 * KB, part: 5 * KB } as const;

/** Limits in bytes for the boxes that the games draw themselves: they are code, asked for shelf by shelf. The limit of one box, 1 kB, is in src/shell/build/catalogue.ts. */
export const DRAWINGS = { shelf: 15 * KB, painter: 6 * KB } as const;

/** Compressed size for text, as hosts send it, and the real size for the rest. */
export const transferSize = (path: string, data: Uint8Array) => (/\.(js|css|html|json|svg|webmanifest|txt)$/.test(path) ? gzipSync(data).length : data.length);

function sizeIn(sizes: ReadonlyMap<string, number>, path: string): number {
  const size = sizes.get(path);
  if (size === undefined) throw new Error(`The size of ${path} is not known`); // it would pass under every limit
  return size;
}

/**
 * The page itself, index.html, with the files that it loads and the texts of one language, the longest by default. `sizes` are those of the
 * published files: the list of the games is in the page.
 */
export const coreSize = (bundle: Bundle, sizes: ReadonlyMap<string, number>, language?: string) =>
  [...findCore(bundle).add('index.html')].reduce((total, path) => total + sizeIn(sizes, path), 0)
  + Math.max(0, ...[...findLanguages(bundle)].filter(([one]) => language === undefined || one === language).map(([, path]) => sizeIn(sizes, path)));

/** Charge the lazy stand and its CSS together, independently of their place in the game pack. */
export function findShowcase(bundle: Bundle): string[] {
  const files = new Set<string>();
  for (const [path, file] of Object.entries(bundle)) {
    const ids = [file.facadeModuleId, ...(file.moduleIds ?? [])];
    if (!ids.some(id => id && /\/src\/(shell\/(Showcase\.tsx|showcaseFrames\.ts|theme\/showcase\.css)|gl3d\/turntable\.ts)$/.test(id.replaceAll('\\', '/')))) continue;
    files.add(path);
    for (const css of file.viteMetadata?.importedCss ?? []) files.add(css);
  }
  return [...files];
}

/** What is cut in parts, beside the page: the cards in each language, the lists of files, and where the code of the games is. */
export interface Parted {
  showcase?: readonly string[];
  cards?: readonly string[];
  shares?: readonly string[];
  code?: readonly string[];
  /** The page of the settings: findParents. */
  parents?: readonly string[];
  recordedPlayer?: readonly string[];
  instrumentSamples?: readonly string[];
}

/**
 * The table of the sizes. A limit that is exceeded stops the build. The limit of a game applies to all that it needs beside the page and the
 * 3D part and its own parts, which have theirs, with what it shares with others; what several games share is also shown apart, once. A story counts in one language, the longest.
 */
export function checkBudgets(
  core: number, games: readonly GameWeight[], packs: ReadonlyMap<string, readonly string[]>, sizes: ReadonlyMap<string, number>, later: readonly string[] = [],
  scene: readonly string[] = [], parts: ReadonlyMap<string, readonly string[]> = new Map(), sound: readonly string[] = [],
  music: ReadonlyMap<string, readonly string[]> = new Map(), cities: readonly string[] = [], laters: ReadonlyMap<string, readonly string[]> = new Map(), stories: ReadonlyMap<string, Language> = new Map(),
  painter: readonly string[] = [], rest: readonly string[] = [], { cards = [], shares = [], code = [], parents = [], showcase = [], recordedPlayer = [], instrumentSamples = [] }: Parted = {},
): string {
  const wrong: string[] = [];
  const sizeOf = (path: string) => sizeIn(sizes, path);
  const sum = (files: Iterable<string>) => [...files].reduce((total, path) => total + sizeOf(path), 0);
  /** With the longest story: a device loads one language. */
  const inOne = (files: readonly string[]) => sum(files.filter((path) => !stories.has(path))) + Math.max(...LANGUAGES.map((language) => sum(files.filter((path) => stories.get(path) === language))));
  const kB = (size: number) => (size / KB).toFixed(1);
  const line = (name: string, size: number, limit?: number, note = '') => {
    if (limit !== undefined && size > limit) wrong.push(`${name.trim()}: ${size} bytes, over the limit of ${limit}`);
    return `${name.padEnd(28)} ${kB(size).padStart(8)}${limit === undefined ? '' : ` / ${limit / KB}`} kB${note}`;
  };
  const beside = (files: readonly string[]) => files.filter((path) => !rest.includes(path) && !code.includes(path) && !scene.includes(path) && !cities.includes(path));
  const lists = new Map(games.map(({ id }) => {
    const apart = new Set([...parts].flatMap(([name, files]) => (name.startsWith(`${id}/`) ? files : [])));
    return [id, beside(packs.get(id)!).filter((path) => !apart.has(path))] as const;
  }));
  const all = [...lists.values()].flat();
  const shared = new Set(all.filter((path, index) => all.indexOf(path) !== index));
  const table = [line('core', core, LIMITS.core), ...(rest.length > 0 ? [line('rest of the shell', sum(rest), LIMITS.rest)] : []), ...(parents.length > 0 ? [line('page of the parents', sum(parents), LIMITS.parents)] : []), line('3D part', sum(scene), LIMITS.scene), ...(cities.length > 0 ? [line('cities', sum(cities), LIMITS.cities)] : []), line('sound', sum(sound), LIMITS.sound), ...[...music].map(([name, files]) => line(`  music, ${name}`, sum(files), LIMITS.music))];
  if (recordedPlayer.length) table.push(line('  recorded music player', sum(recordedPlayer), LIMITS.recordedPlayer));
  if (instrumentSamples.length) table.push(line('  instrument sample loader', sum(instrumentSamples), LIMITS.instrumentSamples));
  table.push(line('pictures', sum(later.filter((path) => !parents.includes(path)))));
  // What grows with the number of games, and that no page waits for: the core must not.
  if (showcase.length) table.push(line('showcase', sum(showcase), LIMITS.part));
  if (cards.length > 0) table.push(line('cards of all the games', Math.max(...cards.map(sizeOf)), LIMITS.cards));
  if (shares.length > 0) table.push(line(`lists of files, ${shares.length} in all`, sum(shares), LIMITS.lists));
  if (code.length > 0) table.push(line('where their code is', sum(code)), ...code.map((path, share) => line(`  share ${share + 1}`, sizeOf(path), LIMITS.code)));
  const images = later.filter((path) => /\.(webp|png|jpe?g|avif|gif|svg)$/.test(path));
  if (images.length > 0) {
    // A device shows one light at a time, but keeps both.
    const without = (light: string) => images.filter((path) => !new RegExp(`-${light}-[\\w-]{8}\\.\\w+$`).test(path));
    table.push(line('  painted, by day', sum(without('dark')), PAINTED.all), line('  painted, in the evening', sum(without('light')), PAINTED.all));
  }
  // A place delivered with a game still has the same per-picture limit.
  // Its bytes (all lights and crops) are already in that game's total below.
  const gamePlaces = all.filter((path) => path.startsWith('assets/place-') && path.endsWith('.webp'));
  for (const path of new Set([...images, ...gamePlaces])) {
    const kind = /^assets\/([a-z]+)-/.exec(path)?.[1] ?? '';
    const limit = Object.hasOwn(PAINTED, kind) && kind !== 'all' ? PAINTED[kind as keyof typeof PAINTED] : 0;
    if (sizeOf(path) > limit) wrong.push(`${path}: ${sizeOf(path)} bytes, over the limit of ${limit} for a picture of this kind`);
  }
  const drawn = later.filter((path) => DRAWN.test(path));
  table.push(line('boxes drawn by the games', sum(drawn)), line('  their painter', sum(painter), DRAWINGS.painter));
  for (const path of drawn) table.push(line(`  ${path.slice('assets/_virtual_'.length, -'-12345678.js'.length)}`, sizeOf(path), DRAWINGS.shelf));
  table.push(line('shared by several games', sum(shared)));
  for (const { id, weight = 'light' } of games) {
    const files = lists.get(id)!;
    const own = inOne(files.filter((path) => !shared.has(path)));
    const limit = weight === 'light' && Object.hasOwn(OWN_LIMITS, id) ? OWN_LIMITS[id] : LIMITS[weight];
    table.push(line(`${id} (${weight})`, inOne(files), limit, `, ${kB(own)} of its own`));
    for (const path of files) if (sizeOf(path) > LIMITS.file) wrong.push(`${path}: over the limit of ${LIMITS.file} bytes for one file`);
    // A story in one piece leaves an empty file.
    for (const [name, files] of laters) if (name.startsWith(`${id}, `) && inOne(files) > 100) table.push(line(`  ${name}`, inOne(files), LIMITS.part));
    for (const [name, files] of parts) if (name.startsWith(`${id}/`)) {
      const own = beside(files);
      if (name !== ALPINE) {
        table.push(line(`  ${name}`, inOne(own), LIMITS.part));
        continue;
      }
      const art = own.filter(path => ALPINE_ART.test(path));
      table.push(line(`  ${name}`, inOne(own.filter(path => !ALPINE_ART.test(path))), LIMITS.part));
      table.push(line('  alpine artwork', sum(art), ALPINE_ART_LIMIT));
      for (const path of art) if (sizeOf(path) > LIMITS.file) wrong.push(`${path}: over the limit of ${LIMITS.file} bytes for one file`);
    }
  }
  table.push(line('all the games, once', sum(new Set([...scene, ...cities, ...all, ...[...parts.values(), ...laters.values()].flat()]))));
  if (wrong.length > 0) throw new Error(`Too large to download:\n${wrong.join('\n')}`);
  return table.join('\n');
}

/**
 * One share of the lists of files, for `readShare` in src/pwa/pack.ts. A file that several games share is described once in it.
 * `scene`, `later` and `rest` name the files that the page asks for by itself; those that no game of the share needs are left out.
 */
export function shareText(packs: readonly Pack[], scene: readonly string[] = [], later: readonly string[] = [], rest: readonly string[] = []): string {
  const files = new Map(packs.flatMap((pack) => pack.files.map((file) => [file[0], file] as const)));
  const places = new Map([...files.keys()].map((path, index) => [path, index]));
  const named = (name: string, paths: readonly string[]) => {
    const found = paths.flatMap((path) => places.get(path) ?? []);
    return found.length > 0 && { [name]: found };
  };
  const list: PackList = { files: [...files.values()], ...named('scene', scene), ...named('own', later), ...named('rest', rest), games: packs.map(({ only, ...pack }) => ({
    ...pack, files: pack.files.map(([path]) => places.get(path)!),
    ...(only && { only: Object.fromEntries(Object.entries(only).map(([language, paths]) => [language, paths.map((path) => places.get(path)!)])) }),
  })) };
  return JSON.stringify(list);
}

/** Written in the page: it always knows the lists of its own version, even once the site has another one. */
export const packsMeta = (shares: readonly string[]): string => `<meta name="packs" content="${shares.join(' ')}">`;
