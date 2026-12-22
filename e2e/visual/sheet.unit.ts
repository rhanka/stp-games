import { expect, test } from 'vitest';
import type { GameRecord, Measures } from './record';
import { project, remarks, type SheetInput, toHtml, toMarkdown } from './sheet';

const record = (game: string, screen: GameRecord['screen'], measures: Measures = {}, extra: Partial<GameRecord> = {}): GameRecord => ({
  game, title: `Jeu ${game}`, screen, viewport: { width: 390, height: 844 }, measures, notCovered: [], seconds: 20,
  pictures: [{ state: 'start', mode: 'light', file: `${screen}-start-light.jpg`, width: 390, status: 'À <vous>', over: null, actions: ['“Jouer”'] }],
  ...extra,
});

const input = (change: Partial<SheetInput> = {}): SheetInput => ({
  records: [record('a', 'phone'), record('a', 'desktop'), record('a', 'small')], ergonomics: null, expected: ['a'], timings: [], ...change,
});

test('texts are escaped and every picture is linked', () => {
  const html = toHtml(input(), 20);
  expect(html).toContain('À &#60;vous&#62;');
  expect(html).not.toContain('<vous>');
  expect(html).toContain('src="pictures/a/phone-start-light.jpg"');
  expect(html).toContain('Played: “Jouer”');
});

test('a game without any record is reported, not left out', () => {
  const html = toHtml(input({ expected: ['a', 'b'] }), 20);
  expect(html).toContain('<section id="b">');
  expect(html).toContain('Phone, by touch: no record');
});

test('the ergonomics report has its place, with or without a report', () => {
  expect(toHtml(input(), 20)).toContain('no report in this run');
  const html = toHtml(input({ ergonomics: [{ game: 'a', defects: [{ kind: 'covered', text: 'Score', detail: 'by a tile', states: ['start'] }] }] }), 20);
  expect(html).toContain('1 reported');
  expect(html).toContain('covered: <q>Score</q> by a tile');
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
  const markdown = toMarkdown(input({ records: [record('a', 'phone', {}, { title: 'Un | <b>deux' })] }), 20);
  const row = markdown.split('\n').find((line) => line.startsWith('| Un'))!;
  expect(row.split('|')).toHaveLength(12);
  expect(row).not.toContain('<');
});

test('the projection follows the slowest job', () => {
  const timings = [{ shard: 1, games: 3, setup: 50, total: 170 }, { shard: 2, games: 2, setup: 60, total: 160 }];
  const seen = project(timings, 200, 20)!;
  expect(seen.perGame).toBe(50);
  expect(seen.minutes).toBeCloseTo((60 + 50 * 10) / 60);
  expect(project([], 200, 20)).toBeNull();
});
