// Two players on two devices are not open to anyone yet: there is no real provider of accounts. The site must not reach their code, nor the accounts of
// the trial. The day there is a provider, the first test goes, and the one of the trial stays.
import { expect, it } from 'vitest';
import page from '../../index.html?raw';
import { together } from './open';
import { stopPage } from './stop';

const sources = import.meta.glob<string>(['../**/*.ts', '../**/*.tsx', '!../**/*.test.ts', '!../**/*.d.ts'], { query: '?raw', import: 'default', eager: true });
const ROOMS = /\/core\/net\/|\/src\/duo\/|\/online\//;

const files = new Map(Object.entries(sources).map(([path, code]) => [new URL(path, 'file:///src/duo/').pathname, code]));

/** Every file that these ones lead to, whatever the form of the import. A type is no code. */
function reached(entries: readonly string[]): Set<string> {
  const seen = new Set<string>();
  const visit = (path: string) => {
    if (seen.has(path)) return;
    seen.add(path);
    for (const [, from] of files.get(path)!.replace(/\/\*[\s\S]*?\*\/|^import type .*$/gm, '').matchAll(/\b(?:from|import)\s*\(?\s*'(\.[^']+)'/g)) {
      const target = new URL(from, `file://${path}`).pathname;
      const found = [target, `${target}.ts`, `${target}.tsx`].find((name) => files.has(name));
      if (found) visit(found);
    }
  };
  entries.forEach(visit);
  return seen;
}

const games = [...files.keys()].filter((path) => /^\/src\/games\/[^/]+\/index\.ts$/.test(path));

it('has no provider: neither the site nor any game reaches more than the empty way in', () => {
  expect(games.length).toBeGreaterThan(15);
  const site = reached(['/src/start.ts', '/src/main.tsx', ...games]);
  expect(site.size).toBeGreaterThan(100);
  expect(site).toContain('/src/games/aligne-4/rules.ts');
  expect([...site].filter((path) => ROOMS.test(path)).sort()).toEqual(['/src/duo/open.ts', '/src/duo/stop.ts']);
  expect([together, stopPage]).toEqual([null, null]);
  // The same search does find the rooms from their own entry.
  expect([...reached(['/src/games/aligne-4/online/index.ts'])].filter((path) => ROOMS.test(path)).length).toBeGreaterThan(3);
});

it('has no other entry in the page of the site', () => {
  expect(page.match(/<script[^>]*>/g)).toEqual(['<script type="module" src="./src/start.ts">']);
});

it('names the accounts of the trial nowhere but in the trial', () => {
  const users = [...files].filter(([path, code]) => !path.startsWith('/src/duo/trial/') && !path.startsWith('/src/shell/build/') && /from '[^']*\/trial\/|import\('[^']*\/trial\//.test(code)).map(([path]) => path);
  expect(users).toEqual([]);
});
