import { expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { LEVELS, type Level, type LevelName, NONE, PARTS, ROWS, type Sky, levelOf, play, read, rowOf, skyOf, startSky, urgent, workOf, written } from './rules';

type Who = (sky: Sky, level: Level, random: () => number) => number;
const places = ({ things }: Sky) => things.flatMap((thing, place) => (thing === NONE ? [] : [place]));
const any = (from: readonly number[], random: () => number) => from[Math.floor(random() * from.length)];
/** A small child who takes what pleases; one who looks at the cloud that shakes; one who counts. */
const WHO: Readonly<Record<string, Who>> = {
  chance: (sky, _, random) => any(places(sky), random),
  wind: (sky, _, random) => {
    const under = places(sky).filter((place) => sky.wind.includes(rowOf(place)));
    return any(under.length > 0 ? under : places(sky), random);
  },
  careful: (sky, level) => places(sky).find((place) => rowOf(place) === urgent(sky, level))!,
};

function round(seed: number, level: Level, who: Who) {
  const random = createRandom(seed);
  let sky = startSky(random, level);
  for (;;) {
    const turn = play(sky, who(sky, level, random), level);
    if (turn.end) return { won: turn.end === 'won', turns: turn.sky.turns };
    sky = turn.sky;
  }
}
const share = (name: LevelName, who: string, rounds = 1500, part = 0, again = 0) => Array.from({ length: rounds }, (_, seed) => round(seed + 1, levelOf(name, part, again), WHO[who])).filter(({ won }) => won).length / rounds;

/** Looks at every play: whether one of them wins this shower. The things of a row are worth the same. */
function canWin(sky: Sky, level: Level, known = new Map<string, boolean>()): boolean {
  const key = [sky.turns, [0, 1, 2, 3].map((row) => workOf(sky, row)).join(''), sky.clouds.join(''), sky.wind.join(''), sky.swap].join(':');
  const found = known.get(key);
  if (found !== undefined) return found;
  const wins = [0, 1, 2, 3].some((row) => {
    const place = sky.things.findIndex((thing, at) => thing !== NONE && rowOf(at) === row);
    if (place < 0) return false;
    const turn = play(sky, place, level);
    return turn.end ? turn.end === 'won' : canWin(turn.sky, level, known);
  });
  known.set(key, wins);
  return wins;
}

it('can always be won, at each level and in each shower of the day, by who helps the row that shines', () => {
  const lost: string[] = [];
  for (const name of ['facile', 'moyen', 'difficile'] as const) for (let part = 0; part < PARTS; part++) {
    const level = levelOf(name, part, 0);
    for (let seed = 1; seed <= 300; seed++) if (!canWin(startSky(createRandom(seed), level), level)) lost.push(`${name} ${part} ${seed}`);
    expect(share(name, 'careful', 300, part), `${name} ${part}`).toBe(1);
  }
  expect(lost).toEqual([]);
  // The solver does find the showers that nobody can win: startSky leaves them out.
  const hard = levelOf('difficile', 2, 0);
  expect(Array.from({ length: 100 }, (_, seed) => skyOf(seed + 1, hard)).some((sky) => !canWin(sky, hard))).toBe(true);
});

it('always finds a shower: after enough tries, one that can be won at every level, however often it is played again', () => {
  for (const name of ['facile', 'moyen', 'difficile'] as const) for (let part = 0; part < PARTS; part++) for (let again = 0; again <= 9; again++) {
    const level = levelOf(name, part, again);
    const sure = startSky(createRandom(1), level, 0);
    expect(canWin(sure, level), `${name} ${part} ${again}`).toBe(true);
    let sky = sure;
    for (let end: string | null = null; end !== 'won';) {
      const turn = play(sky, WHO.careful(sky, level, Math.random), level);
      expect(turn.end, `${name} ${part} ${again}`).not.toBe('lost');
      ({ sky, end } = turn);
    }
    // The last numbers go round to the first ones.
    for (const random of [() => 0, () => 0.999_999]) expect(canWin(startSky(random, level), level)).toBe(true);
  }
});

it('is won two times in three by who takes anything, at the easy level, and always by who looks at the wind', () => {
  expect(share('facile', 'chance')).toBeGreaterThan(0.6);
  expect(share('facile', 'chance')).toBeLessThan(0.73);
  expect(share('facile', 'wind')).toBeGreaterThan(0.99);
});

it('asks for more at each level', () => {
  expect(share('moyen', 'chance')).toBeLessThan(0.4);
  expect(share('moyen', 'wind')).toBeGreaterThan(0.72);
  expect(share('difficile', 'chance')).toBeLessThan(0.2);
  expect(share('difficile', 'wind')).toBeLessThan(0.7);
});

it('is a little harder in each shower of a day, and kinder each time that one is played again', () => {
  for (const name of ['facile', 'moyen', 'difficile'] as const) {
    for (let part = 0; part < PARTS; part++) {
      const [first, second, third] = [0, 1, 2].map((again) => share(name, 'wind', 500, part, again));
      expect(second, `${name} ${part}`).toBeGreaterThanOrEqual(first);
      expect(third).toBeGreaterThan(0.84);
    }
    // Played for the third time, by who takes anything.
    if (name !== 'difficile') expect(share(name, 'chance', 500, 1, 2)).toBeGreaterThan(0.8);
  }
  expect(share('facile', 'wind', 500, 2)).toBeLessThan(share('facile', 'wind', 500, 0));
});

it('changes the places of two clouds, told one turn before, and never of one that rains', () => {
  const level = levelOf('facile', 2, 0);
  expect(play(read('abcdefabcdef|0201|3|0|0', level)!, 4, level, () => 0.99).sky.clouds).toEqual([2, 0, 0, 2]);
  const full = play(read('.bcd.f.bc.ef|3201|0|4|0', level)!, 1, level, () => 0.99);
  expect([full.sky.clouds, full.swap, full.rained]).toEqual([[4, 2, 0, 1], -1, [0]]);
});

it('starts with twelve things, and a blanket in as many rows as the level says', () => {
  for (const level of Object.values(LEVELS)) for (let seed = 1; seed < 40; seed++) {
    const { things, clouds, wind } = startSky(createRandom(seed), level);
    expect(things).toHaveLength(12);
    expect(things).not.toContain(NONE);
    expect(things.filter((thing) => thing === 'g')).toHaveLength(level.blankets);
    expect(new Set(things.flatMap((thing, place) => (thing === 'g' ? [place % ROWS] : []))).size).toBe(level.blankets);
    expect([...clouds].sort()).toEqual([...level.drops]);
    expect(wind.length).toBeLessThanOrEqual(level.gust > 0 ? 2 : 1);
  }
});

const level = LEVELS.moyen;
const never = () => 0.99;

it('brings one thing in, then fills the cloud that shakes', () => {
  const sky = read('abcdefabcdef|0100|1|0', level)!;
  const { sky: next, end, rained } = play(sky, 4, level, never);
  expect(next.things.join('')).toBe('abcd.fabcdef');
  expect(next.clouds).toEqual([0, 2, 0, 0]);
  expect([end, rained]).toEqual([null, []]);
});

it('folds a blanket before it comes in', () => {
  const first = play(read('g...........|0000||0', level)!, 0, level, never);
  expect([first.sky.things[0], first.end]).toEqual(['h', null]);
  expect(workOf(first.sky, 0)).toBe(1);
  expect(play(first.sky, 0, level, never).end).toBe('won');
});

it('ends when it rains on something, and goes on when the row is empty', () => {
  const lost = play(read('ab..a.......|4000|0|5', level)!, 1, level, never);
  expect([lost.end, lost.rained]).toEqual(['lost', [0]]);
  const saved = play(read('ab..........|4000|0|5', level)!, 0, level, never);
  expect([saved.end, saved.rained, saved.sky.clouds[0]]).toEqual([null, [0], 5]);
  expect(saved.sky.wind).not.toContain(0);
});

it('is won with the last thing, before the wind', () => {
  expect(play(read('.a..........|0400|1|5', level)!, 1, level, never).end).toBe('won');
});

it('reads what it has written, and nothing else', () => {
  for (let seed = 1; seed < 30; seed++) {
    const sky = startSky(createRandom(seed), level);
    expect(read(written(sky), level)).toEqual(sky);
  }
  for (const line of ['', 'abc', '............|0000||3', 'abcdefabcdef|0900|1|0', 'abcdefabcdef|5000||0', 'abcdefabcdef|0000|7|0', 'zbcdefabcdef|0000|1|0']) expect(read(line, level), line).toBeNull();
});
