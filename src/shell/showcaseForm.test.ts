import { expect, it } from 'vitest';
import { signal } from '@preact/signals';
import type { GameMeta } from '../core/contract';
import { resolveOptions } from '../core/options';
import { createSession } from '../core/session';
import { createStartForm } from './startForm';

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
  expect(createStartForm(meta, '3-6').options.value.level).toBe('one');
  const form = createStartForm(meta, '7-10');
  expect(form.options.value.level).toBe('two');
  form.choose('ink', 'blue');
  expect(createStartForm(meta).options.value.ink).toBe('blue');
  const old = { piece: 'old', level: 'one' };
  const next = createStartForm(meta, '7-10', old);
  expect(next.options.value).toEqual({ piece: 'two', level: 'one', ink: 'yellow' });
  next.choose('piece', 'one');
  expect(resolveOptions(meta, next.ofKept(old)).piece).toBe('two');
});

it('resumes a position with the old choice and the new paint default, even after a different selection', () => {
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
});
