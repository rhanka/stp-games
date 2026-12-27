import { expect, it } from 'vitest';
import type { GameContext, GameInstance } from '../../core/contract';
import { advance, checkTutorial, createTestContext, press, tap } from '../../core/testing';
import { toldBy, TWO_LINES } from '../../shell/message';
import { type Box, upright } from '../../tiles/layout';
import module from './index';
import { plan } from './layout';
import beach from './beach';
import { texts } from './texts';
import { fixed, listedBoard, modes, oldRound } from './levels';
import { withParts } from '../../core/parts';
import tall from './parts/hauts';
import hidden from './parts/secrets';
import neck from './parts/cols';
import dunes from './parts/dunes';
import { firstUnwonRung, nextUnwonRung, openLevels } from '../../shell/rungs';
import { generateLevel } from './make';
import { HINT_LIMIT, read, solve } from './rules';
import { markWon } from './progress';

const open = (vue = '3d', extra: Partial<GameContext> = {}) =>
  module.create({ ...createTestContext({ meta: module.meta, options: { vue } }), prepared: '0/0/0/', ...extra });
const board = plan(upright, 5);
const middle = (b: Box) => [b.x + b.width / 2, b.y + b.height / 2] as const;
const jar = (round: GameInstance, i: number) => tap(round, ...middle(board.spots[i].area));

it('teaches a pour even when earlier steps were skipped', () => {
  expect(checkTutorial(module)).toEqual([]);
});

it.each(['2d', '3d'])('takes the next pour immediately and resumes with undo in %s', vue => {
  const round = open(vue);
  jar(round, 0);
  jar(round, 3);
  jar(round, 2);
  jar(round, 3);
  expect(round.saves?.value).toBe('v1/0/2/0323');
  const next = open(vue, { options: { vue, niveau: '2' }, prepared: round.saves?.value });
  press(next, 'secondary');
  expect(next.saves?.value).toBe('v1/0/2/03');
  tap(next, ...middle(upright.buttons.again));
  expect(next.saves?.value).toBe('v1/0/2/');
});

it('gives the same pour to a drag and the arrow keys, and forgets a cancelled drag', () => {
  const round = open();
  const point = (i: number, phase: 'down' | 'move' | 'up' | 'cancel') => {
    const [x, y] = middle(board.spots[i].area);
    round.input({ type: 'pointer', x, y, phase });
  };
  point(0, 'down');
  point(3, 'move');
  point(3, 'cancel');
  expect(round.saves?.value).toBe('v1/0/2/');
  point(0, 'down');
  point(3, 'move');
  point(3, 'up');
  const keys = open();
  press(keys, 'primary');
  press(keys, 'down');
  press(keys, 'primary');
  expect(keys.saves?.value).toBe('v1/0/2/03');
  expect(round.saves?.value).toBe(keys.saves?.value);
});

it('warns at the last available pour and takes it back', () => {
  const round = open('2d', { prepared: '0/10/0/1516' });
  const spots = plan(upright, 7).spots;
  for (const i of [1, 5]) tap(round, ...middle(spots[i].area));
  expect(round.status.value).toBe(texts.stuck);
  tap(round, ...middle(upright.buttons.undo));
  expect(round.saves?.value).toBe('v1/0/12/1516');
});

it.each(['2d', '3d'])('ends after one level by hints and keeps it in view in %s', vue => {
  const round = open(vue);
  for (let i = 0; i < 50 && !round.outcome.value; i++) {
    tap(round, ...middle(upright.buttons.hint));
    advance(round, 0.6);
  }
  expect(round.outcome.value?.result).toBe('won');
  expect(module.wonRungs!(round.progress!.value)).toEqual(['plage/2']);
  advance(round, 5);
  expect(round.chapter?.value.count).toBe('2');
});

it('holds the hiss for longer when more sand falls', () => {
  const heard = (prepared?: string) => {
    let frames = 0;
    const round = open('3d', { prepared: prepared ?? '0/0/0/', hold: () => { frames++; } });
    jar(round, 0);
    jar(round, 3);
    advance(round, 2);
    return frames;
  };
  expect(heard()).toBeGreaterThan(0);
  expect(heard('teach')).toBeGreaterThan(heard());
});

it('proves a dead end even when legal pours remain and restores the last move', () => {
  const round = open('3d', { options: { chapitre: 'hauts', vue: '3d' },
    part: [['dde/ffe/ghhh/h/aaab']], prepared: '1/0/0/23' });
  advance(round, 1);
  expect(round.status.value).toBe(texts.lost);
  press(round, 'secondary');
  expect(round.saves?.value).toBe('v1/1/2/');
});

it('shows keyboard focus on jars and opens the DOM map through the board control', () => {
  const round = open('3d', { options: { chapitre: 'hauts', vue: '3d' },
    part: [['ab/+Aeeee/ba//']], prepared: '1/0/0/' });
  press(round, 'right');
  const message = toldBy(round).status;
  expect(message).toContain(texts.patterns[9]);
  expect(message.length).toBeLessThanOrEqual(TWO_LINES);
  tap(round, ...middle(upright.buttons.map));
  expect(round.showLevels?.value).toBe(true);
});

