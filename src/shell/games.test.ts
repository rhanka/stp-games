// Checks every game against the contract, so a game lane gets this for free.
import { describe, expect, it, vi } from 'vitest';
import { AGES } from '../core/ages';
import { CATEGORIES } from '../core/categories';
import { showsScene } from '../core/contract';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, HELP_LIMIT, press } from '../core/testing';
import { isLook, resolveOptions } from '../core/options';
import { rulesFor } from '../core/words';
import { FluidRenderer } from '../gl3d/fluid';
import { ScaledRenderer } from '../gl3d/scaled';
import { SceneRenderer } from '../gl3d/renderer';
import { createRecordingRenderer3D, type SceneStats } from '../gl3d/testing';
import { prepareCover } from './catalogue/cover';
import { toCard } from './build/card';
import { modules, partNames } from './build/modules';
import { isLevel } from './startPlan';

it('finds games by directory', () => {
  expect(Object.keys(modules).every((id) => /^[a-z0-9-]+$/.test(id))).toBe(true);
});

const expectBudget = ({ drawCalls, triangles, instances, still }: SceneStats & { still: number }) => {
  expect(instances).toBeGreaterThan(0);
  expect(drawCalls).toBeLessThanOrEqual(40);
  expect(triangles - still).toBeLessThanOrEqual(60_000);
  expect(triangles).toBeLessThanOrEqual(100_000); // with the models, whose triangles throw their shadows only once
};

it('has a part for each choice of the option that names them, and no other', () => {
  const named = Object.values(modules).flatMap(({ meta: { id, parts, skins, options = [] } }) => {
    const looks = skins?.only.map((value) => `${id}/${value}`) ?? [];
    const look = options.find((candidate) => candidate.id === skins?.option);
    if (skins) expect([look?.when, look?.choices.map(({ value }) => value)], `${id}: its looks`).toEqual([undefined, [look?.default, ...skins.only]]);
    if (!parts) return looks;
    const option = options.find((candidate) => candidate.id === parts.option);
    if (parts.only) return [...parts.only.map((value) => `${id}/${value}`), ...looks];
    expect(option?.default ?? parts.first, `${id}: the first part is the default`).toBe(parts.first);
    const variant = parts.variants;
    if (variant) {
      const choice = options.find(({ id }) => id === variant.option);
      expect(choice?.when).toEqual({ option: parts.option, value: variant.parent });
      expect(choice?.choices.map(({ value }) => value)).toEqual([variant.parent, ...variant.only]);
    }
    const places = (option?.choices ?? [{ value: parts.first }]).map(({ value }) => value);
    return [...[...places, ...variant?.only ?? []].map((value) => `${id}/${value}`), ...looks];
  });
  expect(named.sort()).toEqual([...partNames].sort());
});

for (const [directory, module] of Object.entries(modules)) {
  const { meta } = module;
  describe(directory, () => {
    it('has complete metadata', () => {
      expect(meta.id).toBe(directory);
      for (const text of [meta.title, meta.summary, meta.learning, ...rulesFor(meta.rules, 'mouse')]) expect(text.trim()).not.toBe('');
      for (const kind of ['touch', 'keys'] as const) expect(rulesFor(meta.rules, kind).length).toBeGreaterThan(0);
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
          const allowed = other!.choices.map((choice) => choice.value);
          for (const v of [when.value, ...(when.more ?? [])]) expect(allowed).toContain(v);
          expect(other!.when, `${option.id}: chained when`).toBeUndefined();
        }
      }
    });

    it('says the ages of a look, never of a level', () => {
      // Every option with a scale or rungs, whatever its name and even when it does not apply.
      for (const option of (meta.options ?? []).filter(isLevel)) expect(isLook(option), option.id).toBe(false);
      // The first look is the one of the game: it is for everybody.
      for (const { choices, default: usual } of (meta.options ?? []).filter(isLook)) expect(choices[0]).toEqual({ value: usual, label: choices[0].label });
      for (const age of AGES) expect(resolveOptions(meta, resolveOptions(meta), age), 'what is chosen wins').toEqual(resolveOptions(meta));
    });

    // The level itself is in the tests of the game: this file names no game, so a new one never edits it.
    it('says how lively it is, itself or in the shared file: it is never guessed', () => {
      expect(toCard(module).meta.energy).toBeDefined();
    });

    it('has known categories, each one once', () => {
      const own = toCard(module).meta.categories!;
      expect(CATEGORIES.map(({ id }) => id)).toEqual(expect.arrayContaining([...own]));
      expect(new Set(own).size).toBe(own.length);
    });

    // A draft has no card: its picture comes with its last step.
    it.skipIf(meta.draft)('has a picture that is always the same, inside its view', () => {
      const draw = () => {
        const { game, area } = prepareCover(module);
        expect(showsScene(game), 'the pictures are drawn in 2D').toBe(false);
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
      // Flipper's first move is pulling the launcher with the down arrow.
      game.input({ type: 'action', action: meta.id === 'flipper' ? 'down' : 'up', phase: 'down' });
      expect(game.atRest!(), 'in the middle of a move').toBe(false);
    });

    it.runIf(module.scene)('draws a scene, since it brings the 3D renderer', () => {
      expect(variants.some((options) => module.create(createTestContext({ meta, options })).render3d)).toBe(true);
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
          // A scene in 3D may need nothing over it.
          if (game.view?.shown.peek() !== '3d') expect(r.calls.length).toBeGreaterThan(0);
          if (game.view) expect(game.render3d, 'a game that changes its view always has both').toBeDefined();
          // The shared 3D renderer, or one that a game makes from it, comes with the games that draw a scene, and only with them: a 2D game never waits for it.
          if (game.render3d) expect([SceneRenderer, FluidRenderer, ScaledRenderer].some((shared) => module.scene === shared || module.scene?.prototype instanceof shared), 'a game with a scene gives the 3D renderer, or its own made from it').toBe(true);
          if (showsScene(game)) {
            // The 2D calls lie over the scene: a clear would erase it.
            expect(r.calls.some((call) => call.method === 'clear')).toBe(false);
            const r3 = createRecordingRenderer3D({ ...meta.view, reducedMotion });
            const scene = JSON.stringify(r3.record(game).shapes());
            expect(JSON.stringify(r3.record(game).shapes())).toBe(scene);
            expectBudget(r3.stats());
          }
        }
        // The view is the one of the variant, or else the default of the game.
        if (meta.options?.some(({ id }) => id === 'vue')) expect(showsScene(game)).toBe(context.options.vue === '3d');
        expect(game.status.value.trim()).not.toBe('');
        for (const action of ['right', 'primary', 'down', 'left', 'up', 'secondary'] as const) {
          if (!game.outcome.value) press(game, action);
          advance(game, 1 / 3);
          expect((game.hint?.value ?? '').length).toBeLessThanOrEqual(HELP_LIMIT);
        }
        game.render(createRecordingRenderer(meta.view));
        if (showsScene(game)) expectBudget(createRecordingRenderer3D(meta.view).record(game).stats());
        game.dispose();
      } finally {
        forbidden.mockRestore();
      }
    });
  });
}
