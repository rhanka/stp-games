import { expect, test } from 'vitest';
import type { GameRecord, Measures } from './record';
import { type ErgonomicsGame, type ErgonomicsReport, mergeReports, project, remarks, type SheetInput, toHtml, toMarkdown } from './sheet';

const record = (game: string, screen: GameRecord['screen'], measures: Measures = {}, extra: Partial<GameRecord> = {}): GameRecord => ({
  game, view: null, title: `Jeu ${game}`, screen, viewport: { width: 390, height: 844 }, measures, notCovered: [], seconds: 20,
  pictures: [{ state: 'start', mode: 'light', file: `${screen}-start-light.jpg`, width: 390, status: 'À <vous>', over: null, actions: ['“Jouer”'] }],
  ...extra,
});

const input = (change: Partial<SheetInput> = {}): SheetInput => ({
  red: [], records: [record('a', 'phone'), record('a', 'desktop'), record('a', 'small')], ergonomics: null, ergonomicsPictures: [], expected: [{ game: 'a', view: null }], timings: [], ...change,
});

const defect = (kind: string, text: string, states: string[]) => ({ kind, text, detail: 'by a tile', states, modes: ['light'], known: null as string | null });
const report = (game: string, extra: Partial<ErgonomicsGame> = {}): ErgonomicsReport => ({
  blocking: false, toReview: ['offscreen'], games: [{ game, view: null, frames: { start: 2 }, defects: [], notCovered: [], unseen: [], ...extra }], missing: [],
});

test('texts are escaped and every picture is linked', () => {
  const html = toHtml(input());
  expect(html).toContain('À &#60;vous&#62;');
  expect(html).not.toContain('<vous>');
  expect(html).toContain('src="pictures/a/phone-start-light.jpg"');
  expect(html).toContain('Played: “Jouer”');
});

test('a game without any record is reported, not left out', () => {
  const html = toHtml(input({ expected: [{ game: 'a', view: null }, { game: 'b', view: null }] }));
  expect(html).toContain('<section id="b">');
  expect(html).toContain('Phone, by touch: no record');
});

