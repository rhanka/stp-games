import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

const root = new URL('../../', import.meta.url);
const read = (file: string) => readFileSync(new URL(file, root), 'utf8');
const entries = (type: string) => {
  const declaration = new RegExp(`type ${type} = ([\\s\\S]+?);`).exec(read('src/core/storage.ts'))?.[1] ?? '';
  return [...declaration.matchAll(/'([^']+)'/g)].map(([, entry]) => entry);
};
const games = readdirSync(new URL('src/games/', root), { withFileTypes: true }).filter(item => item.isDirectory()).map(item => item.name);
const gameEntries = () => [...entries('GameEntry'), ...entries('GridEntry'), ...entries('TileEntry')];

test('production code gets browser storage and entry names from core', () => {
  const allowed = new Set(['src/core/storage.ts', 'src/shell/testPage.ts']);
  const files = ['index.html', ...['src', 'public'].flatMap(folder =>
    readdirSync(new URL(folder, root), { recursive: true, withFileTypes: true })
      .filter(file => file.isFile()).map(file => relative(fileURLToPath(root), join(file.parentPath, file.name))))];
  const accessed = files.filter(file => /\.(?:[cm]?[jt]sx?|html)$/.test(file)
    && !allowed.has(file) && !/\.(?:test|e2e)\.[jt]sx?$|\/testing\//.test(file))
    .filter(file => {
      const code = read(file).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
      return /\b(?:localStorage|sessionStorage|indexedDB|cookieStore|openDatabase)\b|document\.cookie\b|['`]stp-games\.|\.(?:getItem|setItem|removeItem)\(\s*['"`]/.test(code);
    });
  expect(accessed).toEqual([]);
});

test('each entry has a unique name and a scope in the storage table', () => {
  const docs = read('docs/GAME_CONTRACT.md');
  const documented = (scope: string) => docs.split('\n').filter(line => line.startsWith(`| ${scope},`))
    .flatMap(line => [...line.matchAll(/`([^`]+)`/g)].map(([, entry]) => entry));
  const device = [...entries('DeviceEntry'), 'active-slot', 'image.<game>', 'slot.<id>'];
  const profile = entries('ProfileEntry');
  expect(documented('Profile').sort()).toEqual([...profile, ...gameEntries()].sort());
  expect(documented('Device').sort()).toEqual(device.sort());
  const all = [...profile, ...device, ...gameEntries()];
  expect(new Set(all).size).toBe(all.length);
  for (const key of [...profile, ...device]) expect(games, key).not.toContain(key.split('.')[0]);
  for (const key of gameEntries()) expect(games, key).toContain(key.split('.')[0]);
});

test('every game using the grid or tile stores is classified', () => {
  const using = (pattern: RegExp) => games.filter(name => pattern.test(read(`src/games/${name}/index.ts`))).sort();
  expect(using(/\bgridGame\(|\bturnGame\(|\bpondsGame\(/)).toEqual(entries('GridEntry').sort());
  expect(using(/\bcreateTileGame\(|from '\.\.\/\.\.\/tiles\/store'/)).toEqual(entries('TileEntry').sort());
});
