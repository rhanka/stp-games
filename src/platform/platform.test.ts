import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { copyState, createCamera, createClock, createState, FEEL, type Input, type LevelData, type Mover, placeHero, readLevel, type State, step, stepCamera, TILE, tileAt } from './index';
import { wave } from './maths';
import { explore, replay } from './robot';

const flat = (extra: Partial<LevelData> = {}, rows = ['                              ', '                              ', '                              ', '                              ', '                              ', ' A                          Z ', '##############################']) => readLevel({ id: 'flat', rows, ...extra });
/** Runs some steps; `told` gathers the events. */
function play(level: ReturnType<typeof readLevel>, state: State, input: Input, count: number, each?: (state: State) => void) {
  const told: string[] = [];
  for (let i = 0; i < count; i++) { step(level, state, input); told.push(...state.events.map(({ type, name }) => (name ? `${type} ${name}` : type))); each?.(state); }
  return told;
}
const at = (level: ReturnType<typeof readLevel>, x: number, y: number) => { const state = createState(level); placeHero(state, x, y); play(level, state, { x: 0 }, 2); return state; };

describe('a package apart', () => {
  it('imports nothing from elsewhere, and does not draw, store nor throw dice of its own', () => {
    for (const name of readdirSync(import.meta.dirname).filter((one) => !one.endsWith('.test.ts'))) {
      const code = readFileSync(`${import.meta.dirname}/${name}`, 'utf8').replace(/\/\*[^]*?\*\/|\/\/.*/g, '');
      for (const [, from] of code.matchAll(/from '([^']+)'/g)) expect(from, name).toMatch(/^\.\/[a-z]+$/);
      expect(code, name).not.toMatch(/Math\.(random|sin|cos|tan|atan|pow|exp|log)|localStorage|document\.|window\.|Date\.|performance|stp-games/);
    }
  });

  it('says everything that is wrong with a level at once', () => {
    expect(() => readLevel({ id: 'bad', rows: ['A?', 'A'], things: [{ kind: 'x', x: 0, y: 0 }], movers: [{ x: 0, y: 0, w: 1, h: 1, every: 0 }] })).toThrow(/"\?" stands.*row 2 has 1.*2 starts.*no exit.*no kind "x".*mover 1/);
  });

  it('refuses a drum whose floor is wider than its dome', () => {
    const drum = (dome: number) => () => flat({ movers: [{ x: 4, y: 1, w: 8, h: 1, every: 6, dome }] });
    expect(drum(3.9)).toThrow('mover 1 is wider than its dome');
    expect(drum(4)).not.toThrow();
  });

  it('has a sine of its own, near the true one', () => {
    for (let turns = -1; turns < 2; turns += 0.01) expect(Math.abs(wave(turns) - Math.sin(turns * Math.PI * 2))).toBeLessThan(0.002);
  });
});

describe('time', () => {
  it('gives the same run at 30, 60 and 90 pictures a second', () => {
    const level = flat({ movers: [{ x: 8, y: 1, w: 3, h: 0.4, every: 4, path: [[0, 3]] }], kinds: { ball: { w: 0.8, h: 0.8, speed: 3, bounce: 0.6 } }, throwers: [{ kind: 'ball', x: 25, y: 5, side: -1, every: 1.7 }] });
    const ends = [30, 60, 90, 144].map((pace) => {
      const state = createState(level);
      // The thumb changes at the same steps, whatever the pictures.
      const clock = createClock(() => { if (state.steps < 600) step(level, state, { x: state.steps % 200 < 150 ? 1 : -1, jump: state.steps % 70 < 20 }); });
      for (let i = 0; i < pace * 10.5; i++) clock.advance(1 / pace);
      return JSON.stringify(state);
    });
    expect(JSON.parse(ends[0]).steps).toBe(600);
    expect(new Set(ends).size).toBe(1);
  });

  it('drops a long gap instead of jumping', () => {
    let steps = 0;
    createClock(() => steps++).advance(20);
    expect(steps).toBe(6);
  });

  it('copies a state so that both go on alike, and apart', () => {
    const level = flat({ kinds: { ball: { w: 0.8, h: 0.8, speed: 3, climbs: 0.5 } }, things: [{ kind: 'ball', x: 20, y: 2 }] });
    const one = createState(level);
    play(level, one, { x: 1 }, 40);
    const two = copyState(one);
    play(level, one, { x: 1, jump: true }, 50);
    expect(two.steps).toBe(40);
    play(level, two, { x: 1, jump: true }, 50);
    expect(two).toEqual(one);
  });
});

