import { expect, it } from 'vitest';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, darkTestTheme, press, tap, testTheme } from '../../core/testing';
import { RecordingRenderer3D } from '../../gl3d/testing';
import { contrast } from '../../gl/color';
import { placeWide } from '../../shell/placeBoard';
import { spokenFaults } from '../../voice/check';
import module from '.';
import type { Rain } from './game';
import { EMPTY, DROP, INK } from './paint';
import { LEVELS, NONE, read } from './rules';
import { voice, taskOf } from './voice';

const { meta } = module;
const start = (prepared?: string, options: Record<string, string> = {}, did?: (action: string) => void) =>
  module.create(createTestContext({ meta, prepared, did, options: { vue: '2d', enfants: '3', duree: 'averse', ...options } })) as Rain;
const touch = (game: Rain, place: number) => {
  const { x, y } = game.centre(place);
  tap(game, x, y);
};
const FULL = 'abcdefabcdef|0000|1|0';

it('goes from one child to the next', () => {
  const game = start(FULL);
  expect(game.status.value).toBe('Le lapin : choisis une chose à rentrer.');
  touch(game, 5);
  advance(game, 2);
  expect(game.status.value).toBe('L’ours : choisis une chose à rentrer.');
  expect(read(game.saves.value, LEVELS.facile)).toMatchObject({ clouds: [0, 1, 0, 0], turns: 1 });
  for (const place of [0, 1]) {
    touch(game, place);
    advance(game, 2);
  }
  expect(game.status.value).toContain('Le lapin');
});

it('takes one touch for one turn: nothing more while a helper walks', () => {
  const game = start(FULL);
  touch(game, 5);
  advance(game, 0.3);
  touch(game, 6);
  advance(game, 2);
  expect(game.saves.value.split('|')[0].split('').filter((thing) => thing === NONE)).toHaveLength(1);
});

it('forgets a finger that was down before the turn of the next child', () => {
  for (const vue of ['2d', '3d']) for (const seconds of [0, 0.5]) {
    const game = start(FULL, { vue });
    advance(game, 3);
    touch(game, 5);
    advance(game, seconds);
    const at = game.centre(6);
    game.input({ type: 'pointer', phase: 'down', ...at });
    advance(game, 2);
    const before = game.saves.value;
    game.input({ type: 'pointer', phase: 'up', ...at });
    advance(game, 2);
    expect(before.split('|')[0].split(NONE)).toHaveLength(2);
    expect(game.saves.value).toBe(before);
  }
});

it('forgives a finger that slips to the next thing, and ignores one that only pokes a cloud', () => {
  const game = start(FULL);
  const [from, to] = [game.centre(5), game.centre(6)];
  game.input({ type: 'pointer', phase: 'down', ...from });
  game.input({ type: 'pointer', phase: 'move', ...to });
  game.input({ type: 'pointer', phase: 'up', ...to });
  advance(game, 2);
  expect(game.saves.value[6]).toBe(NONE);
  const before = game.saves.value;
  tap(game, from.x, from.y - 172);
  advance(game, 2);
  expect(game.saves.value).toBe(before);
});

it('is won together, and lost together with kind words', () => {
  const won = start('.....b......|2323|1|11');
  touch(won, 5);
  advance(won, 6);
  expect(won.outcome.value).toEqual({ result: 'won', message: 'Bravo, tout est rentré avant la pluie !' });
  const lost = start('ab..a.......|3000|0|5');
  touch(lost, 1);
  advance(lost, 6);
  expect(lost.outcome.value).toEqual({ result: 'lost', message: 'Plouf, la pluie est arrivée ! Tout va sécher. On recommence ?' });
});

