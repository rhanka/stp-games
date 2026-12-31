import { expect, it } from 'vitest';
import { ressortR2 } from '../../core/ressortProgress';
import { advance, createTestContext } from '../../core/testing';
import { type LevelData, placeHero, readLevel } from '../../platform';
import { explore, type Run } from '../../platform/robot';
import module from './index';
import { piecesOf, readBest, readRound, writeBest, writeRound } from './kept';
import './later';
import { LEVELS } from './levels';
import { music } from './music';
import { LAST as LATE } from './part';
import { boxKey, nearby } from './testWays';
import { createToy, feelOf, stepToy } from './toy';

const context = (more: object = {}, options: Record<string, string> = { niveau: 'etabli', vue: '2d' }) => ({ ...createTestContext({ meta: module.meta, options }), ...more });
const start = (more: object = {}, options?: Record<string, string>) => module.create(context(more, options));
type Game = ReturnType<typeof start>;
/** Plays a way of the robot with the keys, up to the end of the round. */
function follow(game: Game, run: Run): void {
  const now = { right: false, left: false, up: false, down: false };
  for (const [input, count] of run) {
    for (const [action, is] of [['right', input.x > 0], ['left', input.x < 0], ['up', !!input.jump], ['down', !!input.down]] as const) if (now[action] !== is) { now[action] = is; press(game, action, is ? 'down' : 'up'); }
    for (let i = 0; i < count; i++) game.update(1 / 60);
  }
  advance(game, 2);
}
const press = (game: Game, action: 'right' | 'left' | 'up' | 'down', phase: 'down' | 'up') => game.input({ type: 'action', action, phase });

it('takes a round up again at its last lamp, with its gears, its spring and its time', () => {
  const game = start();
  expect(game.saves!.value).toBe('');
  press(game, 'right', 'down');
  for (let i = 0; i < 900 && !/^1 etabli normal \d/.test(game.saves!.value); i++) { if (i % 70 === 30) press(game, 'up', 'down'); if (i % 70 === 55) press(game, 'up', 'up'); game.update(1 / 60); }
  const text = game.saves!.value;
  const kept = readRound(text, LEVELS, readLevel)!;
  expect(kept.lamp).toBeGreaterThanOrEqual(0);
  const again = start({ prepared: text });
  expect(again.saves!.value).toBe(text);
  expect(again.written!.value).toBe(true);
  expect(again.chapter!.value.count).toBe(`${kept.taken.filter((is, i) => is && readLevel(LEVELS[0]).marks[i].name === 'piece').length}/30`);
  advance(again, 0.5);
  expect(again.outcome.value).toBeNull();
});

it('still reads the rounds and the records of the first version, with its two levels', () => {
  const [bench, clock] = LEVELS.map(readLevel);
  expect([bench, clock].map(({ marks }) => marks.length)).toEqual([40, 31]);
  expect(readRound('1 etabli normal 4 86 254 0 0 1001110000000000000000000000000000000000', LEVELS, readLevel)).toMatchObject({ place: 0, lamp: 4 });
  expect(readBest('{"version":1,"best":{"etabli/normal":[1500,18],"horloge/calme":[1300,24]}}')).toEqual({ 'etabli/normal': [1500, 18], 'horloge/calme': [1300, 24] });
});

it('starts a new round, and says so, when the kept one is damaged', () => {
  const level = readLevel(LEVELS[0]);
  const lamp = level.marks.findIndex(({ name }) => name === 'lamp');
  const taken = level.marks.map((_, i) => i === lamp);
  const good = writeRound('etabli', { pace: 'vif', lamp, wound: 0.5, steps: 600, before: 0, got: 0, taken });
  expect(readRound(good, LEVELS, readLevel)).toMatchObject({ place: 0, lamp, wound: 0.5, steps: 600 });
  const bad = [good.slice(0, 30), good + '1', good.replace('etabli', 'ailleurs'), good.replace(' 50 ', ' 500 '), good.replace(` ${lamp} `, ' 900 '), good.replace(` ${lamp} `, ` ${lamp + 1} `), '{"a":1}', '[]', good.replace(/^1/, '2'), good.replace('vif', 'constructor')];
  for (const prepared of bad) {
    expect(readRound(prepared, LEVELS, readLevel), prepared).toBeNull();
    const game = start({ prepared });
    expect(game.written!.value, prepared).toBe(false);
    expect(game.status.value).toMatch(/illisible|cannot be read/);
    expect(game.saves!.value).toBe('');
    // Until the first press.
    advance(game, 4);
    expect(game.written!.value).toBe(false);
    press(game, 'right', 'down');
    expect(game.written!.value).toBe(true);
  }
});