describe('a jump', () => {
  const peakOf = (held: number) => { const level = flat(); const state = at(level, 5, 1); let peak = 0; const see = ({ hero }: State) => { peak = Math.max(peak, hero.y - 1); }; play(level, state, { x: 0, jump: true }, held, see); play(level, state, { x: 0 }, 90, see); return peak; };

  it('is as high as the press is long, up to the height that was asked', () => {
    const peaks = [1, 4, 8, 14, 40].map(peakOf);
    for (let i = 1; i < peaks.length; i++) expect(peaks[i]).toBeGreaterThan(peaks[i - 1]);
    expect(peaks[4]).toBeCloseTo(FEEL.jump, 1);
    expect(peaks[0]).toBeLessThan(FEEL.jump * 0.45);
  });

  it('is accepted just after the edge, and not later', () => {
    const level = flat({}, ['            ', '            ', '            ', '            ', '            ', ' A          ', '####       Z']);
    const jumps = (after: number) => {
      const state = at(level, 3, 1);
      while (state.hero.ground) step(level, state, { x: 1 });
      play(level, state, { x: 1 }, after - 1);
      return play(level, state, { x: 1, jump: true }, 1).includes('jump');
    };
    for (let after = 1; after <= FEEL.late; after++) expect(jumps(after), `${after}`).toBe(true);
    expect(jumps(FEEL.late + 2)).toBe(false);
  });

  it('is kept when it is asked just before the ground, and only once', () => {
    const level = flat();
    const jumps = (before: number) => {
      const fallen = at(level, 5, 1);
      placeHero(fallen, 5, 3);
      let count = 0;
      const free = copyState(fallen);
      while (!free.hero.ground) { step(level, free, { x: 0 }); count++; }
      play(level, fallen, { x: 0 }, count - before);
      return play(level, fallen, { x: 0, jump: true }, before + 80).filter((one) => one === 'jump').length;
    };
    for (let before = 1; before < FEEL.early; before++) expect(jumps(before), `${before}`).toBe(1);
    expect(jumps(FEEL.early + 4)).toBe(0);
  });

  it('passes a corner over the head, and stops under a ceiling', () => {
    const level = flat({}, ['            ', '     ####   ', '            ', '            ', ' A         Z', '############']);
    const over = (x: number) => { const state = at(level, x, 1); let peak = 0; play(level, state, { x: 0, jump: true }, 40, ({ hero }) => { peak = Math.max(peak, hero.y); }); return peak; };
    expect(over(4.85)).toBeGreaterThan(3.5);
    expect(over(6.5)).toBeCloseTo(4 - FEEL.h, 5);
  });
});

