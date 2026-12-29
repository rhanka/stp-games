import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

/** The entries `@sentropic/sound` gives, the only ones a file of the site may import: `samples`, `mixer`, `player` and `random` are private to the package. */
const GIVEN = ['engine', 'instruments', 'notes', 'score', 'synthesis', 'testing'];

const sources = import.meta.glob<string>(['../**/*.ts', '../**/*.tsx'], { query: '?raw', import: 'default', eager: true });
/** The package entries that a source imports, '' for its root, which the package does not give. */
const entriesOf = (code: string) => [...code.matchAll(/\b(?:from|import)\s*\(?\s*['"]@sentropic\/sound(?:\/([^'"]*))?['"]/g)].map(([, entry]) => entry ?? '');

it('imports from @sentropic/sound only the entries the package gives', () => {
  for (const [path, code] of Object.entries(sources)) {
    for (const entry of entriesOf(code)) expect(GIVEN, `${path} imports @sentropic/sound/${entry}`).toContain(entry);
  }
});

it('pins @sentropic/sound to an exact version in package.json', () => {
  const pkg: { dependencies?: Record<string, string> } = JSON.parse(readFileSync(join(import.meta.dirname, '../../package.json'), 'utf8'));
  expect(pkg.dependencies?.['@sentropic/sound']).toMatch(/^\d+\.\d+\.\d+$/);
});
