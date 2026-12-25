import { beforeEach, describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import { advance, costsOf, createRecordingRenderer, createTestContext, press, STEP } from '../../core/testing';
import type { Camera, MutableVec3 } from '../../gl3d/types';
import { pickGround, project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { HERO_AREA } from './fullRound';
import { FIELD_HEIGHT, VIEW } from './layout';
import { progress } from './progress';
import { createWorld, ensureRows } from './rules';
import { createStage } from './stage';
import { fr } from './texts';
import { module, openWorlds } from './testing';
import { createView3D, sightAt } from './view3d';
import { WORLDS, worldOf } from './worlds';

/** Every test plays the second round of a visit: the heroes were shown already. */
const reset = () => {
  openWorlds();
  progress.introduced = true;
};
beforeEach(reset);

const { meta } = module;
const create = (seed: number, vue = '3d', more: Record<string, string> = {}) => module.create(createTestContext({ seed, meta, options: { vue, ...more } }));
const scene = (game: GameInstance, reducedMotion = false) => createRecordingRenderer3D({ ...meta.view, reducedMotion }).record(game);

const ENDINGS = [fr.heroes.herisson.rest, worldOf('jardin').texts.fr.splash];
const aside = (i: number) => (i % 1500 < 750 ? 'right' : 'left');
/** The same requests on every game: forward, with a step aside now and then. */
const play = (game: GameInstance, seconds: number, each: () => void) => {
  for (let i = 0; i < seconds / STEP && !game.outcome.value; i++) {
    if (i % 25 === 0) press(game, i % 125 === 100 ? aside(i) : 'up');
    game.update(STEP);
    each();
  }
};

/** Where a point of the world appears, or null when it is out of sight. */
const shown = (camera: Camera, x: number, y: number, z: number) => {
  const out: MutableVec3 = [0, 0, 0];
  return project(camera, x, y, z, out) ? out : null;
};

describe('3D view', () => {
  it('is the default, and gives way to the choice of the player', () => {
    const opened = (options: Record<string, string>) => module.create(createTestContext({ meta, options })).render3d !== undefined;
    expect(opened({})).toBe(true);
    expect(opened({ vue: '2d' })).toBe(false);
  });

  it('keeps the rules: the same requests give the same round in both views', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const rounds = ['2d', '3d'].map((vue) => {
        reset();
        const game = create(seed, vue);
        const story: unknown[] = [];
        play(game, 250, () => story.push(game.status.value, game.score.value));
        return { story, outcome: game.outcome.value };
      });
      expect(rounds[1]).toEqual(rounds[0]);
      expect(rounds[1].outcome).not.toBeNull();
    }
  });

  it('shows the nine columns around the hedgehog and hides the end of the course', () => {
    // At the calm pace. The lively one, the default since 0.2.20, has a view of its own: full.test.ts.
    const { camera } = scene(create(1, '3d', { rythme: 'calme' }), true);
    for (const x of [-0.5, 8.5]) expect(shown(camera!, x, 0.22, 0)).not.toBeNull();
    const ground: MutableVec3 = [0, 0, 0];
    // Rows are known up to 16 ahead of the hedgehog, and drawn from 5 behind it to 14 ahead.
    for (const x of [0, 360]) {
      expect(pickGround(camera!, x, 0, ground)).toBe(true);
      expect(-ground[2]).toBeLessThan(14.5);
      expect(Math.abs(ground[0] - 4)).toBeLessThan(7.5);
      expect(pickGround(camera!, x, FIELD_HEIGHT, ground)).toBe(true);
      expect(-ground[2]).toBeGreaterThan(-5.5);
    }
  });

  it('stands the hero where the browser test looks for it', () => {
    const { camera } = scene(create(1));
    for (const [x, y] of [[3.7, 0.3], [4.3, 0.3], [4, 0.9]]) {
      const [px, py] = shown(camera!, x, y, 0)!;
      expect(px / VIEW.width).toBeGreaterThan(HERO_AREA.x);
      expect(px / VIEW.width).toBeLessThan(HERO_AREA.x + HERO_AREA.width);
      expect(py / VIEW.height).toBeGreaterThan(HERO_AREA.y);
      expect(py / VIEW.height).toBeLessThan(HERO_AREA.y + HERO_AREA.height);
    }
  });

  it.each(['2d', '3d'])('writes nothing smaller than 12 CSS px on a canvas 336 px wide, and nothing outside it: %s', (vue) => {
    progress.add({ world: 'jardin', row: 9, lanterns: 1 });
    const labels = new Set<string>();
    for (let seed = 1; seed <= 6; seed++) {
      const game = create(seed, vue);
      play(game, 30, () => {
        const r = createRecordingRenderer(meta.view);
        if (vue === '3d') scene(game);
        game.render(r);
        for (const { method, args } of r.calls) {
          if (method !== 'text') continue;
          const [text, x, , size, , options] = args;
          labels.add(text);
          expect((size * 336) / VIEW.width, text).toBeGreaterThanOrEqual(12);
          const half = options?.align === 'left' ? 0 : r.measureText(text, size, options) / 2;
          if (vue === '2d') expect(x - half >= 0 && x + half <= VIEW.width, text).toBe(true);
        }
      });
    }
    expect([...labels]).toEqual(expect.arrayContaining(['10', fr.record(9)]));
  });

  it('leaves out only what is out of sight', () => {
    const { camera } = scene(create(1), true);
    const ground: MutableVec3 = [0, 0, 0];
    for (let y = 0; y <= FIELD_HEIGHT; y += 6) {
      expect(pickGround(camera!, 360, y, ground)).toBe(true);
      const row = Math.round(-ground[2]);
      expect(ground[0] - 4).toBeLessThan(sightAt(row - 3.1));
    }
  });

  it.each(['pixels', 'doux'] as const)('stays within the budget far along the course, where it is crowded: %s', (look) => {
    for (const data of WORLDS) {
      for (let seed = 1; seed <= 2; seed++) {
        const world = createWorld(createRandom(seed), 'calme', data.course);
        ensureRows(world, 430);
        const stage = createStage(world, () => 'herisson');
        const view = createView3D(world, { data, look, hero: 'herisson', hat: 'toque', trail: () => 'bulles', stage, texts: fr, record: 0 });
        const r3 = createRecordingRenderer3D(meta.view);
        for (let row = 5; row < 400; row += 9) {
          world.hog.row = row;
          world.time = row * 1.7;
          for (let i = 0; i < 40; i++) view.follow(0.1);
          expect(r3.record({ render3d: view.draw } as unknown as GameInstance).stats().triangles, `${data.id} ${seed} row ${row}`).toBeLessThan(look === 'doux' ? 49_500 : 40_000);
        }
      }
    }
  });

  it.each(['pixels', 'doux'])('stays within the budget during whole rounds, at both paces: %s', (aspect) => {
    let most = 0;
    let where = '';
    for (const monde of WORLDS.map(({ id }) => id)) {
      for (let seed = 1; seed <= 6; seed++) {
        const game = create(seed, '3d', { monde, aspect, rythme: seed % 2 ? 'calme' : 'vif' });
        const r3 = createRecordingRenderer3D(meta.view);
        let frame = 0;
        play(game, 60, () => {
          if (frame++ % 10 !== 0) return;
          const { drawCalls, triangles } = r3.record(game).stats();
          expect(drawCalls).toBeLessThan(200);
          if (triangles <= most) return;
          most = triangles;
          where = `${monde}, seed ${seed}, row ${game.score.value}, ${frame} pictures: ${game.status.value}`;
        });
      }
    }
    expect(most, where).toBeLessThan(aspect === 'doux' ? 49_000 : 33_000);
    expect(most).toBeGreaterThan(5_000);
  });

  it('draws every ending, and reduced motion shows its last picture at once', () => {
    const causes = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const game = create(seed);
      for (let i = 0; i < 30_000 && !ENDINGS.includes(game.status.value); i++) {
        if (i % 25 === 0) press(game, i % 125 === 100 ? aside(i) : 'up');
        game.update(STEP);
      }
      causes.add(game.status.value);
      const still = JSON.stringify(scene(game, true).shapes());
      advance(game, 3);
      expect(game.outcome.value).not.toBeNull();
      expect(JSON.stringify(scene(game, true).shapes())).toBe(still);
    }
    expect([...causes].sort()).toEqual([...ENDINGS].sort());
  });

  it('shares rules and places between both looks: only the shapes differ', () => {
    for (const monde of WORLDS.map(({ id }) => id)) {
      const [cubes, soft] = ['pixels', 'doux'].map((aspect) => {
        reset();
        const game = create(5, '3d', { monde, aspect });
        const story: unknown[] = [];
        play(game, 30, () => story.push(game.status.value, game.score.value));
        // The lively pace shows the big pixels from nearer, on the whole screen: full.test.ts.
        const r3 = scene(create(5, '3d', { monde, aspect, rythme: 'calme' }), true);
        return { story, shapes: r3.shapes(), camera: r3.camera!.views[0].view };
      });
      expect(cubes.story).toEqual(soft.story);
      // The big pixels are seen the same way, from further through a longer lens: only the last but one number, the distance, differs.
      expect(cubes.camera.filter((_, i) => i !== 14)).toEqual(soft.camera.filter((_, i) => i !== 14));
      expect(cubes.camera[14]).toBeLessThan(soft.camera[14] * 1.9);
      expect(cubes.shapes.some(({ shape }) => shape === 'roundedBox' || shape === 'sphere' || shape === 'cone')).toBe(false);
      expect(cubes.shapes.filter(({ shape, radius }) => shape === 'box' && radius !== 0), 'cut edges in the big pixels').toEqual([]);
      expect(soft.shapes.some(({ shape }) => shape === 'sphere')).toBe(true);
    }
  });

  it('starts a new round far under a second, models included', () => {
    for (const aspect of ['pixels', 'doux']) {
      // Once only: the models that the first round makes are there for the others.
      const rounds = costsOf((measure) => { for (let round = 0; round < 3; round++) measure(() => void scene(create(round, '3d', { aspect }))); }, 1);
      expect(rounds.reduce((sum, cost) => sum + cost, 0) / 3).toBeLessThan(700);
    }
  });

  it('glides the camera, except with reduced motion', () => {
    const game = create(2);
    press(game, 'up');
    advance(game, 0.2);
    expect(game.score.value).toBe(1);
    const middle = (reducedMotion: boolean) => scene(game, reducedMotion).camera!.views[0].view.join();
    const gliding = middle(false);
    const settled = middle(true);
    expect(gliding).not.toBe(settled);
    expect(middle(true)).toBe(settled);
  });

  it('brings a milestone out of the ground once it is in the box of the game: over it, the page has its message', () => {
    let numbers = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const game = create(seed);
      let step = 0;
      play(game, 30, () => {
        if (step++ % 6 > 0) return;
        const r = createRecordingRenderer(meta.view);
        scene(game);
        game.render(r);
        for (const { method, args } of r.calls) {
          if (method !== 'text' || !/^\d+0$/.test(args[0]) || args[1] > VIEW.width / 2) continue;
          numbers++;
          expect(args[2] - args[3], args[0]).toBeGreaterThan(10);
        }
      });
    }
    expect(numbers).toBeGreaterThan(100);
  });

  it('draws the buttons and the milestones over the scene, without a clear', () => {
    // The lively pace has a label along the edge instead: full.test.ts.
    const game = create(2, '3d', { rythme: 'calme' });
    // The long lens shows two rows less: the first milestone comes with the second hop.
    for (let hop = 0; hop < 2; hop++) {
      press(game, 'up');
      advance(game, 0.3);
    }
    const r = createRecordingRenderer(meta.view);
    scene(game, true);
    game.render(r);
    expect(r.calls.some(({ method }) => method === 'clear')).toBe(false);
    expect(r.texts()).toContain('10');
  });
});
