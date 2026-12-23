// Checks every game against the contract, so a game lane gets this for free.
import { describe, expect, it, vi } from 'vitest';
import { CATEGORIES } from '../core/categories';
import type { Energy, GameModule } from '../core/contract';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, HELP_LIMIT, press } from '../core/testing';
import type { SceneStats } from '../gl3d/scene';
import { createRecordingRenderer3D } from '../gl3d/testing';
import { prepareCover } from './catalogue/cover';
import { existingGames } from './catalogue/existingGames';
import { categoriesOf, energyOf, playedAs } from './catalogue/organise';

const modules = import.meta.glob<GameModule>('../games/*/index.ts', { import: 'default', eager: true });

it('finds games by directory', () => {
  expect(Object.keys(modules).every((path) => /^\.\.\/games\/[a-z0-9-]+\/index\.ts$/.test(path))).toBe(true);
});

it('knows which games are lively', () => {
  const metas = Object.values(modules).map(({ meta }) => meta);
  const of = (energy: Energy) => metas.filter((meta) => energyOf(meta) === energy).map(({ id }) => id).sort();
  expect(of('very-lively')).toEqual(['cascade', 'course', 'petit-saut']);
  expect(of('lively')).toEqual(['asteroides', 'briques', 'envahisseurs', 'labyrinthe', 'serpent']);
  // Nothing moves by itself in the educational games: they are not counted as lively play.
  expect(of('calm')).toEqual(expect.arrayContaining(['bond-par-bond']));
  // At a constant speed, Cascade is less so.
  const cascade = metas.find(({ id }) => id === 'cascade')!;
  expect(energyOf(playedAs(cascade, { pace: 'calm' }))).toBe('lively');
  expect(energyOf(playedAs(cascade, { pace: 'progressive' }))).toBe('very-lively');
  // Without an end, the night of the lanterns is more so.
  const night = metas.find(({ id }) => id === 'envahisseurs')!;
  expect(energyOf(playedAs(night, { nuit: 'fete' }))).toBe('lively');
  expect(energyOf(playedAs(night, { nuit: 'sansfin' }))).toBe('very-lively');
  // So is the endless trip of the comet tug.
  const tug = metas.find(({ id }) => id === 'asteroides')!;
  expect(energyOf(playedAs(tug, { voyage: 'large' }))).toBe('lively');
  expect(energyOf(playedAs(tug, { voyage: 'sansfin' }))).toBe('very-lively');
  // Declared by each game or in the shared file, never guessed.
  for (const meta of metas) expect(meta.energy ?? existingGames[meta.id]?.energy, meta.id).toBeDefined();
});

const expectBudget = ({ drawCalls, triangles, instances }: SceneStats) => {
  expect(instances).toBeGreaterThan(0);
  expect(drawCalls).toBeLessThan(200);
  expect(triangles).toBeLessThanOrEqual(50_000);
};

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

    it('has known categories, each one once', () => {
      const own = categoriesOf(meta);
      expect(CATEGORIES.map(({ id }) => id)).toEqual(expect.arrayContaining([...own]));
      expect(new Set(own).size).toBe(own.length);
    });

    it('has a picture that is always the same, inside its view', () => {
      const draw = () => {
        const { game, area } = prepareCover(module);
        expect(game.render3d, 'the pictures are drawn in 2D').toBeUndefined();
        const r = createRecordingRenderer(meta.view);
        game.render(r);
        expect(Math.min(area.x, area.y)).toBeGreaterThanOrEqual(0);
        expect(area.size).toBeGreaterThan(0);
        expect(area.x + area.size).toBeLessThanOrEqual(meta.view.width);
        expect(area.y + area.size).toBeLessThanOrEqual(meta.view.height);
        return { status: game.status.value, calls: r.calls };
      };
      const first = draw();
      expect(first.calls.length).toBeGreaterThan(0);
      expect(draw()).toEqual(first);
    });

    it.runIf(meta.endless)('says when it is at rest within half a minute of an endless round', () => {
      const game = module.create(createTestContext({ meta }));
      let rest = false;
      for (let step = 0; step < 30 * 60 && !rest; step++) {
        game.update(1 / 60);
        rest = game.atRest!();
      }
      expect(rest).toBe(true);
      expect(game.outcome.value).toBeNull();
      game.input({ type: 'action', action: 'up', phase: 'down' });
      expect(game.atRest!(), 'in the middle of a move').toBe(false);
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
        const context = createTestContext({ meta, options });
        const game = module.create(context);
        for (const reducedMotion of [false, true]) {
          const r = createRecordingRenderer({ ...meta.view, reducedMotion });
          game.render(r);
          const first = JSON.stringify(r.calls);
          r.reset();
          game.render(r);
          expect(JSON.stringify(r.calls)).toBe(first);
          expect(r.calls.length).toBeGreaterThan(0);
          if (game.render3d) {
            // The 2D calls lie over the scene: a clear would erase it.
            expect(r.calls.some((call) => call.method === 'clear')).toBe(false);
            const r3 = createRecordingRenderer3D({ ...meta.view, reducedMotion });
            const scene = JSON.stringify(r3.record(game).shapes());
            expect(JSON.stringify(r3.record(game).shapes())).toBe(scene);
            expectBudget(r3.stats());
          }
        }
        // The view is the one of the variant, or else the default of the game.
        if (meta.options?.some(({ id }) => id === 'vue')) expect(game.render3d !== undefined).toBe(context.options.vue === '3d');
        expect(game.status.value.trim()).not.toBe('');
        for (const action of ['right', 'primary', 'down', 'left', 'up', 'secondary'] as const) {
          if (!game.outcome.value) press(game, action);
          advance(game, 1 / 3);
          expect((game.hint?.value ?? '').length).toBeLessThanOrEqual(HELP_LIMIT);
        }
        game.render(createRecordingRenderer(meta.view));
        if (game.render3d) expectBudget(createRecordingRenderer3D(meta.view).record(game).stats());
        game.dispose();
      } finally {
        forbidden.mockRestore();
      }
    });
  });
}