it('follows with three showers: the flowers stay, and a lost shower starts again alone', () => {
  const day = { duree: 'journee' };
  const game = start('0.0/.....b......|2323|1|11', day);
  expect(game.chapter!.value).toEqual({ name: 'Le matin', count: '1/3' });
  touch(game, 5);
  advance(game, 5);
  expect(game.outcome.value).toBeNull();
  expect(game.chapter!.value).toEqual({ name: 'L’après-midi', count: '2/3' });
  expect(game.shown()).toMatchObject({ part: 1, flowers: 1, home: [] });
  expect(game.shown().things).toContain('g');
  expect(game.saves.value).toMatch(/^1\.0\//);
  const lost = start('1.0/ab..a.......|3000|0|5', day);
  touch(lost, 1);
  advance(lost, 6);
  expect(lost.outcome.value).toBeNull();
  expect(lost.shown()).toMatchObject({ part: 1, flowers: 1, full: 5 });
  expect(lost.status.value).toBe('On recommence : il faut une goutte de plus pour la pluie.');
  expect(start(lost.saves.value, day).shown()).toMatchObject({ part: 1, full: 5, things: lost.shown().things });
  const last = start('2.1/.....b......|2323|1|11', day);
  touch(last, 5);
  advance(last, 6);
  expect(last.outcome.value).toEqual({ result: 'won', message: 'Bravo, trois averses et tout est au sec !' });
});

it('says what is new in a shower, and nothing when nothing is', () => {
  const after = (line: string, place: number, niveau: string) => {
    const game = start(line, { duree: 'journee', niveau });
    touch(game, place);
    advance(game, 6);
    return game.status.value;
  };
  const [LAST, WET] = ['.....b......|2323|1|11', 'ab..a.......|XX00|0|5'];
  expect(after(`0.0/${LAST}`, 5, 'facile')).toContain('Voici une couverture');
  expect(after(`0.0/${LAST}`, 5, 'moyen')).toContain('Encore une couverture');
  expect(after(`0.0/${LAST}`, 5, 'difficile')).toContain('choisis une chose');
  expect(after(`1.0/${LAST}`, 5, 'difficile')).toContain('changent de place');
  expect(after(`0.2/${WET.replace('XX', '50')}`, 1, 'facile')).toContain('une goutte de plus');
  expect(after(`0.3/${WET.replace('XX', '60')}`, 1, 'facile')).toBe('On recommence cette averse.');
});

it('moves two clouds one towards the other, then changes their places', () => {
  const game = start('2.0/abcdefabcdef|0201|3|0|0', { duree: 'journee' });
  expect(game.shown()).toMatchObject({ swap: 0, slide: [0, 0, 0, 0] });
  touch(game, 4);
  advance(game, 2.3);
  const { slide, swap } = game.shown();
  expect(slide[0]).toBeGreaterThan(0.2);
  expect([slide[1], swap]).toEqual([-slide[0], -1]);
  advance(game, 1);
  expect(game.shown()).toMatchObject({ clouds: [2, 0, 0, 2], slide: [0, 0, 0, 0] });
});

it('shows the row to help when nobody plays, and hides it with the next turn', () => {
  const game = start('ab..a.......|2000|0|5');
  advance(game, 8);
  expect([game.hint.value, game.shown().helped]).toEqual(['', -1]);
  advance(game, 2);
  expect([game.hint.value, game.shown().helped]).toEqual(['Regarde la rangée qui brille.', 0]);
  touch(game, 0);
  expect([game.hint.value, game.shown().helped]).toEqual(['', -1]);
});

it('is played with the keys alone, in both views', () => {
  for (const vue of ['2d', '3d']) {
    const game = start(FULL, { vue });
    advance(game, 2);
    press(game, 'primary');
    press(game, 'left');
    press(game, 'down');
    expect(game.shown().aimed).toBe(8);
    press(game, 'primary');
    advance(game, 2);
    expect(game.saves.value[8]).toBe(NONE);
  }
});

it('is played with a finger in 3D, on every place', () => {
  for (let place = 0; place < 12; place++) {
    const game = start(FULL, { vue: '3d' });
    advance(game, 3);
    touch(game, place);
    advance(game, 2);
    expect(game.saves.value[place], String(place)).toBe(NONE);
  }
});

it.each([[320, 568], [360, 640], [412, 915], [568, 320], [740, 360], [1280, 800]])('has 44 px for a finger on every place and every cloud, in both views: %d x %d', (across, tall) => {
  for (const vue of ['3d', '2d']) {
    const game = start(FULL, { vue });
    // Upright, the box of 360 is as wide as the page allows; held flat, it is that of src/shell/wide.test.ts.
    let css = Math.min((across - 8) / meta.view.width, 1);
    if (across > tall) {
      const { shape, scale } = placeWide({ width: across - 24, height: tall - 24 }, meta.wide!.height, { width: 100, height: 220 });
      game.fit(shape);
      css = scale;
    }
    advance(game, 3);
    for (let place = 0; place < 12; place++) {
      const { x, y } = game.centre(place);
      const reach = (right: number, down: number) => {
        let far = 0;
        while (far < 200 && game.under(x + right * far, y + down * far) === place + 4) far++;
        return far;
      };
      const [wide, high] = [reach(1, 0) + reach(-1, 0), reach(0, 1) + reach(0, -1)].map((size) => size * css);
      expect(Math.min(wide, high), `${vue}, place ${place}: ${wide} x ${high}`).toBeGreaterThanOrEqual(44);
    }
    // A cloud only answers with a sound, but a child pokes it: all that is there for it, looked for point by point.
    const seen: number[][][] = [[], [], [], []];
    const box = across > tall ? { width: across / css, height: tall / css } : meta.view;
    for (let y = 0; y < box.height; y += 2) for (let x = 0; x < box.width; x += 2) seen[game.under(x, y)]?.push([x, y]);
    for (const [row, points] of seen.entries()) for (const axis of [0, 1]) {
      const far = points.map((point) => point[axis]);
      expect((Math.max(...far) - Math.min(...far)) * css, `${vue}, cloud ${row}`).toBeGreaterThanOrEqual(44);
    }
  }
});

it('shows in the shelter what has really come in, after the page was loaded again', () => {
  const game = start(undefined, { niveau: 'moyen' });
  for (const place of [0, 5, 6, 1]) {
    touch(game, place);
    advance(game, 3);
  }
  const { home, things } = game.shown();
  const back = start(game.saves.value, { niveau: 'moyen' }).shown();
  expect(home.length).toBeGreaterThan(1);
  expect(back.things).toEqual(things);
  expect([...back.home].sort()).toEqual([...home].sort());
});

it('says that a kept round cannot be read, and starts another', () => {
  const game = start('abc|0');
  expect(game.status.value).toContain('abîmée');
  touch(game, 0);
  advance(game, 2);
  expect(game.status.value).toContain('L’ours');
});

it('marks the wind without motion, and waits for nothing', () => {
  const game = start(FULL);
  game.render(Object.assign(createRecordingRenderer(meta.view), { reducedMotion: true }));
  expect(game.shown().sway).toEqual([0, 0, 0, 0]);
  touch(game, 5);
  expect(game.status.value).toContain('L’ours');
});

it('draws its place within the budget, by day and in the evening, for four helpers, under the rain and under the rainbow', () => {
  const LAST = '2.0/.....b......|2323|1|11';
  const shownIn = (vue: string, prepared: string) => {
    const game = start(prepared, { vue, enfants: '4', niveau: 'moyen', duree: prepared === LAST ? 'journee' : 'averse' });
    if (prepared === LAST) {
      advance(game, 3);
      touch(game, 5);
      advance(game, 2.5);
      expect(game.shown()).toMatchObject({ won: true, flowers: 3 });
    }
    return game;
  };
  for (const theme of [testTheme, darkTestTheme]) for (const prepared of [FULL, 'gbcdeghbcdgf|4320|13|6', LAST]) {
    const flat = Object.assign(createRecordingRenderer(meta.view), { theme });
    shownIn('2d', prepared).render(flat);
    expect(flat.calls.length, prepared).toBeLessThan(700);
    const { drawCalls, triangles } = new RecordingRenderer3D({ ...meta.view, theme }).record(shownIn('3d', prepared)).stats();
    expect(drawCalls).toBeLessThanOrEqual(60);
    expect(triangles).toBeLessThan(120_000);
  }
  expect(contrast(DROP, EMPTY)).toBeGreaterThan(3);
  expect(contrast(INK, EMPTY)).toBeGreaterThan(7);
});

it('says what to do in words that a device can say', () => {
  expect(spokenFaults(voice.start)).toEqual([]);
  for (const line of [FULL, 'abcdefabcdef|0000||0', 'g...........|0000|0|3', 'h...........|0000|0|3|1', 'abcdefabcdef|0000||0|1', '.bc..bc..bc.|1000|0|3', '.b...b...b..|1010|02|3']) for (let helper = 0; helper < 4; helper++) for (const end of [null, 'won', 'lost'] as const) {
    expect(spokenFaults(taskOf(read(line, LEVELS.moyen)!, helper, end))).toEqual([]);
  }
});

it('says of the wind what is seen: it rests, it blows over things, or where nothing is left', () => {
  const told = (line: string) => { const { fr, en } = taskOf(read(line, LEVELS.moyen)!, 0, null); return [fr[1], en[1]]; };
  const EMPTY = ['Le vent souffle là où tout est rentré.', 'The wind blows where everything is already in.'];
  expect(told('.bc..bc..bc.|1000||3')).toEqual(['Le vent se repose. Choisis ce que tu veux.', 'The wind is resting. Choose what you like.']);
  expect(told('.bc..bc..bc.|1000|0|3')).toEqual(EMPTY);
  expect(told('.b...b...b..|1010|02|3')).toEqual(EMPTY);
  for (const wind of ['1', '01', '12']) expect(told(`.bc..bc..bc.|1000|${wind}|3`)).toEqual(['Un nuage tremble. Regarde ce qui est dessous.', 'A cloud shakes. Look at what is under it.']);
  // Two clouds that change places are told first.
  expect(told('.bc..bc..bc.|1000|0|3|1')).toEqual(['Deux nuages vont changer de place.', 'Two clouds will change places.']);
});

it('tells of the clouds that change places, and of a blanket only what is left to do', () => {
  const told = (line: string) => taskOf(read(line, LEVELS.moyen)!, 0, null);
  expect(told('abcdefabcdef|0210|3|0|1').fr[1]).toBe('Un nuage tremble, et deux vont changer de place.');
  expect(told('abcdefabcdef|0210|3|0|1').en[1]).toBe('A cloud shakes, and two will change places.');
  expect(told('abc.efabc.ef|0210|3|0').fr[1]).not.toContain('place');
  expect(told('h...........|0000|0|3').fr[1]).toBe('La couverture est pliée. Rentre ce qui est sous le nuage.');
  expect(told('g...........|0000|0|3').fr[1]).toContain('deux tours');
});

it('teaches with three gestures that work', () => {
  expect(checkTutorial(module)).toEqual([]);
});