describe('the ground', () => {
  it('stops at a wall, and never goes into it', () => {
    const level = flat({}, ['          ', '      #   ', ' A    #  Z', '##########']);
    const state = at(level, 2, 1);
    play(level, state, { x: 1 }, 90);
    expect(state.hero.x).toBeCloseTo(6 - FEEL.w / 2, 6);
  });

  it('lets a ledge be crossed from below, stood on, and left downwards', () => {
    const level = flat({}, ['          ', '          ', '          ', '          ', '   ====   ', '          ', ' A       Z', '##########']);
    const state = at(level, 5, 1);
    play(level, state, { x: 0, jump: true }, 60);
    expect(state.hero).toMatchObject({ y: 4, ground: true });
    play(level, state, { x: 0 }, 2);
    play(level, state, { x: 0, down: true, jump: true }, 60);
    expect(state.hero).toMatchObject({ y: 1, ground: true });
  });

  it('follows a slope up and down without leaving it, at full speed', () => {
    const level = flat({}, ['                    ', '                    ', '                    ', '       /##\\         ', '      /####\\        ', ' A   /######\\      Z', '####################']);
    const state = at(level, 2, 1);
    let highest = 0;
    play(level, state, { x: 1 }, 118, ({ hero, steps }) => {
      if (hero.x < 18) expect(hero.ground, `${steps}: ${hero.x} ${hero.y}`).toBe(true);
      highest = Math.max(highest, hero.y);
      const ground = 1 + Math.max(0, Math.min(3, hero.x - 5, 13 - hero.x));
      expect(hero.y, `${hero.x}`).toBeCloseTo(ground, 5);
    });
    expect(highest).toBe(4);
    play(level, state, { x: -1 }, 60, ({ hero }) => expect(hero.ground, `${hero.x}`).toBe(true));
  });

  it('carries on a belt, and gives its speed to a jump', () => {
    const level = flat({}, ['            ', '            ', '            ', '            ', ' A         Z', '#>>>>>>>>>##']);
    const state = at(level, 2, 1);
    const from = state.hero.x;
    play(level, state, { x: 0 }, 60);
    expect(state.hero.x - from).toBeCloseTo(3, 1);
    play(level, state, { x: 0, jump: true }, 2);
    expect(state.hero.vx).toBeGreaterThan(2);
  });

  it('throws from a spring, higher with a wound hero', () => {
    const level = flat({}, [...Array<string>(12).fill('          '), ' A       Z', '####S#####']);
    const high = (spring: number) => { const state = at(level, 2.5, 1); placeHero(state, 4.5, 2); state.hero.spring = spring; let peak = 0; expect(play(level, state, { x: 0 }, 70, ({ hero }) => { peak = Math.max(peak, hero.y - 1); })).toContain('spring'); return peak; };
    expect(high(1)).toBeCloseTo(FEEL.spring, 1);
    expect(high(1.5)).toBeCloseTo(FEEL.spring * 1.5, 1);
  });
});

