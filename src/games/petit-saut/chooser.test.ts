import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { inputKind } from '../../core/words';
import { advance, darkTestTheme, createRecordingRenderer, createTestContext, HELP_LIMIT, press, tap, testTheme } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { PAGES } from './chooser';
import { createGifts } from './gifts';
import { HERO_IDS, UNLOCKS } from './heroes';
import { CHOOSE, MISSION_ROWS, TABS, TAKE, VIEW } from './layout';
import { MISSIONS } from './missions';
import { HAT_IDS, PATH, THING_IDS, TRAIL_IDS } from './path';
import { progress } from './progress';
import { module } from './testing';
import { en, fr, nameOf } from './texts';
import { piecesOf } from './pieces';
import { createTones } from './tones';
import { WORLDS } from './worlds';
import { toldBy } from '../../shell/message';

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

/** Footprints that open the first steps of the path. */
const openSteps = (steps: number) => progress.add({ world: 'jardin', row: 0, lanterns: 0, prints: PATH[steps - 1].at });
const toPage = (game: GameInstance, page: (typeof PAGES)[number]) => {
  if (flat(game).texts().includes(fr.choose)) press(game, 'secondary');
  for (let i = 0; i < PAGES.indexOf(page); i++) press(game, 'down');
};

describe('the camp', () => {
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
    expect(flat(game).texts()).toEqual(expect.arrayContaining(['15 lanternes, ou étape 13', '0 sur 15', fr.locked]));
    press(game, 'primary');
    expect(game.status.value).toBe(fr.showing(fr.heroes.cactus.name, false));
    // The last hero that was open stays the one who plays.
    expect(progress.current.hero).toBe('tortue');
    progress.add({ world: 'jardin', row: 0, lanterns: 15 });
    const later = create();
    press(later, 'secondary');
    for (let i = HERO_IDS.indexOf('tortue'); i < HERO_IDS.indexOf('cactus'); i++) press(later, 'right');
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

  it('puts on a hat and a trail, that the round then shows', () => {
    openSteps(3);
    const game = create();
    toPage(game, 'hat');
    expect(game.status.value).toBe(fr.wearing(fr.bare.hat, true));
    press(game, 'right');
    expect(game.status.value).toBe(fr.wearing(fr.hats.paille, true));
    expect(progress.current.hat).toBe('paille');
    // The next one is not open: it says where it is, and the hat that was on stays on.
    press(game, 'right');
    expect(game.status.value).toBe(fr.wearing(fr.hats.bonnet, false));
    expect(flat(game).texts()).toEqual(expect.arrayContaining([fr.byStep(8), fr.locked]));
    press(game, 'primary');
    expect(game.status.value).toBe(fr.wearing(fr.hats.bonnet, false));
    expect(progress.current.hat).toBe('paille');
    press(game, 'down');
    press(game, 'right');
    expect(progress.current.trail).toBe('petales');
    const drawn = (g: GameInstance) => createRecordingRenderer3D({ ...meta.view }).record(g).stats().instances;
    press(game, 'primary');
    const plain = create({}, 3);
    expect(drawn(game)).toBe(drawn(plain));
    press(game, 'up');
    advance(game, 0.1);
    progress.follow(null);
    const without = create({}, 3);
    press(without, 'up');
    advance(without, 0.1);
    expect(drawn(game)).toBeGreaterThan(drawn(without));
  });

  it('shows the next step of the path and how near it is, and changes a mission at will', () => {
    openSteps(1);
    const game = create();
    toPage(game, 'path');
    expect(game.status.value).toBe(fr.pathStatus(2, PATH[1].at - PATH[0].at));
    expect(flat(game).texts()).toEqual(expect.arrayContaining([
      `Traînée : ${nameOf(fr, PATH[1].reward)}`, fr.step(2, PATH.length), fr.left(9), ...MISSIONS.slice(0, 3).map(({ id }) => fr.missions[id]),
    ]));
    const { x, y, width, height } = MISSION_ROWS[1];
    tap(game, x + width - 20, y + height / 2);
    expect(progress.current.missions.active).toEqual([MISSIONS[0].id, MISSIONS[3].id, MISSIONS[2].id]);
    expect(flat(game).texts()).toContain(fr.missions[MISSIONS[3].id]);
    // With the keys: right points at the first one, the main key changes it, left goes back to playing.
    press(game, 'right');
    press(game, 'primary');
    expect(progress.current.missions.active[0]).toBe(MISSIONS[4].id);
    press(game, 'left');
    press(game, 'primary');
    expect(game.status.value).toBe('Prairie devant : un endroit sûr.');
  });

  it('fills the house, and shows the shape of the next thing', () => {
    openSteps(4);
    const game = create();
    toPage(game, 'house');
    expect(game.status.value).toBe(fr.houseStatus(2, THING_IDS.length));
    expect(flat(game).texts()).toEqual(expect.arrayContaining([fr.things.lit, fr.byStep(7)]));
    const boxes = () => createRecordingRenderer3D({ ...meta.view, reducedMotion: true }).record(game).stats().instances;
    const few = boxes();
    openSteps(PATH.length);
    const full = create();
    toPage(full, 'house');
    expect(createRecordingRenderer3D({ ...meta.view, reducedMotion: true }).record(full).stats().instances).toBeGreaterThan(few * 2);
  });

  it('leaves its sentence to the card, but the count of the house to the page, and says it again once the round begins', () => {
    const game = create();
    for (const page of PAGES) {
      expect(game.written!.value, page).toBe(page !== 'house');
      // What the status says is on the card, in the words of the card: the name, or the step and the footprints left. The card of the house names a thing.
      const said = page === 'path' ? [fr.step(1, PATH.length), fr.left(PATH[0].at)] : page === 'house' ? [fr.things.tapis] : [game.status.value.split(' : ')[0]];
      expect(flat(game).texts(), page).toEqual(expect.arrayContaining(said));
      expect(toldBy(game).status, page).toBe(page === 'house' ? fr.houseStatus(0, THING_IDS.length) : '');
      press(game, 'down');
    }
    press(game, 'primary');
    expect(game.written!.value).toBe(false);
    press(game, 'secondary');
    expect(game.written!.value).toBe(true);
    press(game, 'secondary');
    expect(game.written!.value).toBe(false);
  });

  describe('its helps', () => {
    afterEach(() => void (inputKind.value = 'mouse'));

    it('names no key to a finger, on any page, and names them once one is pressed', () => {
      const key = /Entrée|Gauche, droite|Bas :|[Ff]lèche|clavier/;
      inputKind.value = 'touch';
      const game = create();
      for (const page of PAGES) {
        for (const text of [game.hint!.value, ...flat(game).texts()]) expect(text, page).not.toMatch(key);
        press(game, 'down');
      }
      expect(game.hint!.value).toBe(fr.chooseHint[0]);
      inputKind.value = 'keys';
      expect(game.hint!.value).toBe(fr.chooseHint[1]);
      press(game, 'primary');
      expect(game.hint!.value).toBe(fr.hint[1]);
      inputKind.value = 'touch';
      expect(game.hint!.value).toBe(fr.hint[0]);
    });
  });

  it('is made of the pieces of the theme, by day and in the evening: no blue, no white card, one button of brass', () => {
    openSteps(12);
    for (const theme of [testTheme, darkTestTheme]) {
      const pieces = piecesOf(theme);
      for (const vue of ['2d', '3d']) {
        for (const page of PAGES) {
          progress.introduced = false;
          const game = create({ vue });
          toPage(game, page);
          const r = Object.assign(createRecordingRenderer(meta.view), { theme });
          game.render(r);
          const colors = r.calls.flatMap(({ args }) => args.filter((arg) => Array.isArray(arg) && arg.length === 4)) as unknown[];
          for (const name of ['accent', 'accentText', 'raised', 'surface', 'border', 'borderStrong', 'text'] as const) expect(colors, `${vue} ${page} ${name}`).not.toContain(theme[name]);
          // The edges of brass: the page on show is pushed down and has none, the arrows are of ivory.
          expect(colors.filter((color) => color === pieces.brassEdge)).toHaveLength(1);
          expect(r.calls.some(({ method, args }) => method === 'text' && args[0] === fr.take && args[5]?.weight === 'title')).toBe(true);
        }
      }
    }
  });

  it('makes the picture of a reward once, not at every frame', () => {
    const r = createRecordingRenderer(meta.view);
    const tones = createTones(WORLDS[0], r.theme);
    let made = 0;
    const gifts = createGifts('pixels');
    gifts.retone({ ...tones, heroColor: (paint) => (made++, tones.heroColor(paint)) });
    const frame = () => PATH.forEach((_, step) => gifts.draw(r, step, true, 100, 100, 4, 1));
    frame();
    const first = made;
    expect(first).toBeGreaterThan(20);
    frame();
    expect(made).toBe(first);
  });

  it('reaches every page by touch and by keyboard, each one 44 CSS px wide and high', () => {
    const scale = 336 / VIEW.width;
    expect(Math.min(VIEW.width / PAGES.length, TABS.height, 66, MISSION_ROWS[1].y - MISSION_ROWS[0].y, TAKE.height, CHOOSE.height) * scale).toBeGreaterThanOrEqual(44);
    expect(MISSION_ROWS[2].y + MISSION_ROWS[2].height).toBeLessThan(TAKE.y);
    const game = create();
    const byKey: string[] = [];
    for (const _ of PAGES) {
      byKey.push(game.status.value);
      press(game, 'down');
    }
    const byTap = PAGES.map((_, i) => {
      tap(game, ((i + 0.5) * VIEW.width) / PAGES.length, TABS.y + TABS.height / 2);
      return game.status.value;
    });
    expect(byTap).toEqual(byKey);
    expect(new Set(byTap).size).toBe(PAGES.length);
  });

  it.each(PAGES)('draws the page %s in both looks and in the flat view, with everything open or nothing', (page) => {
    for (const steps of [0, 12, PATH.length]) {
      if (steps > 0) openSteps(steps);
      for (const aspect of ['doux', 'pixels']) {
        progress.introduced = false;
        const game = create({ aspect });
        toPage(game, page);
        for (let i = 0; i < 18; i++) {
          const picture = createRecordingRenderer3D(meta.view).record(game);
          expect(picture.stats().triangles).toBeLessThan(50_000);
          expect(picture.stats().instances).toBeGreaterThan(20);
          press(game, 'right');
          advance(game, 0.2);
        }
      }
      progress.introduced = true;
      const game = create({ vue: '2d' });
      toPage(game, page);
      for (let i = 0; i < 18; i++) {
        const r = flat(game);
        for (const { method, args } of r.calls) {
          if (method !== 'text') continue;
          const [text, x, , size, , options] = args;
          expect((size * 336) / VIEW.width, text).toBeGreaterThanOrEqual(12);
          const wide = r.measureText(text, size, options);
          const from = options?.align === 'left' ? x : options?.align === 'right' ? x - wide : x - wide / 2;
          expect(from >= 0 && from + wide <= VIEW.width, text).toBe(true);
        }
        press(game, 'right');
      }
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
        const goal = unlock.by === 'row' ? texts.byRow(unlock.goal, unlock.world, 40) : texts.byLanterns(15, 40);
        expect(measureText(name, 24, { weight: 'bold' }), name).toBeLessThan(310);
        expect(measureText(goal, 15), goal).toBeLessThan(310);
        for (const status of [rest, texts.showing(name, true), texts.showing(name, false)]) expect(status.length, status).toBeLessThanOrEqual(38);
      }
      const wearables = [texts.bare.hat, texts.bare.trail, ...HAT_IDS.map((id) => texts.hats[id]), ...TRAIL_IDS.map((id) => texts.trails[id])];
      for (const name of [...wearables, ...THING_IDS.map((id) => texts.things[id])]) expect(measureText(name, 24, { weight: 'bold' }), name).toBeLessThan(310);
      for (const name of wearables) for (const open of [true, false]) expect(texts.wearing(name, open).length, name).toBeLessThanOrEqual(38);
      for (const status of [texts.pathStatus(40, 48), texts.pathDone, texts.houseStatus(16, 16)]) expect(status.length, status).toBeLessThanOrEqual(38);
      for (const { reward } of PATH) {
        const name = nameOf(texts, reward);
        expect(measureText(`${texts.kinds[reward.type]} : ${name}`, 16, { weight: 'bold' }), name).toBeLessThan(310);
        expect(texts.rewardOpen(name).length, name).toBeLessThanOrEqual(HELP_LIMIT);
      }
      for (const { id } of MISSIONS) {
        expect(measureText(texts.missions[id], 14.5), id).toBeLessThan(276);
        expect(texts.missionDone(texts.missions[id]).length, id).toBeLessThanOrEqual(HELP_LIMIT);
      }
      for (const page of PAGES) expect(measureText(texts.pages[page], 13.5, { weight: 'bold' }), page).toBeLessThan(VIEW.width / PAGES.length - 6);
      for (const text of [texts.take, texts.locked]) expect(measureText(text, 25, { weight: 'title' })).toBeLessThan(TAKE.width - 28);
      expect(measureText(texts.choose, 20, { weight: 'label' })).toBeLessThan(CHOOSE.width - 56);
      for (const hint of [texts.hint, texts.chooseHint, texts.pathHint, texts.worldsMissing].flat()) expect(hint.length).toBeLessThanOrEqual(HELP_LIMIT);
    }
  });
});
