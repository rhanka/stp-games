import { signal } from '@preact/signals';
import { expect, it, vi } from 'vitest';
import type { GameContext, GameCover, GameModule, InputEvent, Outcome } from '../../core/contract';
import { createRecordingRenderer } from '../../core/testing';
import { prepareCover } from './cover';

const games = import.meta.glob<GameModule>('../../games/*/index.ts', { import: 'default', eager: true });

/** Counts what it receives; the round ends at the given number of inputs. */
function setup(cover: GameCover | undefined, endsAt = Infinity) {
  const rounds: { ctx: GameContext; inputs: InputEvent[]; steps: number; disposed: boolean }[] = [];
  const module: GameModule = {
    meta: {
      id: 'test', title: 'Test', summary: 'Test.', learning: 'Test.', rules: ['Test.'], players: 1, view: { width: 100, height: 160 },
      options: [{ id: 'mode', label: 'Mode', choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], default: 'a' }],
    },
    cover,
    create(ctx) {
      const round = { ctx, inputs: [] as InputEvent[], steps: 0, disposed: false };
      rounds.push(round);
      const outcome = signal<Outcome | null>(null);
      return {
        status: signal('Test'), score: signal(null), outcome,
        input(event) {
          round.inputs.push(event);
          if (round.inputs.length >= endsAt) outcome.value = { result: 'finished', message: 'Fin.' };
        },
        update: () => void round.steps++,
        render: () => {},
        dispose: () => void (round.disposed = true),
      };
    },
  };
  return { module, rounds };
}

it('plays a few inputs and shows the largest centred square by default', () => {
  const { module, rounds } = setup(undefined);
  expect(prepareCover(module).area).toEqual({ x: 0, y: 30, size: 100 });
  expect(rounds).toHaveLength(1);
  expect(rounds[0].inputs.length).toBeGreaterThan(0);
  expect(rounds[0].steps).toBeGreaterThan(0);
});

it('shows the start when the default inputs end the round', () => {
  const { module, rounds } = setup(undefined, 3);
  expect(prepareCover(module).game.outcome.value).toBeNull();
  expect(rounds.map(({ inputs, disposed }) => [inputs.length, disposed])).toEqual([[3, true], [0, false]]);
});

it('shows the start when the default inputs make the game fail', () => {
  const { module, rounds } = setup(undefined);
  const { create } = module;
  module.create = (ctx) => ({ ...create(ctx), update: () => { throw new Error('Not ready'); } });
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    prepareCover(module);
    expect(log).toHaveBeenCalledOnce();
  } finally {
    log.mockRestore();
  }
  expect(rounds.map(({ inputs, disposed }) => [inputs.length, disposed])).toEqual([[2, true], [0, false]]);
});

it.each(Object.entries(games))('has a picture for %s even if it declared none', (_, { meta, create }) => {
  const draw = () => {
    const { game } = prepareCover({ meta: { ...meta, id: 'undeclared' }, create });
    expect(game.outcome.value).toBeNull();
    const r = createRecordingRenderer(meta.view);
    game.render(r);
    return r.calls;
  };
  const first = draw();
  expect(first.length).toBeGreaterThan(0);
  expect(draw()).toEqual(first);
});

it('follows the picture declared by the game, and stops with the round', () => {
  const area = { x: 1, y: 2, size: 3 };
  const { module, rounds } = setup({
    options: { mode: 'b' }, area,
    play({ press, tap, wait }) {
      wait(0.5);
      tap(5, 6);
      press('left');
      press('right');
      wait(1);
    },
  }, 3);
  const prepared = prepareCover(module);
  expect(prepared.area).toEqual(area);
  expect(prepared.game.outcome.value).not.toBeNull();
  expect(rounds).toHaveLength(1);
  expect(rounds[0].ctx.options).toEqual({ mode: 'b' });
  expect(rounds[0].steps).toBe(30);
  expect(rounds[0].inputs).toEqual([
    { type: 'pointer', phase: 'down', x: 5, y: 6 },
    { type: 'pointer', phase: 'up', x: 5, y: 6 },
    { type: 'action', action: 'left', phase: 'down' },
  ]);
});

it('shows the 2D view of a game that has both, even when 3D is its default', () => {
  const { module, rounds } = setup({ options: { vue: '3d' } });
  module.meta.options = [{ id: 'vue', label: 'Vue', choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' }];
  prepareCover(module);
  expect(rounds[0].ctx.options).toEqual({ vue: '2d' });
});

it('gives the same numbers to the game for the same seed', () => {
  const numbers = (seed?: number) => {
    const { module, rounds } = setup({ seed });
    prepareCover(module);
    return [rounds[0].ctx.random(), rounds[0].ctx.random()];
  };
  expect(numbers(4)).toEqual(numbers(4));
  expect(numbers(4)).not.toEqual(numbers());
});
