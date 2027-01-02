// The first page must weigh the same with 200 games as with 30. Two real builds of the site, whose games are made up: every number is read from what they publish.
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, createLogger } from 'vite';
import { afterAll, expect, it, vi } from 'vitest';
import { FIRST } from '../shell/catalogue/firstPart';

const root = resolve(import.meta.dirname, '../..');
const made: string[] = [];
/** The made-up games always turn over these same shelves: with the list of the site, a new category put fewer games on each, and the limits measured another site. */
const SHELVES = ['escape', 'reflexion', 'grilles', 'plateaux', 'pousser', 'adresse', 'memoire', 'calcul', 'cartes'] as const;
afterAll(() => {
  vi.unstubAllEnvs();
  for (const directory of made) rmSync(directory, { recursive: true, force: true });
});

/** Words that no two games share, always the same ones: what is said of a real game does not compress better than this. */
function speaker(seed: number) {
  let state = seed + 1;
  const next = (below: number) => (state = (state * 48_271) % 2_147_483_647) % below;
  const syllables = 'ba bre che cou da dri en fa flo gui jar la lon ma mer ni or pa plu que ra ron sa sou ta tri u va vent zé'.split(' ');
  const word = () => Array.from({ length: 1 + next(3) }, () => syllables[next(syllables.length)]).join('');
  return (words: number) => Array.from({ length: words }, word).join(' ').replace(/^./, (letter) => letter.toUpperCase());
}

/** A small game, with its texts in both languages, its look, and a part for one in ten. */
function writeGame(directory: string, index: number) {
  const id = `made-up-${index}`;
  const say = speaker(index);
  const texts = () => JSON.stringify({ title: say(3), summary: `${say(9)}.`, learning: `${say(8)}.`, rules: [`${say(10)}.`] });
  const parts = index % 10 === 0;
  // As dark as the colours of real boxes.
  const band = [31, 53, 71].map((step) => (16 + ((index * step) % 112)).toString(16)).join('');
  mkdirSync(join(directory, id, 'parts'), { recursive: true });
  writeFileSync(join(directory, id, 'look.ts'), `export const look = { band: '#${band}', music: 'jardin', ages: ['7-10', '11-14', '15'] };\n`);
  if (parts) for (const value of ['one', 'two']) writeFileSync(join(directory, id, 'parts', `${value}.ts`), `export default ${JSON.stringify(say(40))};\n`);
  writeFileSync(join(directory, id, 'index.ts'), `
import { signal } from '@preact/signals';
import type { GameModule } from '../../core/contract';
import { spoken } from '../../core/i18n';
const { rules, ...texts } = spoken({ fr: ${texts()}, en: ${texts()} });
const module: GameModule = {
  meta: {
    id: '${id}', ...texts, rules, players: ${index % 3 ? 1 : 2}, view: { width: 360, height: 360 }, categories: ['${SHELVES[index % SHELVES.length]}'],
    ${parts ? "parts: { option: 'story', first: 'one' }, options: [{ id: 'story', label: 'Story', default: 'one', choices: [{ value: 'one', label: 'One' }, { value: 'two', label: 'Two' }] }]," : ''}
  },
  create: () => ({
    status: signal(''), score: signal(null), outcome: signal(null), input() {}, update() {}, dispose() {},
    render(r) { r.rect(${index}, 20, 200, 200, r.theme.accent); },
  }),
};
export default module;
`);
}

/** Publishes the site with this many games, and reads the table of the sizes, in kB. */
async function publish(count: number) {
  const site = mkdtempSync(join(tmpdir(), 'stp-growth-'));
  made.push(site);
  for (const name of ['index.html', 'vite.config.ts', 'package.json', 'tsconfig.json', 'public', 'android/games.json', 'LICENSE', 'LICENSE-APACHE', 'LICENSE-SOUNDS', 'LICENSE-GAMES', 'LICENCE-JEUX.fr.md', 'NOTICE', 'SPLIT.md', 'docs/design/fonts/liberation-serif-LICENSE.txt', 'scripts/streets/etoile.json']) cpSync(join(root, name), join(site, name), { recursive: true });
  cpSync(join(root, 'src'), join(site, 'src'), { recursive: true, filter: (path) => !path.startsWith(join(root, 'src/games')) && !/\.test\.tsx?$/.test(path) });
  cpSync(join(root, 'e2e/unit-sequencer.ts'), join(site, 'e2e/unit-sequencer.ts')); // vite.config.ts reads it
  symlinkSync(join(root, 'node_modules'), join(site, 'node_modules'));
  for (let index = 0; index < count; index++) writeGame(join(site, 'src/games'), index);
  let table = '';
  const logger = createLogger('silent');
  logger.info = (text) => { if (/^core /m.test(text)) table = text; };
  await build({ root: site, configFile: join(site, 'vite.config.ts'), configLoader: 'runner', customLogger: logger, build: { outDir: join(site, 'dist'), reportCompressedSize: false } });
  const size = (name: string) => Number(new RegExp(`^ *${name} +([\\d.]+)`, 'm').exec(table)![1]);
  // The page, and the scripts that it names: what comes whatever the language.
  const html = readFileSync(join(site, 'dist/index.html'), 'utf8');
  const scripts = [...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+\.js)"/g)].map(([, path]) => path);
  if (scripts.length === 0) throw new Error('The page names no script');
  const page = [html, ...scripts.map((path) => readFileSync(join(site, 'dist', path), 'utf8'))].join('\n');
  return { core: size('core'), cards: size('cards of all the games'), lists: size('lists of files, \\d+ in all'), code: size('where their code is'), page, files: readdirSync(join(site, 'dist/assets')) };
}

it('has a first page of the same weight with 200 games as with 30, and names no game there but those of the first screen', { timeout: 300_000 }, async () => {
  vi.stubEnv('NODE_ENV', 'production'); // otherwise the build is one for development
  const [few, many] = [await publish(30), await publish(200)];
  const { page: _, files: __, ...few_ } = few;
  const { page, files, ...many_ } = many;
  console.log('In kB, with 30 games then with 200:', few_, many_);
  expect(files.filter((name) => /^made-up-\d+-/.test(name))).toHaveLength(200);
  // The first screen itself has a few more cards while its shelves fill up: about 0.1 kB each, FIRST.rows x FIRST.boxes at most.
  expect(many.core - few.core).toBeLessThan(1.5);
  // Each of the parts that grow does so apart.
  for (const part of ['cards', 'lists', 'code'] as const) expect(many[part], part).toBeGreaterThan(few[part] * 3);
  expect(page).not.toContain('made-up');
  expect(FIRST.rows * FIRST.boxes).toBeLessThanOrEqual(24);
});