describe('what moves', () => {
  it('leaves on the floor what it carried, when it goes down into it', () => {
    // It passes just over the floor, then dives inside, and comes up from there.
    const rows = [...Array<string>(6).fill(' '.repeat(20)), ' A                 Z', '#'.repeat(20), '#'.repeat(20)];
    const level = readLevel({ id: 'dive', rows, movers: [{ x: 4, y: 1.62, w: 3, h: 0.4, every: 6, path: [[4, 0], [8, -4]], round: true }] });
    for (let wait = 0; wait < 360; wait += 5) for (const x of [5, 8, 11]) {
      const state = createState(level);
      play(level, state, { x: 0 }, wait);
      placeHero(state, x, 2.1);
      play(level, state, { x: 0 }, 400, ({ hero }) => expect(hero.y).toBeGreaterThanOrEqual(2 - 1e-6));
      expect(state.falls).toBe(0);
    }
  });

  it('puts whoever it leaves at the edge of a floor over that floor, and not over the hole', () => {
    const rows = [...Array<string>(6).fill(' '.repeat(20)), ' A                 Z', '#####     ##########', '#####     ##########'];
    const level = readLevel({ id: 'edge', rows, movers: [{ x: 5, y: 1.62, w: 3, h: 0.4, every: 6, path: [[4.8, 0], [7, -4]], round: true }] });
    for (let share = -0.3; share < 3.3; share += 0.05) {
      const state = createState(level);
      placeHero(state, 5 + share, 2.02);
      play(level, state, { x: 0 }, 300);
      // Fallen into the hole, it is back at the start; else it stands on one side or the other.
      if (state.falls === 0) expect(tileAt(level, Math.floor(state.hero.x), 1) & TILE.solid, `from ${share.toFixed(2)}`).toBeTruthy();
    }
  });

  it('carries what stands on it, up, down, aside and round', () => {
    for (const way of <Pick<Mover, 'path' | 'round' | 'turn'>[]>[{ path: [[0, 4]] as const }, { path: [[6, 0]] as const }, { path: [[4, 2], [0, 4]] as const, round: true }, { turn: 3 }, { turn: -3 }]) {
      const level = flat({ movers: [{ x: 10, y: 4, w: 3, h: 0.4, every: 5, ...way }] }, [...Array<string>(12).fill('                    '), ' A                 Z', '####################']);
      const state = createState(level);
      play(level, state, { x: 0 }, 1);
      placeHero(state, way.turn ? 10 + way.turn : 11.5, way.turn ? 4.5 : 4.7);
      play(level, state, { x: 0 }, 20);
      expect(state.hero.rider, JSON.stringify(way)).toBe(0);
      play(level, state, { x: 0 }, 600, ({ hero }) => { expect(hero.rider, JSON.stringify(way)).toBe(0); expect(hero.ground).toBe(true); });
      expect(state.falls).toBe(0);
    }
  });

  it('keeps the feet on a gangway that leans', () => {
    const level = flat({ movers: [{ x: 6, y: 3, w: 10, h: 0.4, every: 6, lean: 0.3 }] });
    const state = createState(level);
    placeHero(state, 8, 5);
    play(level, state, { x: 0 }, 40);
    const heights = new Set<number>();
    for (const x of [1, -1]) play(level, state, { x: x * 0.5 }, 80, ({ hero }) => { expect(hero.rider, `${hero.x}`).toBe(0); heights.add(Math.round(hero.y * 4)); });
    expect(heights.size).toBeGreaterThan(3);
  });

  it('pushes with a solid one, crushes under a piston, and comes back at the last lamp', () => {
    const level = flat({ movers: [{ x: 9, y: 3, w: 2, h: 3, every: 2, solid: true, path: [[0, -2]], strike: [0.5, 0.05, 0.2] }] }, ['               ', '               ', '               ', '               ', ' A   L        Z', '###############']);
    const state = at(level, 5, 1);
    expect(play(level, state, { x: 0 }, 1)).toEqual([]);
    expect(state.lamp).toBe(0);
    placeHero(state, 10, 1);
    const told = play(level, state, { x: 0 }, 125);
    expect(told).toContain('down crushed');
    expect(told).toContain('back');
    expect(state.hero.x).toBe(5.5);
    expect(state.falls).toBe(1);
  });

  it('throws who stands on a box that opens, and leaves alone who comes later', () => {
    const level = flat({ movers: [{ x: 9, y: 0.5, w: 2, h: 1, every: 2, solid: true, throws: true, path: [[0, 2]], strike: [0.5, 0.1, 0.2] }] }, [...Array<string>(12).fill('                    '), ' A                 Z', '####################']);
    const state = createState(level);
    placeHero(state, 10, 1.6);
    let peak = 0;
    expect(play(level, state, { x: 0 }, 110, ({ hero }) => { peak = Math.max(peak, hero.y); })).toContain('spring');
    expect(peak).toBeGreaterThan(3 + FEEL.spring * 0.8);
  });

  it('gives a rope to hold, that swings, is climbed, and is left with its speed', () => {
    const level = flat({ ropes: [{ x: 10, y: 9, length: 6, swing: 0.12, every: 3 }] }, [...Array<string>(9).fill('                    '), ' A                 Z', '####################']);
    const state = createState(level);
    placeHero(state, 10, 3);
    expect(play(level, state, { x: 0 }, 3)).toContain('hold');
    const xs: number[] = [];
    play(level, state, { x: 0 }, 180, ({ hero }) => void xs.push(hero.x));
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(5);
    const { along } = state.hero;
    play(level, state, { x: 0, up: true }, 30);
    expect(state.hero.along).toBeLessThan(along - 1);
    while (state.hero.vx < 5) step(level, state, { x: 0 });
    play(level, state, { x: 1, jump: true }, 1);
    expect(state.hero.mode).toBe('free');
    expect(state.hero.vx).toBeGreaterThan(6);
  });

  it('pushes with the wind of the level or of the game, and lifts', () => {
    const level = flat({ winds: [{ x: 10, y: 0, w: 6, h: 9, push: 4 }, { x: 20, y: 0, w: 4, h: 9, lift: 80 }] });
    const state = at(level, 12, 1);
    play(level, state, { x: 0 }, 30);
    expect(state.hero.x).toBeGreaterThan(12.8);
    placeHero(state, 4, 1);
    play(level, state, { x: 0, push: -3 }, 30);
    expect(state.hero.x).toBeLessThan(3.5);
    placeHero(state, 22, 1);
    play(level, state, { x: 0 }, 30);
    expect(state.hero.y).toBeGreaterThan(2);
  });
});

