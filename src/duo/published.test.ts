// The real build, in memory: without a provider of accounts, nothing of the play between two devices is published. With one, it all comes late.
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { build, type Plugin, type Rolldown } from 'vite';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { type Bundle, findCore } from '../pwa/packs';
import { en, fr } from './entryTexts';
import { fr as pages } from './texts';

type Files = Record<string, Rolldown.RolldownOutput['output'][number]>;
async function bundle(plugins: Plugin[] = []): Promise<Files> {
  const result = await build({ logLevel: 'silent', plugins, build: { write: false } }) as Rolldown.RolldownOutput;
  return Object.fromEntries(result.output.map((file) => [file.fileName, file]));
}
const codeOf = (file: Files[string]) => ('code' in file ? file.code : typeof file.source === 'string' ? file.source : '');
const modulesOf = (file: Files[string]) => ('moduleIds' in file ? file.moduleIds : []);
const weigh = (files: Files, paths: Iterable<string>) => [...paths].reduce((sum, path) => sum + gzipSync(codeOf(files[path])).length, 0);
const OURS = /\/src\/(core\/net|duo|games\/[^/]+\/online)\//;

/** As in the trial, the only provider there is. */
const provided: Plugin = {
  name: 'test:provider',
  enforce: 'pre',
  resolveId: (source) => (source.endsWith('/duo/open') ? join(import.meta.dirname, 'trial/open.ts') : null),
};

let closed: Files;
let open: Files;
beforeAll(async () => {
  vi.stubEnv('NODE_ENV', 'production'); // otherwise the build is one for development
  closed = await bundle();
  open = await bundle([provided]);
}, 120_000);
afterAll(() => vi.unstubAllEnvs());

it('publishes neither the button, nor the accounts of the trial, nor anything behind them', () => {
  const all = Object.values(closed).map(codeOf).join('\n');
  expect(all).toContain('aligne-4');
  for (const words of [fr.play, en.play, pages.sentChild, 'duo-nickname', 'g-duo', 'Noé', 'mayPlay', 'BroadcastChannel']) expect(all, words).not.toContain(words);
  expect(Object.values(closed).flatMap(modulesOf).filter((id) => OURS.test(id) && !id.endsWith('/duo/open.ts'))).toEqual([]);
});

it('comes late when there is a provider: the first page does not grow', () => {
  const [before, after] = [closed, open].map((files) => weigh(files, findCore(files as unknown as Bundle)));
  expect(after - before).toBeLessThan(200); // the names that its files now lend to the late ones
  const [entry, ...others] = Object.values(open).filter((file) => modulesOf(file).some((id) => id.endsWith('/duo/entry.tsx')));
  expect(others).toEqual([]);
  // The page of a game has the button. The rest is in files of its own, that only the button asks for.
  expect(modulesOf(entry).filter((id) => /\/duo\/(DuoPage|players)\.tsx?$|\/online\//.test(id))).toEqual([]);
  const late = Object.keys(open).filter((path) => modulesOf(open[path]).some((id) => /\/duo\/DuoPage\.tsx$|\/online\/index\.ts$/.test(id)));
  expect(late.length).toBeGreaterThan(0);
  const size = weigh(open, late);
  const all = [closed, open].map((files) => weigh(files, Object.keys(files).filter((path) => path.endsWith('.js'))));
  console.info(`first page ${before} -> ${after}, with the button ${weigh(closed, Object.keys(closed).filter((path) => modulesOf(closed[path]).some((id) => id.endsWith('/shell/GamePage.tsx'))))} -> ${weigh(open, [entry.fileName])}, late ${size}, every script ${all.join(' -> ')} (bytes, gzip)`);
  expect(size).toBeLessThan(15_000);
});
