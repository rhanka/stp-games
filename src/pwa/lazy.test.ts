import { expect, it } from 'vitest';

const sources = import.meta.glob<string>(['../**/*.ts', '../**/*.tsx', '!../**/*.test.ts', '!../**/*.e2e.ts'], { query: '?raw', import: 'default', eager: true });

// Applying a version deletes the files of the previous one, also for a tab in the middle of a round (src/pwa/update.ts).
it('leaves nothing to load once the first page is shown', () => {
  const lazy = Object.entries(sources).filter(([, code]) => /\bimport\(|import\.meta\.glob|new (Shared)?Worker\(|\bfetch\(|new URL\([^)]*import\.meta\.url/.test(code));
  expect(lazy.map(([path]) => path)).toEqual(['../main.tsx', '../shell/games.ts']);
  // The ergonomics debugger: asked for by the address, and awaited before the first page is shown.
  const [before, after] = sources['../main.tsx'].split('render(<App ');
  expect(before.match(/\bimport\(.*?\)/g)).toEqual(["import('./ergo/ergo')"]);
  expect(before).toContain("(await import('./ergo/ergo'))");
  expect(after).not.toMatch(/\bimport\(/);
  expect(sources['../main.tsx']).toMatch(/render\(<App [^>]*games=\{await loadGames\(\)\}/);
});
