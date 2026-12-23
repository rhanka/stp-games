import { beforeEach, describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, HELP_LIMIT, press, tap } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { HERO_IDS, UNLOCKS } from './heroes';
import module from './index';
import { CHOOSE, TAKE, VIEW } from './layout';
import { progress } from './progress';
import { en, fr } from './texts';

const { meta } = module;
const create = (options: Record<string, string> = {}, seed = 3) => module.create(createTestContext({ seed, meta, options }));
const ready = (id: keyof typeof fr.heroes) => fr.showing(fr.heroes[id].name, true);
const flat = (game: GameInstance, reducedMotion = false) => {
  const r = createRecordingRenderer({ ...meta.view, reducedMotion });
  game.render(r);
  return r;
};
const middle = ({ x, y, width, height }: typeof TAKE) => [x + width / 2, y + height / 2] as const;

beforeEach(() => progress.erase());

describe('choice of the hero', () => {
  it('opens the first 3D round of a visit, then leaves the way free', () => {
    const first = create();
    expect(first.status.value).toBe(ready('herisson'));
    press(first, 'right');
    expect(first.status.value).toBe(ready('lapin'));
    press(first, 'primary');
    expect(first.status.value).toBe('Prairie devant : un endroit sûr.');
    // The next round starts at once, with the same hero.
    const next = create();
    expect(next.status.value).toBe('Prairie devant : un endroit sûr.');
    expect(progress.current.hero).toBe('lapin');
    press(next, 'primary');
    advance(next, 0.3);
    expect(next.score.value).toBe(1);
  });

  it('never waits in the flat view, which draws the pictures of the catalogue', () => {
    expect(create({ vue: '2d' }).status.value).toBe('Prairie devant : un endroit sûr.');
    expect(progress.introduced).toBe(false);
  });

  it('keeps the world still while the heroes are shown', () => {
    const game = create();
    advance(game, 40);
    press(game, 'primary');
    const other = create();
    const shapes = (g: GameInstance) => JSON.stringify(createRecordingRenderer3D({ ...meta.view, reducedMotion: true }).record(g).shapes());
    expect(shapes(game)).toBe(shapes(other));
  });

  it.each(['2d', '3d'])('is reached again before the first hop, by touch and by keyboard, in %s', (vue) => {
    progress.introduced = true;
    const game = create({ vue });
    expect(flat(game).texts()).toContain(fr.choose);
    tap(game, ...middle(CHOOSE));
    expect(game.status.value).toBe(ready('herisson'));
    expect(flat(game).texts()).toEqual(expect.arrayContaining([fr.heroes.herisson.name, fr.take]));
    // On the side, then on the button.
    tap(game, VIEW.width - 20, 240);
    tap(game, VIEW.width - 20, 240);
    expect(game.status.value).toBe(ready('tortue'));
    tap(game, ...middle(TAKE));
    expect(progress.current.hero).toBe('tortue');
    press(game, 'secondary');
    expect(game.status.value).toBe(ready('tortue'));
    press(game, 'secondary');
    press(game, 'up');
    advance(game, 0.3);
    press(game, 'secondary');
    expect(game.score.value).toBe(1);
    expect(flat(game).texts()).not.toContain(fr.choose);
  });

  it('slides with the finger, once for each slide', () => {
    const game = create();
    const slide = (dx: number, direction: 'left' | 'right') => {
      game.input({ type: 'pointer', phase: 'down', x: 180, y: 240 });
      game.input({ type: 'pointer', phase: 'up', x: 180 + dx, y: 244 });
      game.input({ type: 'swipe', direction });
    };
    slide(-80, 'left');
    expect(game.status.value).toBe(ready('lapin'));
    slide(80, 'right');
    expect(game.status.value).toBe(ready('herisson'));
  });

  it('says how to open a hero, refuses it until then, and never loses it afterwards', () => {
    const game = create();
    for (let i = 0; i < HERO_IDS.indexOf('cactus'); i++) press(game, 'right');
    expect(game.status.value).toBe(fr.showing(fr.heroes.cactus.name, false));
    expect(flat(game).texts()).toEqual(expect.arrayContaining(['Ramasse 15 lanternes', '0 sur 15', fr.locked]));
    press(game, 'primary');
    expect(game.status.value).toBe(fr.showing(fr.heroes.cactus.name, false));
    expect(progress.current.hero).toBe('herisson');
    progress.add('jardin', 0, 15);
    const later = create();
    press(later, 'secondary');
    for (let i = 0; i < HERO_IDS.indexOf('cactus'); i++) press(later, 'right');
    press(later, 'primary');
    expect(progress.current.hero).toBe('cactus');
  });

  it('shows every hero turning in 3D, with its first picture kept in reduced motion', () => {
    const game = create();
    for (const id of HERO_IDS) {
      const draw = (reducedMotion: boolean) => createRecordingRenderer3D({ ...meta.view, reducedMotion }).record(game);
      const [moving, still] = [JSON.stringify(draw(false).shapes()), JSON.stringify(draw(true).shapes())];
      expect(draw(false).stats().triangles, id).toBeLessThan(30_000);
      advance(game, 1);
      expect(JSON.stringify(draw(false).shapes()), id).not.toBe(moving);
      expect(JSON.stringify(draw(true).shapes()), id).toBe(still);
      press(game, 'right');
    }
  });

  it.each(['2d', '3d'])('makes no object for a picture: the same ones come back, in %s', (vue) => {
    progress.introduced = true;
    const game = create({ vue });
    press(game, 'secondary');
    /** Every colour, option and list given to the renderer. */
    const given = () => flat(game).calls.flatMap(({ method, args }) =>
      (method === 'poly' ? args.slice(1) : args).filter((arg) => typeof arg === 'object' && arg !== null));
    for (const id of HERO_IDS) {
      given();
      const [first, second] = [given(), given()];
      expect(second.length, id).toBe(first.length);
      expect(second.every((arg, i) => arg === first[i]), id).toBe(true);
      press(game, 'right');
    }
  });

  it('keeps its texts inside their boxes, in both languages', () => {
    const { measureText } = createRecordingRenderer(meta.view);
    for (const texts of [fr, en]) {
      for (const id of HERO_IDS) {
        const { name, rest } = texts.heroes[id];
        const unlock = UNLOCKS[id];
        const goal = unlock.by === 'row' ? texts.byRow(unlock.goal, unlock.world) : texts.byLanterns(15);
        expect(measureText(name, 24, { weight: 'bold' }), name).toBeLessThan(310);
        expect(measureText(goal, 15), goal).toBeLessThan(310);
        for (const status of [rest, texts.showing(name, true), texts.showing(name, false)]) expect(status.length, status).toBeLessThanOrEqual(38);
      }
      for (const text of [texts.take, texts.locked]) expect(measureText(text, 20, { weight: 'bold' })).toBeLessThan(TAKE.width - 20);
      expect(measureText(texts.choose, 18, { weight: 'bold' })).toBeLessThan(CHOOSE.width - 48);
      for (const hint of [texts.hint, texts.chooseHint]) expect(hint.length).toBeLessThanOrEqual(HELP_LIMIT);
    }
  });
});
