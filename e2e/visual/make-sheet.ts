// Gathers the results of the parallel jobs into the contact sheet. Usage: `node e2e/visual/make-sheet.ts <results> <sheet>`, Node only.
// EXPECTED: comma-separated ids of the games that should be there.
import { appendFileSync, copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, sep } from 'node:path';
import { viewsOf } from '../catalogue.ts';
import { MAX_SHARDS } from '../selection.ts';
import type { GameRecord } from './record.ts';
import { type ErgonomicsGame, type Timing, toHtml, toMarkdown } from './sheet.ts';

const [source, target] = process.argv.slice(2);
if (!source || !target) throw new Error('Usage: node e2e/visual/make-sheet.ts <results> <sheet>');

const files = readdirSync(source, { recursive: true, encoding: 'utf8' }).map((file) => join(source, file)).filter((file) => file.endsWith('.json'));
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as unknown;

const records: GameRecord[] = [];
for (const file of files.filter((path) => path.split(sep).at(-3) === 'visual')) {
  const record = read(file) as GameRecord;
  const directory = join(target, 'pictures', basename(dirname(file)));
  mkdirSync(directory, { recursive: true });
  for (const picture of record.pictures) copyFileSync(join(dirname(file), basename(picture.file)), join(directory, basename(picture.file)));
  records.push(record);
}

const reports = files.filter((file) => basename(file) === 'ergonomics.json');
const ergonomics = reports.length > 0 ? reports.flatMap((file) => (read(file) as { games?: ErgonomicsGame[] }).games ?? []) : null;
const timings = files.filter((file) => basename(file) === 'timing.json').map((file) => read(file) as Timing);
const expected = (process.env.EXPECTED ?? '').split(',').filter(Boolean).flatMap((game) => viewsOf(game).map((view) => ({ game, view })));

const input = { records, ergonomics, expected, timings };
mkdirSync(target, { recursive: true });
writeFileSync(join(target, 'index.html'), toHtml(input, MAX_SHARDS));
writeFileSync(join(target, 'visual-qa.json'), `${JSON.stringify(input, null, 2)}\n`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, toMarkdown(input, MAX_SHARDS));
console.log(`${records.length} sequences in ${join(target, 'index.html')}`);