test('each view of a game has its row and its pictures, and a missing one is reported', () => {
  const flat = record('a', 'phone', {}, { view: '2D' });
  const solid = record('a', 'phone', {}, {
    view: '3D', pictures: [{ ...flat.pictures[0], file: 'phone-3d-start-light.jpg' }],
  });
  const expected: SheetInput['expected'] = [{ game: 'a', view: '2D' }, { game: 'a', view: '3D' }];
  const flatReport = report('a', { view: '2D', defects: [defect('covered', 'Score', ['start']), { ...defect('small', 'Aide', ['start']), known: 'the hint' }] });
  const solidReport = report('a', { view: '3D', defects: [defect('small', 'Loin', ['start'])], unseen: ['padding'] });
  const ergonomics = mergeReports([solidReport, flatReport]);

  const both = toHtml(input({ records: [solid, flat], expected, ergonomics }));
  const [, first, second] = both.split('<section id="');
  expect(first).toMatch(/^a\/2D"><h2>Jeu a, 2D /);
  expect(first).not.toContain('phone-3d-');
  expect(first).toContain('1 new, 1 known, 0 to review');
  expect(first).toContain('small (known): <q>Aide</q>');
  expect(second).toMatch(/^a\/3D"><h2>Jeu a, 3D /);
  expect(second).toContain('src="pictures/a/phone-3d-start-light.jpg"');
  expect(second).toContain('alt="Jeu a, 3D, start, light"');
  expect(second).toContain('1 new, 0 known, 0 to review');
  expect(second).toContain('<q>Loin</q>');
  expect(second).not.toContain('<q>Score</q>');
  expect(second).toContain('known, not seen in this run: padding');
  expect(toHtml(input({ records: [solid], expected, ergonomics: flatReport }))).toContain('no report in this run');
  expect(both).toContain('2 sequences of 1 games.');

  const markdown = toMarkdown(input({ records: [flat], expected }));
  expect(markdown).toContain('- **Jeu a, 3D**\n  - Phone, by touch: no record');
});

test('the ergonomics report has its place, with or without a report', () => {
  expect(toHtml(input())).toContain('no report in this run');
  const ergonomics = report('a', { defects: [defect('covered', 'Score', ['start']), defect('offscreen', 'Pause', ['pause'])], notCovered: ['end: not reached'] });
  const html = toHtml(input({ ergonomics }));
  expect(html).toContain('1 new, 0 known, 1 to review');
  expect(html).toContain('covered (new): <q>Score</q> by a tile <small>start, light</small>');
  expect(html).toContain('offscreen (to review): <q>Pause</q>');
  expect(html).toContain('not covered: end: not reached');
  expect(html).not.toContain('pictures/a/ergonomics.png');
  expect(toHtml(input({ ergonomics, ergonomicsPictures: ['a'] }))).toContain('src="pictures/a/ergonomics.png"');
  expect(toMarkdown(input({ ergonomics }))).toContain('| 1 new, 0 known, 1 to review |');
});

test('the reports of the jobs become one, with the games that were cut', () => {
  expect(mergeReports([])).toBeNull();
  const cut: ErgonomicsReport = { ...report('b'), games: [], missing: [{ game: 'a', view: null, status: 'timedOut' }] };
  const merged = mergeReports([report('c'), cut, report('b')])!;
  expect(merged.games.map(({ game }) => game)).toEqual(['b', 'c']);
  expect(merged.toReview).toEqual(['offscreen']);
  expect(toHtml(input({ ergonomics: merged }))).toContain('no report: the check was timedOut');
});

test('remarks point at the measures beyond the limits', () => {
  const good: Measures = {
    reactions: { judged: 6, without: 1, unknown: 0, labels: ['tap 20 %, 30 %'], median: 80, worst: 120 },
    playArea: 0.6, target: { size: 48, name: 'Pause', state: 'start' }, frames: { perSecond: 40, longest: 60 },
    finish: { reached: true, by: 'generic', seconds: 4 },
  };
  expect(remarks(record('a', 'phone', good), 40)).toEqual([]);
  const bad: Measures = {
    reactions: { judged: 4, without: 3, unknown: 2, labels: ['x', 'y', 'z'], median: 200, worst: 420 },
    playArea: 0.2, target: { size: 30, name: 'Pause', state: 'start' }, frames: { perSecond: 10, longest: 400 },
    finish: { reached: false, by: 'generic', seconds: 10 },
  };
  expect(remarks(record('a', 'phone', bad, { notCovered: ['end: not reached in 10 s', 'pause: failed'] }), 40)).toHaveLength(8);
});

test('the table has one row per game, and a title cannot break it', () => {
  const markdown = toMarkdown(input({ records: [record('a', 'phone', {}, { title: 'Un | <b>deux' })] }));
  const row = markdown.split('\n').find((line) => line.startsWith('| Un'))!;
  expect(row.split('|')).toHaveLength(12);
  expect(row).not.toContain('<');
});

test('the projection follows the slowest job', () => {
  const timings = [
    { shard: 1, games: 3, planned: 400, setup: 50, total: 170 }, { shard: 2, games: 1, planned: 200, setup: 60, total: 160 },
  ];
  const seen = project(timings, 200)!;
  expect(seen.slowest.shard).toBe(2);
  expect(seen.pace).toBe(0.5);
  expect(seen.minutes).toBeGreaterThan(project([{ ...timings[0], planned: 1200 }], 200)!.minutes);
  expect(project([], 200)).toBeNull();
  expect(toMarkdown(input({ timings }))).toContain('100 s of tests for 200 s planned at most (50 %)');
  expect(toMarkdown(input({ timings }))).not.toContain('raise the costs');
  expect(toMarkdown(input({ timings: [{ ...timings[1], total: 400 }] }))).toContain('raise the costs in e2e/cost.ts');
});

test('the red games come first in the summary, with their tests', () => {
  const red = [
    { game: 'b', test: 'phone › b', status: 'failed' }, { game: 'a', test: 'full round › a', status: 'timedOut' }, { game: 'b', test: 'desktop › b in 3D', status: 'not played' },
    { game: null, test: 'the <catalogue>', status: 'failed' },
  ];
  expect(toMarkdown(input({ red })).split('\n').slice(0, 6)).toEqual([
    '## Red: a, b, the shell', '', '- **a**: full round › a (timedOut)', '- **b**: phone › b (failed); desktop › b in 3D (not played)', '- **the shell**: the catalogue (failed)', '',
  ]);
  expect(toMarkdown(input())).toMatch(/^## Visual QA\n/);
});

test('a run without any film says so', () => {
  const none = input({ records: [], expected: [] });
  expect(toMarkdown(none)).toContain('No film in this run');
  expect(toHtml(none)).toContain('No film in this run');
});

test('a film that is cut, or missing, is counted and explained', () => {
  expect(toMarkdown(input())).toContain('All the 3 films are complete.');
  const cut = record('a', 'phone', {}, { pictures: [], notCovered: ['card: <b>too slow</b>', 'everything after that: there was no round to film'] });
  const partial = input({ records: [cut, record('a', 'desktop')] });
  expect(toMarkdown(partial)).toContain('2 of 3 films are missing or partial');
  const html = toHtml(partial);
  expect(html).toContain('Phone, by touch: not covered: card: &#60;b&#62;too slow&#60;/b&#62;');
  expect(html).toContain('not covered: everything after that');
  expect(html).toContain('Smallest screen, by touch: no record');
});

test('nothing of a record gets into the page as markup', () => {
  const attack = '<img src=x onerror=alert(1)>';
  const hostile = JSON.parse(JSON.stringify(record('a', 'phone', {}, { title: attack, notCovered: [attack] }))) as GameRecord;
  const raw = hostile as unknown as { viewport: { width: unknown; height: unknown }; pictures: Record<string, unknown>[] };
  raw.viewport = { width: attack, height: attack };
  Object.assign(raw.pictures[0], { state: attack, status: attack, over: attack, actions: [attack], file: attack });
  expect(toHtml(input({ records: [hostile] }))).not.toContain('<img src=x');
  expect(toHtml(input({ records: [hostile] }))).toContain('(&#60;img src=x onerror=alert(1)&#62; x ');
});