describe('ladders and edges', () => {
  const rows = ['            ', '            ', '   H####    ', '   H        ', '   H        ', '   H        ', ' A H       Z', '############'];
  it('climbs a ladder, stands on its top, and goes down again', () => {
    const level = flat({}, rows);
    const state = at(level, 3.5, 1);
    play(level, state, { x: 0, up: true }, 90);
    expect(state.hero).toMatchObject({ y: 6, mode: 'free', ground: true });
    play(level, state, { x: 0 }, 20);
    expect(state.hero.y).toBe(6);
    play(level, state, { x: 0, down: true }, 90);
    expect(state.hero).toMatchObject({ y: 1, mode: 'free', ground: true });
  });

  it('lets go when the ladder is closed, by the game or by the time', () => {
    const level = flat({ gates: [{ x: 3, y: 1, w: 1, h: 9 }] }, rows);
    const state = at(level, 3.5, 1);
    play(level, state, { x: 0, up: true }, 30);
    expect(state.hero.mode).toBe('ladder');
    state.shut[0] = true;
    play(level, state, { x: 0, up: true }, 40);
    expect(state.hero).toMatchObject({ y: 1, mode: 'free' });
    const timed = flat({ gates: [{ x: 3, y: 1, w: 1, h: 9, every: 2, on: 0.5 }] }, rows);
    const other = at(timed, 3.5, 1);
    play(timed, other, { x: 0, up: true }, 40);
    expect(other.hero.mode).toBe('free');
    play(timed, other, { x: 0, up: true }, 40);
    expect(other.hero.mode).toBe('ladder');
  });

  it('holds an edge when the hero can, and climbs over it', () => {
    const level = flat({}, ['            ', '            ', '            ', '     #######', '     #######', '     #######', ' A   ######Z', '############']);
    for (const hangs of [true, false]) {
      const feel = { ...FEEL, hangs };
      const state = createState(level, feel);
      placeHero(state, 4, 4.6);
      for (let i = 0; i < 30; i++) step(level, state, { x: 1 }, feel);
      expect(state.hero.mode).toBe(hangs ? 'hang' : 'free');
      if (!hangs) continue;
      for (let i = 0; i < 30; i++) step(level, state, { x: 0, up: true }, feel);
      expect(state.hero).toMatchObject({ mode: 'free', y: 5, ground: true });
      expect(state.hero.x).toBeGreaterThan(5);
    }
  });
});

describe('what lives and rolls', () => {
  const kinds = { mouse: { w: 0.8, h: 0.7, speed: 2, careful: true, top: 'ends' }, drum: { w: 0.9, h: 0.9, speed: 4, rolls: true }, ball: { w: 0.8, h: 0.8, speed: 2, bounce: 0.8, top: 'lifts' }, crate: { w: 0.8, h: 0.8, speed: 4, climbs: 1 } } as const;
  it('turns back at an edge when it is careful, falls from floor to floor when it rolls', () => {
    const level = flat({ kinds, things: [{ kind: 'mouse', x: 4, y: 7 }, { kind: 'drum', x: 4, y: 7 }] }, ['                ', '                ', '                ', '  ######        ', '                ', '                ', '     \\          ', '     #\\         ', 'A    ##\\       Z', '################']);
    const state = createState(level);
    const [mouse, drum] = state.things;
    play(level, state, { x: 0 }, 400);
    expect(mouse.y).toBe(7);
    expect(drum.y).toBeCloseTo(1, 5);
  });

  it('goes down a ladder when the dice say so', () => {
    const level = flat({ kinds, things: [{ kind: 'crate', x: 3, y: 5 }] }, ['            ', '            ', '            ', ' #####H#####', '      H     ', '      H     ', 'A     H    Z', '############']);
    const state = createState(level);
    const [crate] = state.things;
    play(level, state, { x: 0 }, 130);
    expect(crate.y).toBeLessThan(2);
  });

  it('is thrown on time, ends under the feet or gives a jump, and hurts from the side', () => {
    const level = flat({ kinds, throwers: [{ kind: 'drum', x: 28, y: 3, side: -1, every: 1 }] });
    const state = createState(level);
    expect(play(level, state, { x: 0 }, 185).filter((one) => one === 'thrown drum')).toHaveLength(3);
    for (const [kind, rest] of [['mouse', 0], ['ball', 1]] as const) {
      const here = flat({ kinds, things: [{ kind, x: 10, y: 1 }] });
      const one = createState(here);
      placeHero(one, 10.3, 3.2);
      expect(play(here, one, { x: 0 }, 22)).toContain(`hop ${kind}`);
      expect(one.things).toHaveLength(rest);
      expect(one.falls).toBe(0);
      const two = createState(here);
      placeHero(two, 11.5, 1);
      expect(play(here, two, { x: 0 }, 40)).toContain('down thing');
    }
  });
});

