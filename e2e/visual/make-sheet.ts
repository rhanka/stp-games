// Gathers the results of the parallel jobs into the contact sheet. Usage: `node e2e/visual/make-sheet.ts <results> <sheet>`, Node only.
// EXPECTED: the films that should be there, separated by commas, such as `echecs:3D`.
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, sep } from 'node:path';
import type { View } from '../cost.ts';
import type { GameRecord } from './record.ts';
import { ergonomicsPicture, type ErgonomicsReport, keyOf, mergeReports, type RedTest, type Timing, toHtml, toMarkdown } from './sheet.ts';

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

// The sheet of a previous run on this computer lies in the results too: it is not a report.
const reports = files.filter((file) => basename(file) === 'ergonomics.json' && !file.startsWith(join(target, sep)));
const ergonomics = mergeReports(reports.map((file) => read(file) as ErgonomicsReport));
const ergonomicsPictures: string[] = [];
for (const report of reports) {
  for (const { game, view } of (read(report) as ErgonomicsReport).games) {
    const picture = join(dirname(report), 'screenshots', `${[game, view, 'phone-ergonomics'].filter(Boolean).join('-')}.png`);
    if (!existsSync(picture)) continue;
    mkdirSync(join(target, 'pictures', game), { recursive: true });
    copyFileSync(picture, join(target, 'pictures', game, ergonomicsPicture(view)));
    ergonomicsPictures.push(keyOf({ game, view }));
  }
}
const red = files.filter((file) => /^red-\w+\.json$/.test(basename(file))).flatMap((file) => read(file) as RedTest[]);
const timings = files.filter((file) => basename(file) === 'timing.json').map((file) => read(file) as Timing);
const expected = (process.env.EXPECTED ?? '').split(',').filter(Boolean).map((name) => {
  const [game, view = null] = name.split(':');
  return { game, view: view as View | null };
});

const input = { red, records, ergonomics, ergonomicsPictures, expected, timings };
mkdirSync(target, { recursive: true });
if (ergonomics) writeFileSync(join(target, 'ergonomics.json'), `${JSON.stringify(ergonomics, null, 2)}\n`);
writeFileSync(join(target, 'index.html'), toHtml(input));
writeFileSync(join(target, 'visual-qa.json'), `${JSON.stringify(input, null, 2)}\n`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, toMarkdown(input));
console.log(`${records.length} sequences in ${join(target, 'index.html')}`);
