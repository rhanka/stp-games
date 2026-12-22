// Checks every game against the contract, so a game lane gets this for free.
import { describe, expect, it, vi } from 'vitest';
import type { GameModule } from '../core/contract';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, HELP_LIMIT, press } from '../core/testing';

const modules = import.meta.glob<GameModule>('../games/*/index.ts', { import: 'default', eager: true });

it('finds games by directory', () => {
  expect(Object.keys(modules).every((path) => /^\.\.\/games\/[a-z0-9-]+\/index\.ts$/.test(path))).toBe(true);
});

for (const [path, module] of Object.entries(modules)) {
  const { meta } = module;
  describe(path, () => {
    it('has complete metadata', () => {
      expect(meta.id).toBe(path.split('/')[2]);
      for (const text of [meta.title, meta.summary, meta.learning, ...meta.rules]) expect(text.trim()).not.toBe('');
      expect(meta.rules.length).toBeGreaterThan(0);
      expect(Math.min(meta.view.width, meta.view.height)).toBeGreaterThan(0);
      for (const option of meta.options ?? []) {
        const values = option.choices.map((choice) => choice.value);
        expect(values).toContain(option.default);
        expect(new Set(values).size).toBe(values.length);
        if (option.when) {
          const { when } = option;
          const other = meta.options!.find((candidate) => candidate.id === when.option);
          expect(other, `${option.id}: unknown option in when`).toBeDefined();
          expect(other!.choices.map((choice) => choice.value)).toContain(when.value);
          expect(other!.when, `${option.id}: chained when`).toBeUndefined();
        }
      }
    });

    it.runIf(meta.tutorial)('has a tutorial that the real game completes', () => {
      expect(checkTutorial(module)).toEqual([]);
    });

    const variants = [{}, ...(meta.options ?? []).flatMap((option) => option.choices.map((choice) => ({ [option.id]: choice.value })))];
    it.each(variants)('plays two seconds without Math.random or a state change in render: %o', (options) => {
      const forbidden = vi.spyOn(Math, 'random').mockImplementation(() => {
        throw new Error('Use ctx.random, not Math.random');
      });
      try {
        const game = module.create(createTestContext({ meta, options }));
        for (const reducedMotion of [false, true]) {
          const r = createRecordingRenderer({ ...meta.view, reducedMotion });
          game.render(r);
          const first = JSON.stringify(r.calls);
          r.reset();
          game.render(r);
          expect(JSON.stringify(r.calls)).toBe(first);
          expect(r.calls.length).toBeGreaterThan(0);
        }
        expect(game.status.value.trim()).not.toBe('');
        for (const action of ['right', 'primary', 'down', 'left', 'up', 'secondary'] as const) {
          if (!game.outcome.value) press(game, action);
          advance(game, 1 / 3);
          expect((game.hint?.value ?? '').length).toBeLessThanOrEqual(HELP_LIMIT);
        }
        game.render(createRecordingRenderer(meta.view));
        game.dispose();
      } finally {
        forbidden.mockRestore();
      }
    });
  });
}