it('drowns in the water that comes up, and starts again over it', () => {
  const level = flat({ water: { from: -1, to: 9, speed: 2, below: 5 } });
  const state = createState(level);
  expect(play(level, state, { x: 0 }, 90)).toContain('down water');
  play(level, state, { x: 0 }, 50);
  expect(state.water).toBeLessThan(0.5);
  expect(state.hero.y).toBe(1);
});

it('looks ahead of a run, stays in the level, and does not follow a jump on the spot', () => {
  const level = flat({}, [...Array<string>(20).fill(' '.repeat(80)), ` A${' '.repeat(77)}Z`, '#'.repeat(80)]);
  const state = at(level, 20, 1);
  const camera = createCamera(state);
  const sight = { w: 20, h: 12 };
  const run = (input: Input, count: number) => play(level, state, input, count, (one) => stepCamera(camera, level, one, sight));
  run({ x: 0 }, 200);
  const rest = { ...camera };
  run({ x: 0, jump: true }, 40);
  expect(Math.abs(camera.y - rest.y)).toBeLessThan(0.05);
  run({ x: 1 }, 100);
  expect(camera.x).toBeGreaterThan(state.hero.x + 1);
  run({ x: 1 }, 500);
  expect(camera.x).toBeLessThanOrEqual(70.001);
});

describe('the robot', () => {
  const rows = ['                              ', '                              ', '            *                 ', '           ===       #        ', '      ##             #        ', ' A    ##   ^^   L        *  Z ', '##########################  ##'];
  it('finds the way of a level, that plays again to the same end, and sees every piece', () => {
    const level = flat({}, rows);
    const report = explore(level);
    expect(report).toMatchObject({ won: true, cut: false, locked: [] });
    expect(report.reached.every(Boolean)).toBe(true);
    const end = replay(level, report.run);
    expect(end.won).toBe(true);
    expect(end.steps).toBe(report.steps);
    expect(end.falls).toBe(0);
  });

  it('finds a pit without a way out, and a piece out of reach', () => {
    const level = flat({}, ['                    ', '                 *  ', '                    ', '                    ', '                    ', '                    ', ' A                Z ', '#######   ##########', '#######   ##########', '#######   ##########', '#######   ##########', '#######   ##########', '####################']);
    const report = explore(level);
    expect(report.won).toBe(true);
    expect(report.locked.length).toBeGreaterThan(0);
    for (const { x, y } of report.locked) expect([y, x > 7 && x < 10]).toEqual([1, true]);
    expect(report.reached).toEqual([false, true]);
  });

  it('waits for a lift, takes a ladder, and gives up where nothing leads', () => {
    const lift = readLevel({ id: 'lift', rows: ['                ', '                ', '                ', '         ####  Z', '         #######', '         #######', '         #######', ' A       #######', '#####    #######'], movers: [{ x: 5, y: 0.5, w: 3, h: 0.5, every: 6, path: [[0, 4.5]] }] });
    expect(explore(lift, { first: true }).won).toBe(true);
    const ladder = (letter: string) => readLevel({ id: 'ladder', rows: ['          ', '          ', `     ${letter}   Z`, `     ${letter}####`, `     ${letter}####`, `     ${letter}####`, `     ${letter}####`, ` A   ${letter}####`, '##########'] });
    expect(explore(ladder('H')).won).toBe(true);
    expect(explore(ladder(' ')).won).toBe(false);
  });
});
