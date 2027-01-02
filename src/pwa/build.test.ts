// The real build: the shape of the files depends on the bundler, so a made-up list of files cannot show that it is right.
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, type Rolldown } from 'vite';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { gamesAsked } from '../../e2e/asked';
import { WORLD_IDS } from '../audio/worlds';
import type { GameModule } from '../core/contract';
import { shareOf, sharesFor } from '../core/shares';
import { firstPart } from '../shell/catalogue/firstPart';
import cards from 'virtual:cards';
import { texts as limitTexts } from '../shell/limits/texts';
import { createLibrary } from './library';
import { readShare } from './pack';
import { writePacks } from './plugin';
import { FakeCaches, memory, start } from './testSite';
import { type Bundle, checkBudgets, coreSize, DEBUGGER, findCards, findCities, findCode, findCore, findInstrumentSamples, findKept, findLanguages, findLater, findLaters, findMusic, findPacks, findPainter, findParents, findParts, findRecordedPlayer, findRest, findScene, findShowcase, findSound, findStories, findWords, type GameWeight, LIMITS, SPARE, transferSize } from './packs';
import { CONTACT_EMAIL, privacyPages } from './privacy';

const modules = Object.values(import.meta.glob<GameModule>('../games/*/index.ts', { import: 'default', eager: true }));
const games: GameWeight[] = modules.map(({ meta: { id, weight, parts, skins, showcase } }) => ({ id, weight, parts, skins, showcase }));

type Output = Rolldown.RolldownOutput['output'][number];
async function bundle(output: Rolldown.OutputOptions = {}, outDir?: string): Promise<Record<string, Output>> {
  // The worktree may share a read-only node_modules, where the bundled config would write a temporary file.
  const result = await build({ configLoader: 'runner', logLevel: 'silent', build: { outDir, write: outDir !== undefined, rolldownOptions: { output } } }) as Rolldown.RolldownOutput;
  return Object.fromEntries(result.output.map((file) => [file.fileName, file]));
}
const plan = (files: Record<string, Output>) => files as unknown as Bundle;

beforeAll(() => vi.stubEnv('NODE_ENV', 'production')); // otherwise the build is one for development
afterAll(() => vi.unstubAllEnvs());

const original = ['', '-0', '-1', '-sites'].map(suffix => 'degringolade/paris-etoile' + suffix);
const extras = ['arc', 'facades', 'sol', 'rues0', 'rues1', 'fond0', 'fond1'].map(name => 'degringolade/paris-etoile-' + name);
const streetPacks = [...original, ...extras].sort();
const skiPrints = (files: Bundle) => ['descent-light', 'descent-dark', 'turn-light', 'turn-dark'].map((name) => {
  const paths = Object.keys(files).filter(path => new RegExp(`^assets/place-${name}-[\\w-]{8}\\.webp$`).test(path));
  expect(paths, name).toHaveLength(1);
  return paths[0];
});

/** Check the files served to players, including copied assets, credits and the worker.
 * Also recognise a renamed or inlined map by a sample from each actual data file. */
