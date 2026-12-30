import { expect, it } from 'vitest';
import { signal } from '@preact/signals';
import type { GameMeta } from '../core/contract';
import { resolveOptions } from '../core/options';
import { createSession } from '../core/session';
import { createStartForm as create } from './startForm';

function newVisit() {
  const visit = new Map<string, Readonly<Record<string, string>>>();
  return (game: GameMeta, age?: Parameters<typeof create>[1], kept?: Record<string, string>) => create(game, age, kept, visit);
}

const row = (id: string, ...values: string[]) => ({
  id,
  label: id,
  choices: values.map((value) => ({ value, label: value })),
  default: values[0],
});
const meta: GameMeta = {
  id: 'display',
  title: 'Demo',
  summary: '',
  learning: '',
  rules: [],
  players: 1,
  view: { width: 10, height: 10 },
  showcase: { option: 'piece', paintOption: 'ink', defaults: { '7-10': { level: 'two' } } },
  options: [{ ...row('piece', 'one', 'two'), was: { old: 'two' } }, row('ink', 'yellow', 'blue'), row('level', 'one', 'two')],
};

it('separates the age default, the visit and a kept position', () => {
  const createStartForm = newVisit();
  expect(createStartForm(meta, '3-6').options.value.level).toBe('one');
  const form = createStartForm(meta, '7-10');
  expect(form.options.value.level).toBe('two');
  form.choose('ink', 'blue');
  expect(createStartForm(meta, '7-10').options.value.ink).toBe('blue');
  const old = { piece: 'old', level: 'one' };
  const next = createStartForm(meta, '7-10', old);
  expect(next.options.value).toEqual({ piece: 'two', level: 'one', ink: 'yellow' });
  next.choose('piece', 'one');
  expect(resolveOptions(meta, next.ofKept(old)).piece).toBe('two');
});

it('resumes a position with the old choice and the new paint default, even after a different selection', () => {
  const createStartForm = newVisit();
  const kept = { piece: 'old', level: 'one' };
  const form = createStartForm(meta, '7-10', kept);
  form.choose('piece', 'one');
  let received: unknown;
  const session = createSession({
    meta,
    create({ options, prepared }) {
      received = { options, prepared };
      return {
        score: signal(null), status: signal(''), outcome: signal(null), saves: signal(prepared ?? ''),
        update() {}, input() {}, render() {}, dispose() {},
      };
    },
  }, { seed: () => 1 });
  session.start(form.ofKept(kept), 'step 7');
  expect(session.state.value.phase).toBe('playing');
  expect(received).toEqual({ options: { piece: 'two', level: 'one', ink: 'yellow' }, prepared: 'step 7' });
  session.stop();
  expect(form.matchesRound(kept)).toBe(false);
  session.start(form.options.value);
  expect(received).toEqual({ options: { piece: 'one', level: 'one', ink: 'yellow' }, prepared: undefined });
  session.stop();
});

it('keeps each age separate including a visit without an age', () => {
  const createStartForm = newVisit();
  const game = { ...meta, id: 'bands' };
  createStartForm(game, '7-10').choose('ink', 'blue');
  expect(createStartForm(game, '7-10').options.value.ink).toBe('blue');
  expect(createStartForm(game, '3-6').options.value.ink).toBe('yellow');
  expect(createStartForm(game).options.value.ink).toBe('yellow');
});

it('starts fresh for a changed item, colour or track and resumes when restored', () => {
  const createStartForm = newVisit();
  const kept = { piece: 'old', level: 'one' };
  const game = { ...meta, id: 'start', showcase: { ...meta.showcase!, rows: ['level'] } };
  for (const [id, value] of [['piece', 'one'], ['ink', 'blue'], ['level', 'two']]) {
    const form = createStartForm(game, '7-10', kept);
    const previous = form.options.value[id];
    expect(form.matchesRound(kept)).toBe(true);
    form.choose(id, value);
    expect(form.matchesRound(kept)).toBe(false);
    form.choose(id, previous);
    expect(form.matchesRound(kept)).toBe(true);
  }
});

it('resumes an older round missing the level until the displayed age default changes', () => {
  const game = { ...meta, showcase: { ...meta.showcase!, rows: ['level'] } };
  const kept = { piece: 'old' };
  const form = newVisit()(game, '7-10', kept);
  expect(form.ofKept(kept).level).toBe('two');
  expect(form.matchesRound(kept)).toBe(true);
  form.choose('level', 'one');
  expect(form.matchesRound(kept)).toBe(false);
  form.choose('level', 'two');
  expect(form.matchesRound(kept)).toBe(true);
});

it('compares with the look shown on arrival even as new choices update the visit', () => {
  const createForm = newVisit();
  const game: GameMeta = { ...meta, options: meta.options!.map(option => option.id === 'ink'
    ? { ...option, choices: option.choices.map(choice => ({ ...choice, ages: ['7-10'] as const })) }
    : option) };
  createForm(game, '7-10').choose('ink', 'blue');
  const kept = { ink: 'yellow' };
  const form = createForm(game, '7-10', kept);
  expect(form.options.value.ink).toBe('blue');
  expect(form.matchesRound({ ...kept })).toBe(true);
  form.choose('ink', 'yellow');
  expect(form.matchesRound(kept)).toBe(false);
  form.choose('ink', 'blue');
  expect(form.matchesRound(kept)).toBe(true);
});

it('reopens a remembered option with its last choice and keeps an ordinary row local', () => {
  const game = { ...meta, id: 'remembered-display',
    options: [...meta.options!, { ...row('assist', 'on', 'off'), remember: true as const }] };
  const opened = newVisit()(game);
  opened.choose('assist', 'off');
  opened.choose('level', 'two');
  expect(newVisit()(game).options.value).toMatchObject({ assist: 'off', level: 'one' });
});