const ROW = [...LEVELS, music];
const LAST = ROW[ROW.length - 1];
const gearsOf = (data: LevelData) => piecesOf(readLevel(data));
/** A round left at the last lamp of a level, at the calm pace, and the way from there to the end: searched once for all the tests. */
const leftIn = (data: LevelData) => {
  const pace = 'calme';
  const [level, feel] = [readLevel(data), feelOf(pace)];
  const lamp = level.marks.reduce((last, { name, x }, i) => (name === 'lamp' && (last < 0 || x > level.marks[last].x) ? i : last), -1);
  const taken = level.marks.map((_, i) => i === lamp);
  const text = writeRound(data.id, { pace, lamp, wound: 0.5, steps: 600, before: 900, got: 7, taken });
  let way: Run | null = null;
  return {
    text,
    way: () => {
      if (way) return way;
      const from = createToy(level, pace);
      placeHero(from, level.marks[lamp].x, level.marks[lamp].y);
      Object.assign(from, { lamp, steps: 600, taken: [...taken], own: [0.5, ...from.own.slice(1)] });
      const { run, won } = explore(level, { feel, from, step: nearby(level, (where, state, input) => stepToy(where, state, input, pace, feel)), key: boxKey(level), first: true });
      expect(won).toBe(true);
      return (way = run);
    },
  };
};
const left = leftIn(LAST);

it('takes a round of the second level up again and brings it to its end', () => {
  const clock = LEVELS[1];
  const own = leftIn(clock);
  const game = start({ prepared: own.text }, { niveau: clock.id, allure: 'calme', vue: '2d' });
  expect(game.written!.value).toBe(true);
  follow(game, own.way());
  expect(game.outcome.value?.result).toBe('won');
  expect(Object.keys(readBest(game.progress!.value))).toEqual(['horloge/calme']);
});

it('goes on at the pace of the round, and counts the gears of the row that is played now', () => {
  expect(readRound(left.text, ROW, readLevel)).toMatchObject({ place: ROW.length - 1, pace: 'calme', got: 7 });
  for (const [niveau, all, before] of [['tout', ROW.reduce((sum, data) => sum + gearsOf(data), 0), 7], [LAST.id, gearsOf(LAST), 0]] as const) {
    const game = start({ prepared: left.text }, { niveau, allure: 'vif', vue: '2d' });
    follow(game, left.way());
    const gears = Number(game.chapter!.value.count.split('/')[0]);
    expect(game.outcome.value?.message).toContain(`${gears + before} engrenages sur ${all}`);
    expect(Object.keys(readBest(game.progress!.value))).toEqual([`${LAST.id}/calme`]);
  }
});

it('says the records on the page of the game', () => {
  expect(module.kept!('')).toBe('');
  expect(module.kept!('{')).toBe('');
  expect(module.kept!(writeBest({ 'etabli/normal': [1500, 12], 'etabli/vif': [1200, 9] }))).toBe('Tes records : L’établi en 20 s et 12 engrenages.');
});

it('caps a stored gear count only in the displayed record', () => {
  const raw = writeBest({ 'etabli/normal': [1200, 255] });
  for (const progress of [raw, ressortR2(raw)!]) {
    expect(readBest(progress)).toEqual({ 'etabli/normal': [1200, 255] });
    expect(module.kept!(progress)).toBe('Tes records : L’établi en 20 s et 30 engrenages.');
  }
});

it('keeps the best time and the most gears of each level at each pace, and forgets what cannot be read', () => {
  expect(readBest(writeBest({ 'etabli/normal': [1500, 12] }))).toEqual({ 'etabli/normal': [1500, 12] });
  for (const text of ['', undefined, '{', '[1]', 'null', '{"version":2,"best":{"etabli/normal":[1,1]}}', '{"version":1,"best":{"etabli/normal":[0,1],"x":[1,1],"horloge/vif":["a",1],"horloge/calme":[1],"etabli/lent":[1,1],"etabli/calme":[900,99999],"grenier/calme":[1,1],"etabli/vif/x":[1,1]}}']) expect(readBest(text)).toEqual({});
  const play = (progress: string) => {
    const game = start({ progress, prepared: left.text }, { niveau: LAST.id, allure: 'calme', vue: '2d' });
    follow(game, left.way());
    expect(game.outcome.value?.result).toBe('won');
    return game;
  };
  const first = play('');
  const [steps, gears] = readBest(first.progress!.value)[`${LAST.id}/calme`];
  expect(steps).toBeGreaterThan(600);
  expect(first.outcome.value!.message).not.toMatch(/meilleur|best/i);
  const second = play(first.progress!.value);
  expect(second.progress!.value).toBe(first.progress!.value);
  expect(second.outcome.value!.message).toMatch(/meilleur|best/i);
  expect(readBest(play(writeBest({ [`${LAST.id}/calme`]: [steps + 60, gears + 3] })).progress!.value)).toEqual({ [`${LAST.id}/calme`]: [steps, gears + 3] });
});

it('tells the name and the gears of the last level before its file is there as they are in it', () => {
  expect(LATE).toEqual({ id: music.id, gears: gearsOf(music) });
});
