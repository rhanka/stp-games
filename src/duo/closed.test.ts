// Two players on two devices are not open to anyone yet. The site must not reach their code.
import { expect, it } from 'vitest';
import page from '../../index.html?raw';

const sources = import.meta.glob<string>(['../**/*.ts', '../**/*.tsx', '!../**/*.test.ts', '!../**/*.d.ts'], { query: '?raw', import: 'default', eager: true });
const ROOMS = /\/core\/net\/|\/src\/duo\/|\/online\//;

const files = new Map(Object.entries(sources).map(([path, code]) => [new URL(path, 'file:///src/duo/').pathname, code]));

/** Every file that these ones lead to, whatever the form of the import. */
function reached(entries: readonly string[]): Set<string> {
  const seen = new Set<string>();
  const visit = (path: string) => {
    if (seen.has(path)) return;
    seen.add(path);
    for (const [, from] of files.get(path)!.matchAll(/\b(?:from|import)\s*\(?\s*'(\.[^']+)'/g)) {
      const target = new URL(from, `file://${path}`).pathname;
      const found = [target, `${target}.ts`, `${target}.tsx`].find((name) => files.has(name));
      if (found) visit(found);
    }
  };
  entries.forEach(visit);
  return seen;
}

const games = [...files.keys()].filter((path) => /^\/src\/games\/[^/]+\/index\.ts$/.test(path));

it('is reached neither by the site nor by any game', () => {
  expect(games.length).toBeGreaterThan(15);
  const site = reached(['/src/start.ts', '/src/main.tsx', ...games]);
  expect(site.size).toBeGreaterThan(100);
  expect(site).toContain('/src/games/aligne-4/rules.ts');
  expect([...site].filter((path) => ROOMS.test(path))).toEqual([]);
  // The same search does find the rooms from their own entry.
  expect([...reached(['/src/games/aligne-4/online/game.ts'])].filter((path) => ROOMS.test(path)).length).toBeGreaterThan(3);
});

it('has no other entry in the page of the site', () => {
  expect(page.match(/<script[^>]*>/g)).toEqual(['<script type="module" src="./src/start.ts">']);
});