async function checkPublishedStreets(outDir: string, files: Bundle) {
  const modules = Object.values(files).flatMap(file => file.moduleIds ?? []).map(id => id.replaceAll('\\', '/'));
  expect(modules.filter(id => /\/degringolade\/(review\/|selection\/texts\.ts|parts\/streets\/(seine\.ts|data\/(?!etoile)))/.test(id))).toEqual([]);
  const drawings = modules.filter(id => id.includes('/degringolade/detail/'));
  expect(drawings.filter(id => /\/(?:opera|montmartre|iles|invalides|load)\./.test(id))).toEqual([]);
  expect(drawings.filter(id => id.includes('/data/')).map(id => id.split('/data/')[1]).sort())
    .toEqual(['horizon0', 'horizon1', 'map', 'rows0', 'rows1'].map(name => 'etoile/' + name + '.json'));
  const data = new URL('../games/degringolade/parts/streets/data/', import.meta.url);
  const samples = new Map<string, string>();
  for (const name of await readdir(data)) {
    const raw = await readFile(new URL(name, data), 'utf8');
    // A coordinate pair for landmarks, a run of the packed stream for roads and buildings.
    const pattern = name.endsWith('Sites.json') ? /\[-?\d+\.\d+,-?\d+\.\d+[\],]/ : /[^"\\`\n]{32}/;
    const match = raw.match(pattern);
    expect(match, name).toBeTruthy();
    samples.set(name, match![0]);
  }
  const found = new Set<string>();
  const privateContent = /\b(?:opera|iles|montmartre|invalides)\b|__KART_REVIEW__|paris-review|kart-race-night|[?&](?:paris|facade)=|\.get\(["'`](?:paris|facade)["'`]/i;
  for (const entry of await readdir(outDir, { recursive: true, withFileTypes: true })) {
    const path = join(entry.parentPath, entry.name);
    expect(path.slice(outDir.length)).not.toMatch(privateContent);
    if (!entry.isFile()) continue;
    const bytes = await readFile(path, 'utf8');
    expect(bytes.match(privateContent)?.[0], path).toBeUndefined();
    expect(bytes.match(/Opéra\b|Les Îles|The Islands|Fenêtres types, non relevées|Typical windows, not surveyed/)?.[0], path).toBeUndefined();
    for (const [name, sample] of samples) if (bytes.includes(sample)) found.add(name);
  }
  expect([...found].sort()).toEqual(['etoile0.json', 'etoile1.json', 'etoileSites.json']);
}

it('excludes private Paris circuits and stores both offline languages with every split word chunk', { timeout: 60_000 }, async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'stp-packs-'));
  try {
    const files = plan(await bundle({}, outDir));
    await checkPublishedStreets(outDir, files);
    const assets = join(outDir, 'assets');
    const shares = await Promise.all((await readdir(assets)).filter((name) => /^packs-.*\.json$/.test(name))
      .map((name) => readFile(join(assets, name), 'utf8')));
    const [player] = findRecordedPlayer(files);
    const worker = await readFile(join(outDir, 'sw.js'), 'utf8');
    // The licence link serves the exact source on request, outside every install and game.
    const database = 'scripts/streets/etoile.json';
    expect((await readFile(join(outDir, database))).equals(await readFile(database))).toBe(true);
    expect(worker).not.toContain(database);
    const packs = findPacks(files, games);
    const words = findWords(files);
    for (const language of ['fr', 'en'] as const) {
      const lists = shares.flatMap((share) => readShare(share, language).packs);
      expect(lists.map(pack => pack.id).filter(id => id.startsWith('degringolade/paris-')).sort(), language).toEqual(streetPacks);
      const pathsOf = (id: string) => lists.find((pack) => pack.id === id)!.files.map(([path]) => decodeURI(path.slice(2)));
      for (const id of ['sudoku', 'ecris-et-hop']) {
        const languages = pathsOf(id).flatMap((path) => /virtual:words-(fr|en)\//.exec(files[path]?.facadeModuleId ?? '')?.[1] ?? []);
        expect.soft(languages, `${id} in ${language}`).toEqual([language]);
      }
      const languages = pathsOf('bac-endormi').flatMap((path) => /\/scenario\.json\?language=(fr|en)$/.exec(files[path]?.facadeModuleId ?? '')?.[1] ?? []);
      expect(languages, `bac-endormi in ${language}`).toEqual([language]);
    }
    // Also exercise a small fixture with the real Sudoku files in a large pack.
    const largeSite: Record<string, string> = { 'index.html': '<head></head>' };
    const largeFiles = new Map([['sudoku', packs.get('sudoku')!]]);
    const largeFs = memory(largeSite);
    const { shares: [largeShare] } = await writePacks({
      ...largeFs,
      readFile: (path) => path === 'dist/index.html' ? largeFs.readFile(path) : readFile(join(outDir, path.slice(5))),
    }, 'dist', [{ id: 'sudoku', weight: 'large' }], largeFiles, [], words);
    const base = 'https://games.example/';
    for (const [id, available] of [['sudoku', [largeSite[largeShare]]], ['flipper/tour-du-monde', shares]] as const) {
      for (const [before, after] of [['fr', 'en'], ['en', 'fr']] as const) {
        const caches = new FakeCaches();
        const storage = caches as unknown as CacheStorage;
        const packsIn = (language: 'fr' | 'en') => available.flatMap((share) => readShare(share, language).packs);
        const published = packsIn(before).find((pack) => pack.id === id)!;
        expect(id.includes('/') ? published.part : published.large, id).toBe(true);
        const library = createLibrary();
        const online = async (url: string) => new Response(await readFile(join(outDir, decodeURI(url.slice(base.length)))));
        await library.open(packsIn(before), { base, caches: storage, fetch: online });
        expect(await library.ensure(id), `download ${id} in ${before}`).toBe(true);

        const offline = vi.fn(async () => new Response(null, { status: 503 }));
        const reopened = createLibrary();
        await reopened.open(packsIn(after), { base, caches: storage, fetch: offline });
        expect.soft(await reopened.ensure(id), `reopen ${id} offline in ${after}`).toBe(true);
        expect.soft(offline, `network requests for ${id} in ${after}`).not.toHaveBeenCalled();
        const active = [...words].find(([path, language]) => language === after && files[path].facadeModuleId?.endsWith(`/${id}`))![0];
        const serving = start({ 'sw.js': worker }, base, caches, [], {});
        expect.soft(await serving.request(base + encodeURI(active)), `${id} words in ${after}`).toBe(await readFile(join(outDir, active), 'utf8'));
        expect.soft(serving.fetch).not.toHaveBeenCalled();
      }
    }

    const downloads = JSON.parse(/const GAMES = (\{.*?\n\});/s.exec(worker)![1]) as Record<string, [string, string][]>;
    // The two drawings now share one immutable atlas. Only Étoile may
    // fetch its painter, even when the first race uses the plain grid.
    const sheet = Object.keys(files).filter(name =>
      files[name].moduleIds?.some(id => id.replaceAll('\\','/').endsWith('/degringolade/parts/streets/paving.ts')));
    expect(sheet).toHaveLength(1);
    expect(packs.get(original[0])).toContain(sheet[0]);
    for (const [id, paths] of packs) if (!streetPacks.includes(id)) expect(paths).not.toContain(sheet[0]);
    const drawings = Object.keys(files).filter(name =>
      files[name].moduleIds?.some(id => /\/degringolade\/detail\/(?!public\.|survey\.)/.test(id.replaceAll('\\','/'))));
    expect(drawings.length).toBeGreaterThanOrEqual(extras.length);
    const stored = JSON.parse(/const FILES = (\[.*?\n\]);/s.exec(worker)![1]);
    const kept = new Set(stored.map(([path]: [string, string]) => path));
    for (const path of skiPrints(files)) {
      const url = './' + path;
      expect(kept.has(url), path).toBe(false);
      expect(Object.keys(downloads).filter(id => downloads[id].some(([file]) => file === url)), path).toEqual(['par-les-cornes']);
    }
    expect(downloads.degringolade).toBeUndefined();
    for (const path of packs.get('degringolade')!) expect(kept.has('./'+path), path).toBe(true);
    for (const path of drawings) {
      expect(kept.has('./'+path), path).toBe(false);
      const owners = [...packs].filter(([, paths]) => paths.includes(path)).map(([id]) => id);
      expect(owners.length, path).toBeGreaterThan(0);
      for (const id of owners) {
        expect(extras).toContain(id);
        expect(downloads[id]).toContainEqual(['./'+path, expect.stringMatching(/^sha256-/)]);
      }
    }
    const caches = new FakeCaches(), storage = caches as unknown as CacheStorage;
    const library = createLibrary();
    const ids = ['degringolade', ...original];
    const available = (lang: 'fr' | 'en') => shares.flatMap(share => readShare(share, lang).packs);
    expect(available('fr').find(pack => pack.id === ids[0])?.large ?? false).toBe(false);
    // A worker installs both languages of a small game on first visit.
    const install = await caches.open('first-install');
    for (const path of packs.get('degringolade')!) await install.put(base + encodeURI(path), new Response(await readFile(join(outDir, path))));
    await library.open(available('fr'), { base, caches: storage,
      fetch: async url => new Response(await readFile(join(outDir,decodeURI(String(url).slice(base.length))))) });
    for (const id of ids) expect(await library.ensure(id),id).toBe(true);
    for (const path of drawings) expect(await caches.match(base + encodeURI(path))).toBeUndefined();
    for (const id of extras) expect(await library.ensure(id),id).toBe(true);
    const noNetwork = vi.fn(async () => new Response(null, { status:503 }));
    const reopened = createLibrary();
    await reopened.open(available('en'), { base, caches: storage, fetch: noNetwork });
    for (const id of [...ids, ...extras]) expect(await reopened.ensure(id),id).toBe(true);
    const serving = start({ 'sw.js': worker }, base, caches, [], {});
    for (const path of drawings) expect(await serving.request(base+encodeURI(path))).toBe(await readFile(join(outDir,path),'utf8'));
    expect(serving.fetch).not.toHaveBeenCalled();
    expect(noNetwork).not.toHaveBeenCalled();
    expect(Object.keys(downloads).filter(id => id.startsWith('degringolade/paris-')).sort()).toEqual(streetPacks);
    const offline = downloads['flipper/recorded-loops'];
    expect(offline).toContainEqual([`./${player}`, expect.stringMatching(/^sha256-/)]);
    expect(offline).toContainEqual(['./music/ile-au-tresor.mp3', expect.stringMatching(/^sha256-/)]);
    const part = new Set(downloads['flipper/tour-du-monde'].map(([path]) => path));
    const tableWords = [...words.keys()].filter((path) => files[path].facadeModuleId?.endsWith('/flipper/tour-du-monde'));
    expect(tableWords.map((path) => words.get(path)).sort()).toEqual(['en', 'fr']);
    for (const path of tableWords) expect(part.has(`./${path}`), path).toBe(true);
    const small = new Set([...findLater(files, packs), ...findKept(files, games)]);
    // Large games also own language chunks. Check every such chunk
    // against both the install list and each on-demand owner's list.
    const heavy = new Set(games.filter(g => g.weight === 'large').map(g => g.id));
    const optional = (id: string) => id.includes('/') || heavy.has(id);
    const onDemand = [...packs].filter(([id]) => optional(id));
    for (const [id, paths] of packs) if (!optional(id)) for (const path of paths) small.add(path);
    for (const path of words.keys()) {
      const url = `./${encodeURI(path)}`;
      const owners = onDemand.filter(([, list]) => list.includes(path)).map(([id]) => id);
      const inBase = small.has(path) || owners.length === 0;
      expect(kept.has(url), path).toBe(inBase);
      for (const id of owners) expect(downloads[id].some(([file]) => file === url), `${id}: ${path}`).toBe(!inBase);
    }
    expect(stored).toContainEqual(offline.find(([path]) => path === `./${player}`));
    expect(await readFile(join(outDir, 'index.html'), 'utf8')).not.toContain(player);
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }
});

it('gives each game a file of its own, within the limits, and none to the page', { timeout: 60_000 }, async () => {
  const files = await bundle();
  for (const language of ['fr', 'en'] as const) {
    const policy = files[privacyPages[language].file];
    expect(policy?.type).toBe('asset');
    const html = policy.type === 'asset' ? String(policy.source) : '';
    expect(html).toContain(`<html lang="${language}">`);
    expect(html).toContain('16987231 Canada Inc.');
    expect(html).toContain('/api/games/v1/me');
    expect(html).toContain('ca.senttech.games.flipper');
    expect(html).not.toContain('<script');
    expect(html.includes('href="mailto:')).toBe(Boolean(CONTACT_EMAIL.trim()));
  }
  const packs = findPacks(plan(files), games);
  expect(packs.size).toBeGreaterThan(10);
  const owners = new Map<string, string[]>();
  for (const [id, list] of packs) for (const path of list) owners.set(path, [...(owners.get(path) ?? []), id]);
  for (const { id } of games) expect([...owners.values()].filter((ids) => ids.length === 1 && ids[0] === id), id).not.toEqual([]);
  const core = findCore(plan(files));
  expect([...owners.keys()].filter((path) => core.has(path))).toEqual([]);

  // The page of a game, its round, its tutorial, what guards a child and the 2D renderer are not in the page: each game has them in its list.
  const rest = findRest(plan(files));
  expect(rest).not.toEqual([]);
  for (const [id, list] of packs) if (!id.includes('/')) expect(list.slice(0, rest.length), id).toEqual(rest);
  // So is the table that says where the code of each game is: the page names none of them.
  const code = findCode(plan(files));
  expect(code).toHaveLength(sharesFor(games.length));
  for (const { id } of games) expect(packs.get(id), id).toContain(code[shareOf(id, code.length)]);
  for (const path of core) for (const { id } of games) expect('code' in files[path] ? files[path].code : '', `${path} names ${id}`).not.toContain(`/src/games/${id}/`);
  const modulesOf = (paths: Iterable<string>) => [...paths].flatMap((path) => plan(files)[path].moduleIds ?? []);
  for (const name of ['/src/shell/GameCanvas.tsx', '/src/shell/HowToPlay.tsx', '/src/shell/learning/TimeUp.tsx', '/src/shell/learning/Unlock.tsx', '/src/shell/roundPolicy.ts', '/src/gl/renderer.ts', '/src/core/session.ts']) {
    expect(modulesOf(core).filter((id) => id.endsWith(name)), name).toEqual([]);
    expect(modulesOf(rest).filter((id) => id.endsWith(name)), name).toHaveLength(1);
  }
  const later = findLater(plan(files), packs);
  for (const name of ['/src/shell/ImageSetting.tsx', '/src/shell/ViewControls.tsx']) {
    expect(modulesOf([...core, ...rest]).filter((id) => id.endsWith(name)), name).toEqual([]);
    expect(modulesOf(later).filter((id) => id.endsWith(name)), name).toHaveLength(1);
  }

  // What the first page needs is in one file, beside the first scripts: src/shell/build/pageCode.ts.
  expect([...core].filter((path) => modulesOf([path]).some((id) => id.includes('/src/shell/') && id.endsWith('.tsx')))).toHaveLength(1);
  // Its styles come with index.html, not once the first script runs.
  const html = 'source' in files['index.html'] ? String(files['index.html'].source) : '';
  const styles = [...core].filter((path) => path.endsWith('.css'));
  expect(styles).not.toEqual([]);
  expect(styles.filter((path) => !html.includes(path))).toEqual([]);

  // The page of the settings is apart: in no game, and kept with the app, as all that the page asks for by itself. It holds its own screens, and nothing that a game or a limit needs.
  const parents = findParents(plan(files));
  expect(parents).not.toEqual([]);
  expect(modulesOf(parents).flatMap((id) => /.*\/src\/(.+\.tsx?)$/.exec(id)?.[1] ?? []).sort()).toEqual(['pwa/privacy.ts', 'shell/LanguageChoice.tsx', 'shell/Select.tsx', 'shell/learning/ParentsPage.tsx', 'shell/limits/LimitsPage.tsx', 'shell/limits/LimitsPanel.tsx', 'shell/limits/fields.tsx', 'shell/limits/reports.ts']);
  expect(parents.filter((path) => core.has(path) || rest.includes(path) || owners.has(path))).toEqual([]);
  expect(findLater(plan(files), packs)).toEqual(expect.arrayContaining(parents));

  // The French recordings and their controls are loaded when their game opens.
  const recorded = Object.keys(files).filter((path) => modulesOf([path]).some((id) => id.endsWith('/shell/voice/recorded.ts')));
  expect(recorded).toHaveLength(1);
  expect(recorded.filter((path) => core.has(path) || rest.includes(path) || owners.has(path))).toEqual([]);

  // Each debugger is loaded on demand and absent from the default packs.
  const debuggers = Object.keys(files).filter((path) => DEBUGGER.test(path));
  expect(debuggers.map(path => path.split('/').at(-1)!.split('-')[0]).sort()).toEqual(['ergo', 'profileSpaces']);
  expect(files).not.toHaveProperty(['debug/kart-machines.html']);
  expect(modulesOf(Object.keys(files)).some(id => id.endsWith('/kartMachinesDebug.ts'))).toBe(false);
  expect(packs.get('degringolade')).toContainEqual(expect.stringMatching(/^assets\/kartMachines-/));
  const kartSelection = findLaters(plan(files), ['degringolade']).get('degringolade, selection')!;
  expect(modulesOf(kartSelection)).toEqual(expect.arrayContaining([
    expect.stringMatching(/src\/carousel\/Carousel\.tsx$/),
    expect.stringMatching(/src\/games\/degringolade\/selectionMaps\.ts$/),
  ]));
  expect(kartSelection.filter(path => core.has(path) || packs.get('degringolade')!.includes(path))).toEqual([]);
  expect([...core, ...owners.keys(), ...findLater(plan(files), packs)].filter((path) => DEBUGGER.test(path))).toEqual([]);

  // So are the drawings behind the painted boxes, asked for only when a box cannot be loaded.
  expect(Object.keys(files).filter((path) => SPARE.test(path))).toHaveLength(2); // one for each language
  expect([...core, ...owners.keys(), ...findLater(plan(files), packs)].filter((path) => SPARE.test(path))).toEqual([]);

  // The painted pictures come after the page, all of them, and belong to no game.
  // The two mountains of the ski descent are textures of its 3D scene: they come with that part alone, under its own budget in packs.ts.
  const mountain = /\/alpine-(?:ridges|near)-[\w-]{8}\.webp$/;
  const mountains = Object.keys(files).filter((path) => mountain.test(path));
  expect(mountains).toHaveLength(2);
  expect(mountains.filter((path) => core.has(path) || packs.get('poudre-d-escampette')!.includes(path))).toEqual([]);
  expect(findParts(plan(files), games).get('poudre-d-escampette/combe')).toEqual(expect.arrayContaining(mountains));
  // So is the painted horizon of Par les cornes: a texture of its scene, in the files of that large game and of no other.
  const horizon = /\/horizon-[\w-]{8}\.webp$/;
  const horizons = Object.keys(files).filter((path) => horizon.test(path));
  expect(horizons).toHaveLength(1);
  expect(horizons.filter((path) => core.has(path))).toEqual([]);
  expect(owners.get(horizons[0])).toEqual(['par-les-cornes']);
  const prints = skiPrints(plan(files));
  for (const path of prints) {
    expect(core.has(path), path).toBe(false);
    expect(later, path).not.toContain(path);
    expect(owners.get(path), path).toEqual(['par-les-cornes']);
  }
  const painted = Object.keys(files).filter((path) => path.endsWith('.webp') && !mountain.test(path) && !horizon.test(path) && !prints.includes(path));
  expect(painted.length).toBeGreaterThan(20);
  expect(painted.filter((path) => core.has(path) || owners.has(path))).toEqual([]);
  expect(later).toEqual(expect.arrayContaining(painted));

  // Every world of Petit Saut is kept with the app, whole. The parts of the other games wait for the player.
  const kept = findKept(plan(files), games);
  const choices = [...findParts(plan(files), games)];
  const whole = (id: string) => choices.filter(([name, list]) => name.startsWith(`${id}/`) && list.every((path) => kept.includes(path))).length;
  expect(whole('petit-saut')).toBe(4);
  for (const { id } of games) if (id !== 'petit-saut') expect(whole(id), id).toBe(0);

  // The 3D part is in the lists of the games in 3D, and of no other: a 2D game does not wait for it. The page never loads it by itself.
  const scene = findScene(plan(files));
  const showcase = findShowcase(plan(files));
  expect(showcase.some(path => path.endsWith('.css'))).toBe(true);
  const exhibits = modules.filter(m => m.meta.showcase).map(m => m.meta.id).sort();
  for (const file of ['/src/shell/Showcase.tsx', '/src/gl3d/turntable.ts']) {
    const chunks = Object.keys(files).filter(path => modulesOf([path]).some(id => id.endsWith(file)));
    expect(chunks).toHaveLength(1);
    expect(showcase).toContain(chunks[0]);
    expect([...(owners.get(chunks[0]) ?? [])].sort()).toEqual(exhibits);
    expect([...core, ...rest, ...scene, ...findLater(plan(files), packs)]).not.toContain(chunks[0]);
  }
  expect(scene).not.toEqual([]);
  // A story with a bench draws its things in 3D, over a picture that stays flat.
  const solid = [...modules.filter((module) => module.scene).map(({ meta }) => meta.id), 'station-muette'].sort();
  for (const path of scene) expect([...(owners.get(path) ?? [])].sort(), path).toEqual(solid);
  expect(scene.filter((path) => core.has(path) || findLater(plan(files), packs).includes(path))).toEqual([]);
  // Nothing of it stays behind in the page.
  const insideCore = [...core].flatMap((path) => plan(files)[path].moduleIds ?? []).filter((id) => /\/src\/gl3d\/|@sentropic\/scene\/dist\/(bake|camera|faces|fluid|fluidMeter|geometry|hazards|loft|materials|matrix|moods|offscreen|picking|plate|quality|renderer|scaled|scene|shaders|shadows|shapes|solid|stage|stepped|stuffs|surfaces|testing|theme|turning|types)\.js/.test(id));
  expect(insideCore).toEqual([]);

  // The audio engine is apart, and each music in a file of its own: in no game, and not among what the page asks for by itself.
  const sound = findSound(plan(files));
  expect(sound).toHaveLength(1);
  const music = findMusic(plan(files));
  expect(music.size).toBe(WORLD_IDS.filter((id) => !id.endsWith('-calme')).length); // a calm version is in the file of the lively one
  const heard = [...sound, ...[...music.values()].flat()];
  expect(new Set(heard).size).toBe(heard.length);
  expect(heard.filter((path) => core.has(path) || owners.has(path) || findLater(plan(files), packs).includes(path))).toEqual([]);
  const instrumentSamples = findInstrumentSamples(plan(files));
  expect(instrumentSamples).toHaveLength(1);
  expect(instrumentSamples.filter((path) => core.has(path) || owners.has(path) || heard.includes(path) || findLater(plan(files), packs).includes(path))).toEqual([]);
  const recordedPlayer = findRecordedPlayer(plan(files));
  expect(recordedPlayer).toHaveLength(1);
  const [player] = recordedPlayer;
  for (const name of ['recorded', 'recorded-file', 'recorded-loops']) {
    expect(Object.keys(files).filter((path) => modulesOf([path]).some((id) => id.endsWith(`/src/audio/${name}.ts`)))).toEqual(recordedPlayer);
  }
  expect([...core, ...rest, ...heard, ...findLater(plan(files), packs)]).not.toContain(player);
  expect(owners.has(player)).toBe(false);
  expect(plan(files)[sound[0]].dynamicImports).toContain(player);

  // Opening one game asks for the code of no other one, although some of its files are in several lists.
  const page = 'https://games.example/stp/';
  const lists = [...packs].map(([id, list]) => ({ id, files: list.map((path) => [`./${path}`, '', 1] as const) }));
  for (const [id, list] of packs) expect(gamesAsked(lists, list.map((path) => page + path), page)).toEqual([id]);

  // A limit that is exceeded throws. A game that says it is large has a higher one: the build itself checks it.
  const sizes = new Map(Object.values(files).map((file) => {
    const content = file.type === 'chunk' ? file.code : file.source;
    return [file.fileName, transferSize(file.fileName, typeof content === 'string' ? new TextEncoder().encode(content) : content)] as const;
  }));
  const parts = findParts(plan(files), games);
  const budgets = (weights: ReadonlyMap<string, number>) => checkBudgets(coreSize(plan(files), weights), games, packs, weights, findLater(plan(files), packs), scene, parts, sound, music, findCities(plan(files)), findLaters(plan(files), packs.keys()), new Map([...findStories(plan(files)), ...findWords(plan(files))]), findPainter(plan(files)), rest, { recordedPlayer, instrumentSamples, showcase, code, cards: [...findCards(plan(files)).values()] });
  expect(budgets(sizes)).toContain('recorded music player');
  expect(() => budgets(new Map(sizes).set(player, LIMITS.recordedPlayer + 1))).toThrow('recorded music player: 8001 bytes');
  expect(rest.reduce((total, path) => total + sizes.get(path)!, 0)).toBeGreaterThan(LIMITS.rest * 0.8);
  // The limit of the 3D part stays near its weight: when it becomes lighter, the limit goes down too.
  expect(scene.reduce((total, path) => total + sizes.get(path)!, 0)).toBeGreaterThan(LIMITS.scene * 0.8);

  // The story of a part is in its own file, and nowhere else: neither in the page nor in what the game always loads.
  for (const { meta: { id, parts: named } } of modules.filter((module) => module.meta.parts)) {
    for (const value of named!.only ?? [named!.first]) expect([...parts.keys()]).toContain(`${id}/${value}`);
    for (const [name, list] of parts) if (name.startsWith(`${id}/`)) expect(list.filter((path) => core.has(path) || scene.includes(path)), name).toEqual([]);
  }

  // The flat view of the pinball comes after its code, and is kept offline with the app: a round can start in 2D without a connection.
  const flatFiles = findLaters(plan(files), packs.keys()).get('flipper, later')!;
  expect(flatFiles.length).toBeGreaterThan(0);
  for (const [name, list] of packs) if (name.startsWith('flipper')) expect(list.filter((path) => flatFiles.includes(path)), name).toEqual([]);

  // The texts of a game made of parts are in one file for each language, and so are those of each part: both on the device, one of them read.
  const translatedGames = ['flipper', 'echecs', 'ecris-et-hop'].map(name => [name, packs.get(name)!] as const);
  for (const [name, list] of [...translatedGames, ...parts]) {
    const words = list.filter((path) => files[path].type === 'chunk' && ((files[path] as Rolldown.OutputChunk).facadeModuleId ?? '').includes(`words-`));
    // The pinball comes with its first part. Chess and Écris, et hop ! have one pair each.
    const languages = words.map(path => /words-(fr|en)/.exec((files[path] as Rolldown.OutputChunk).facadeModuleId!)![1]).sort();
    const ownWords = translatedGames.some(([game]) => game === name) || name.startsWith('flipper/');
    expect(languages, name).toEqual(name === 'flipper' ? ['en', 'en', 'fr', 'fr'] : ownWords ? ['en', 'fr'] : []);
  }
  const told = (list: readonly string[]) => list.map((path) => ('code' in files[path] ? files[path].code : '')).filter((code) => code.includes('Les deux flippers ensemble') || code.includes('Both flippers together'));
  const both = told(packs.get('flipper')!);
  expect(both).toHaveLength(2);
  for (const code of both) expect(code.includes('Les deux flippers ensemble') && code.includes('Both flippers together')).toBe(false);

  // The page holds no text of the shell: it loads those of one language, with the cards of the first screen. No list of a game has them.
  const contents = [...core].map((path) => ({ path, text: String('code' in files[path] ? files[path].code : files[path].source) }));
  const spoken = findLanguages(plan(files));
  expect([...spoken.keys()]).toEqual(['fr', 'en']);
  for (const language of ['fr', 'en'] as const) {
    const said = limitTexts[language].last.break;
    expect(contents.filter(({ text }) => text.includes(said)).map(({ path }) => path)).toEqual([]);
    const path = spoken.get(language)!;
    const { code } = files[path] as Rolldown.OutputChunk;
    expect([code.includes(said), code.includes(limitTexts[language === 'fr' ? 'en' : 'fr'].last.break)]).toEqual([true, false]);
    // All the cards are in a file of their own; the page has the outline of the shelves, and the cards of the first screen.
    const all = (files[findCards(plan(files)).get(language)!] as Rolldown.OutputChunk).code;
    for (const { id } of games) expect(all, id).toContain(`"id":"${id}","title"`);
    const named = games.filter(({ id }) => code.includes(`"id":"${id}","title"`)).map(({ id }) => id);
    // The alphabetical order is that of the language: this test speaks French.
    if (language === 'fr') expect(named.sort()).toEqual(firstPart(cards).cards.map(({ meta }) => meta.id).sort());
    expect(named.length).toBeGreaterThan(5);
    expect(named.length).toBeLessThan(games.length);
    expect(owners.has(path) || findLater(plan(files), packs).includes(path)).toBe(false);
    expect(coreSize(plan(files), sizes, language)).toBe([...core, path].reduce((total, name) => total + sizes.get(name)!, sizes.get('index.html')!));
  }
  expect(contents.filter(({ path, text }) => path.endsWith('.css') && text.includes('/*')).map(({ path }) => path)).toEqual([]);
});

/** A site made of these modules, as `name: code` under src/. */
async function small(sources: Record<string, string>): Promise<Record<string, Output>> {
  const result = await build({
    configFile: false, logLevel: 'silent', base: './',
    plugins: [{
      name: 'made-up',
      resolveId: (id, from) => (id === 'main' ? '/site/src/main.js' : from?.startsWith('/site/') && /^\.\.?\//.test(id) ? new URL(id, `file://${from}`).pathname : null),
      load: (id) => sources[id.replace('/site/src/', '')] ?? null,
    }],
    build: { write: false, modulePreload: false, rolldownOptions: { input: 'main' } },
  }) as Rolldown.RolldownOutput;
  return Object.fromEntries(result.output.map((file) => [file.fileName, file]));
}

it('gives each part of a game a file of its own, with what only the parts share apart from the game', { timeout: 60_000 }, async () => {
  const lazy = (name: string) => `() => import('./games/tales/${name}.js')`;
  const files = await small({
    'main.js': `globalThis.load = [${['index', 'parts/one', 'parts/two'].map(lazy).join(', ')}];`,
    'games/tales/index.js': "import { kit } from './kit.js'; export default ['the game', kit];",
    'games/tales/kit.js': "export const kit = ['what the game and its parts share', globalThis.x];",
    'games/tales/parts/one.js': "import { kit } from '../kit.js'; export default ['the first story', kit];",
    'games/tales/parts/two.js': "import { kit } from '../kit.js'; export default ['the second story', kit];",
  });
  // The names of the modules of a real game.
  const bundled = Object.fromEntries(Object.entries(plan(files)).map(([name, file]) => [name, {
    ...file, imports: file.imports, dynamicImports: file.dynamicImports, moduleIds: file.moduleIds?.map((id) => id.replace(/\.js$/, '.ts')), facadeModuleId: file.facadeModuleId?.replace(/\.js$/, '.ts'),
  }]));
  const packs = findPacks(bundled, [{ id: 'tales', parts: { option: 'tale', first: 'one' } }]);
  const said = (id: string) => ['the game', 'what the game and its parts share', 'the first story', 'the second story']
    .filter((words) => packs.get(id)!.some((path) => String((files[path] as Rolldown.OutputChunk).code).includes(words)));
  expect([...packs.keys()]).toEqual(['tales', 'tales/two']);
  expect(said('tales')).toEqual(['the game', 'what the game and its parts share', 'the first story']);
  expect(said('tales/two')).toEqual(['the second story']);
});

it('refuses a build that puts two games in the same file', { timeout: 60_000 }, async () => {
  const [a, b] = games.map(({ id }) => id);
  const files = await bundle({ codeSplitting: { groups: [{ name: 'together', test: new RegExp(`/src/games/(${a}|${b})/`) }] } });
  expect(() => findPacks(plan(files), games)).toThrow(`several games: ${a}, ${b}`);
});