it('explains a slide between a jar and a button without acting on it', () => {
  const a = board.spots[1].area, b = upright.buttons.undo;
  for (const [start, end] of [[a, b], [b, a]]) {
    const round = open('3d', { prepared: '0/0/0/03' });
    for (const phase of ['down', 'move', 'up'] as const) {
      const [x, y] = middle(phase === 'down' ? start : end);
      round.input({ type: 'pointer', phase, x, y });
    }
    expect(toldBy(round).status).toBe(texts.slide);
    expect(round.saves!.value).toBe('v1/0/2/03');
  }
});

it('keeps the legal prefix of a damaged round and its undo history', () => {
  for (const tail of ['2', '?3', '00', 'aa']) {
    const round = open('2d', { prepared: '0/0/1/03' + tail });
    expect(round.saves!.value).toBe('v1/0/2/1/03');
    expect(round.status.value).toBe(texts.damaged);
    press(round, 'secondary');
    expect(round.saves!.value).toBe('v1/0/2/1/');
  }
});

it('keeps damaged flags in their slots and preserves every legacy win when marking a new one', () => {
  const progress = '1?1' + '0'.repeat(71) + '1';
  expect(module.kept!(progress)).toBe(texts.kept(3));
  expect(module.kept!(progress + '111')).toBe(texts.kept(3));
  expect(module.kept!('1?1')).toBe(texts.kept(2));
  const next = markWon(progress, 0, 1);
  expect(module.wonRungs!(next)).toEqual(['plage/1', ...module.wonRungs!(progress)]);
  expect(module.kept!(next)).toBe(texts.kept(4));
});

const parts = { hauts: tall, secrets: hidden };
const loaded = withParts(module, key => parts[key as keyof typeof parts]);

it.each(modes.map((mode, i) => [mode, i] as const))('loads and solves the actual %s path in rising order', (mode, i) => {
  const part = parts[mode as keyof typeof parts];
  const initial = read(listedBoard(i, 1, part));
  const colours = new Set(initial.jars.join('').toLowerCase()).size;
  expect(colours).toBe([2, 4, 6][i]);
  expect(initial.tall >= 0).toBe(i > 0);
  expect(initial.neck >= 0).toBe(i > 0);
  expect(/[A-I]/.test(initial.jars.join(''))).toBe(i === 2);
  let cost = 0;
  for (let n = 1; n <= fixed[i]; n++) {
    const board = listedBoard(i, n, part);
    const round = loaded.create(createTestContext({ meta: module.meta, options: { chapitre: mode, niveau: String(n) } }));
    expect(round.chapter?.value.count).toBe(String(n));
    const solution = solve(read(board), HINT_LIMIT)!;
    expect(solution.length).toBeGreaterThanOrEqual(cost);
    cost = solution.length;
    const spots = plan(upright, read(board).jars.length).spots;
    for (const { from, to } of solution) for (const j of [from, to]) tap(round, ...middle(spots[j].area));
    advance(round, 12);
    expect(round.outcome.value?.result).toBe('won');
    expect(module.wonRungs!(round.progress!.value)).toEqual([`${mode}/${n}`]);
  }
});

it('migrates all 75 positions to the same boards and all 75 flags to their corresponding levels', () => {
  const all = new Set(module.wonRungs!('1'.repeat(75)));
  expect(all.size).toBe(75);
  for (const [chapter, boards] of [beach, tall[0], neck, hidden[0], dunes].entries()) {
    for (const [level, board] of boards.entries()) {
      const { mode, level: n } = oldRound(`${chapter}/${level}/2/`)!;
      expect(listedBoard(mode, n, parts[modes[mode] as keyof typeof parts])).toBe(board);
      expect(all.delete(`${modes[mode]}/${n}`)).toBe(true);
    }
  }
  expect(all.size).toBe(0);
});

it('continues in every mode past the fixed boards, retains sparse wins and opens the first three gaps', () => {
  for (const [i, mode] of modes.entries()) {
    const length = fixed[i];
    const options = { chapitre: mode, niveau: String(length) };
    let progress = '1'.repeat(75);
    progress = markWon(progress, i, 1);
    progress = markWon(progress, i, length + 2);
    const won = new Set(module.wonRungs!(progress));
    expect(openLevels(mode, won)).toEqual([length + 1, length + 3, length + 4]);
    expect(firstUnwonRung(module.meta, options, won)).toEqual({ ...options, niveau: String(length + 1) });
    expect(nextUnwonRung(module.meta, options, won)).toEqual({ ...options, niveau: String(length + 1) });
    expect(nextUnwonRung(module.meta, { ...options, niveau: String(length + 1) }, won)?.chapitre).toBe(mode);
    const fallback = listedBoard(i, length, parts[mode as keyof typeof parts]);
    const boards = [length + 1, length + 2, length + 12, 100, 999_999].map(n => {
      const board = generateLevel(i, n, fallback);
      expect(generateLevel(i, n, fallback)).toBe(board);
      expect(solve(read(board), HINT_LIMIT)?.length).toBeGreaterThan(0);
      return board;
    });
    expect(new Set(boards).size).toBe(boards.length);
  }
  let progress = '';
  for (let n = fixed[0] + 1; n <= 900; n++) progress = markWon(progress, 0, n);
  expect(progress.length).toBeLessThan(120);
  expect(module.wonRungs!(progress)).toHaveLength(900 - fixed[0]);
});
