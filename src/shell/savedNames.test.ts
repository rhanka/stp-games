// What the site keeps on the device: two entries of the same name would erase each other. Nobody declares them all in one place, so this reads the sources.
import { expect, it } from 'vitest';

type Sources = Readonly<Record<string, string>>;
const sources = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.{ts,tsx}', '!../**/testing/**'], { query: '?raw', import: 'default', eager: true });
const gameOf = (path: string) => /\/games\/([^/]+)\//.exec(path)?.[1];
const gamesOf = (files: Sources) => Object.keys(files).filter((path) => /\/games\/[^/]+\/index\.ts$/.test(path)).map((path) => gameOf(path)!);

interface Entry { name: string; path: string; game?: string }

/** Every name written after `stp-games.`, with the game that it belongs to. A module that needs the entry of another one imports its name. */
function entriesOf(files: Sources): Entry[] {
  const games = gamesOf(files);
  return Object.entries(files).flatMap(([path, code]) => [...code.matchAll(/stp-games\.([^'"`\s]*)/g)].flatMap(([, name]): Entry[] => {
    if (!name) throw new Error(`${path}: this test cannot tell a name of stp-games that is put together`);
    if (!name.includes('$')) return [{ name, path, game: gameOf(path) }];
    // The journey of a game of grids or of tiles is under the name of that game.
    const engine = /\/(grids|tiles)\/\w+\.ts$/.exec(path)?.[1];
    if (engine && name === '${id}') {
      return games.filter((game) => Object.entries(files).some(([file, text]) => gameOf(file) === game && new RegExp(`from ['"][./]+/${engine}/`).test(text))).map((game) => ({ name: game, path, game }));
    }
    const before = /^([\w-]+\.)\$\{\w+\}$/.exec(name)?.[1];
    if (!before || gameOf(path)) throw new Error(`${path}: this test cannot tell the names of stp-games.${name}`);
    return games.map((game) => ({ name: before + game, path }));
  }));
}

/** A game keeps its entries under its own name, which no entry of the shell or of an engine can begin with. */
function faultsOf(files: Sources): string[] {
  const games = gamesOf(files);
  const entries = entriesOf(files);
  return entries.flatMap(({ name, path, game }, i) => {
    const first = name.split('.')[0];
    const same = entries.findIndex((entry) => entry.name === name);
    return [
      ...(same < i ? [`stp-games.${name} is in ${entries[same].path} and in ${path}`] : []),
      ...(game !== undefined && first !== game ? [`stp-games.${name}, in ${path}, does not begin with the name of its game`] : []),
      ...(game === undefined && games.includes(first) ? [`stp-games.${name}, in ${path}, has the name of a game`] : []),
    ];
  });
}

it('gives each saved entry a name of its own over the whole site', () => {
  expect(entriesOf(sources).length).toBeGreaterThan(gamesOf(sources).length + 10);
  expect(entriesOf(sources).map(({ name }) => name)).toEqual(expect.arrayContaining(['ratings', 'image.serpent', 'petit-saut.2', 'un-chat-par-jardin', 'dernier-pion']));
  expect(faultsOf(sources)).toEqual([]);
});

it('refuses a name used twice, a game named as an entry of the shell, and an entry of a game under another name', () => {
  const site = { '../games/a/index.ts': "const KEY = 'stp-games.a.2';", './ratings/store.ts': "'stp-games.ratings'", './image.ts': '`stp-games.image.${game}`', '../grids/progress.ts': '`stp-games.${id}`' };
  expect(faultsOf(site)).toEqual([]);
  const faults = (more: Sources) => faultsOf({ ...site, ...more });
  expect(faults({ './other.ts': "'stp-games.ratings'" })).toEqual(['stp-games.ratings is in ./ratings/store.ts and in ./other.ts']);
  expect(faults({ '../games/ratings/index.ts': '' })).toEqual(['stp-games.ratings, in ./ratings/store.ts, has the name of a game']);
  expect(faults({ '../games/image/index.ts': '' })).toHaveLength(2); // the choice of the picture of each game
  expect(faults({ '../games/a/store.ts': '"stp-games.b"' })).toEqual(['stp-games.b, in ../games/a/store.ts, does not begin with the name of its game']);
  // The engine of the grids already keeps the journey under this name.
  expect(faults({ '../games/a/store.ts': "import { x } from '../../grids/game';\nconst KEY = 'stp-games.a';" })).toHaveLength(1);
  expect(faults({ '../games/a/store.ts': 'import { x } from "../../grids/game";\nconst KEY = "stp-games.a";' })).toHaveLength(1);
  // So does that of the tiles, for its own games only.
  expect(faults({ '../tiles/store.ts': '`stp-games.${id}`', '../games/a/store.ts': "import { x } from '../../tiles/game';" })).toHaveLength(0);
  expect(faults({ '../tiles/store.ts': '`stp-games.${id}`', '../games/a/store.ts': "import { x } from '../../tiles/game';\nconst KEY = 'stp-games.a';" })).toHaveLength(1);
  expect(() => faults({ './other.ts': '`stp-games.${a}${b}`' })).toThrow('./other.ts: this test cannot tell');
  expect(() => faults({ './other.ts': "'stp-games.' + name" })).toThrow('./other.ts: this test cannot tell');
});
