// The real build, in memory, with these screens behind the button of the play between two devices: they come late, and they stay small.
import { gzipSync } from 'node:zlib';
import { build, type Plugin, type Rolldown } from 'vite';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { type Bundle, findCore } from '../pwa/packs';

/** What the design gives them, in bytes, gzip: the script and the style. */
const MOST = 15_000;
type Files = Record<string, Rolldown.RolldownOutput['output'][number]>;

/** Until a page of the site opens them, this one stands for it. */
const provided: Plugin = {
  name: 'test:screens',
  enforce: 'pre',
  resolveId: (source) => (source.endsWith('/duo/open') ? '\0test:open' : null),
  load: (id) => (id === '\0test:open' ? "import { openTogether } from '/src/duo/entry.tsx';\nexport const together = openTogether(() => import('/src/people/index.tsx'));" : null),
};

const codeOf = (file: Files[string]) => ('code' in file ? file.code : typeof file.source === 'string' ? file.source : '');
const modulesOf = (file: Files[string]) => ('moduleIds' in file ? file.moduleIds : []);
const isOurs = (id: string) => id.includes('/src/people/');

let files: Files;
beforeAll(async () => {
  vi.stubEnv('NODE_ENV', 'production'); // otherwise the build is one for development
  const result = await build({ logLevel: 'silent', plugins: [provided], build: { write: false } }) as Rolldown.RolldownOutput;
  files = Object.fromEntries(result.output.map((file) => [file.fileName, file]));
}, 120_000);
afterAll(() => vi.unstubAllEnvs());

it('puts nothing in the first page, and nothing of the tests anywhere', () => {
  expect([...findCore(files as unknown as Bundle)].flatMap((path) => modulesOf(files[path])).filter(isOurs)).toEqual([]);
  const ours = Object.values(files).flatMap(modulesOf).filter(isOurs);
  expect(ours.length).toBeGreaterThan(5);
  expect(ours.filter((id) => /\/test\w+\.ts$/.test(id))).toEqual([]);
});

it('stays under the size that it was given', () => {
  const scripts = Object.keys(files).filter((path) => modulesOf(files[path]).some(isOurs));
  const sheets = scripts.flatMap((path) => { const file = files[path]; return file.type === 'chunk' ? [...(file.viteMetadata?.importedCss ?? [])] : []; });
  expect(sheets.length).toBeGreaterThan(0);
  const sizes = [...new Set([...scripts, ...sheets])].map((path) => [path, gzipSync(codeOf(files[path])).length] as const);
  const size = sizes.reduce((sum, [, one]) => sum + one, 0);
  console.info(`screens of the accounts ${size} bytes, gzip: ${sizes.map(([path, one]) => `${path} ${one}`).join(', ')}`);
  expect(size).toBeLessThan(MOST);
});
