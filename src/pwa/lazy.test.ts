import { expect, it } from 'vitest';

const sources = import.meta.glob<string>(['../**/*.ts', '../**/*.tsx', '!../**/*.test.ts', '!../**/*.e2e.ts'], { query: '?raw', import: 'default', eager: true });

// Applying a version deletes the files of the previous one, also for a tab in the middle of a round (src/pwa/update.ts).
it('leaves nothing to load once the first page is shown', () => {
  const lazy = Object.entries(sources).filter(([, code]) => /\bimport\(|import\.meta\.glob|new (Shared)?Worker\(|\bfetch\(|new URL\([^)]*import\.meta\.url/.test(code));
  expect(lazy.map(([path]) => path)).toEqual(['../shell/games.ts']);
  expect(sources['../main.tsx']).toMatch(/render\(<App [^>]*games=\{await loadGames\(\)\}/);
});
