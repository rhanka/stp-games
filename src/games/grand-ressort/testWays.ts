/** For the tests alone: ways through a level, how they are written, and how they are searched. */
import { copyState, type Input, type Level, type Mover, placeHero, placeMover, readLevel, type State, TILE, tileAt } from '../../platform';
import { explore, replay, type Report, type Run } from '../../platform/robot';
import { LEVELS } from './levels';
import { createToy, feelOf, type Pace, stepToy, type ToyLevel, windersOf } from './toy';
import { isWagon } from './train';

/** Beside the moment that the robot counts by itself, where trains pass: the one between two of them. */
const HEADWAY = 360;
const momentOf = (level: Level) => {
  const tracks = (level.movers ?? []).filter((one) => isWagon(one) && one.track && one.round).map((one) => [one.x - 2, one.x + Math.max(...one.path!.map(([x]) => x)) + 5]);
  // On a drum, the one between two of its pins.
  const drums = (level.movers ?? []).filter(({ dome }) => dome).map(({ x, w, every }) => ({ left: x - 3, right: x + w + 3, between: (every * 60) / level.movers!.filter((one) => one.turn && one.every === every).length }));
  // Of a machine: where it is, and how far it still goes.
  const machines = windersOf(level).map(({ x, runs }) => ({ x, runs, every: Math.max(...level.movers!.filter((one) => one.runs === runs).map((one) => one.every)) * 60 }));
  const { hush, closing } = level as ToyLevel;
  return ({ hero, steps, own }: State) => {
    const drum = drums.find(({ left, right }) => hero.x > left && hero.x < right);
    return (tracks.some(([left, right]) => hero.x > left && hero.x < right) ? Math.floor((steps % HEADWAY) / 30) : drum ? Math.floor((steps % drum.between) / 15) : '')
      + machines.filter(({ x }) => Math.abs(hero.x - x) < 25).map(({ runs, every }) => `m${Math.floor((own[runs] % every) / 40)},${Math.ceil(own[runs + 2] / 120)}`).join()
      + (hush?.shown.some(([x]) => Math.abs(hero.x - x) < 24) ? `h${Math.floor((steps % Math.round(hush.every * 60)) / 40)}` : '') + (closing && hero.x > closing.x - 4 ? `c${Math.floor(own[closing.runs] / 60)}` : '');
  };
};

/** Columns and steps of one piece of a level, and the tiles around it where a mover can still count. */
const [PART, WHILE, NEAR] = [16, 30, 8];
type Play = (level: Level, state: State, input: Input) => void;
/** One step of a level with the movers that are near the hero then, and no other: the same step, much sooner. The numbers of the movers are those of the whole level. */
export function nearby(level: Level, play: Play): (state: State, input: Input) => void {
  const pieces = new Map<number, { readonly level: Level; readonly ids: readonly number[] }>();
  const box = [0, 0, 0, 0, 0, 0];
  const comes = (one: Mover, part: number, time: number) => {
    for (let step = time * WHILE - 1; step <= (time + 1) * WHILE + 1; step += 8) {
      placeMover(one, step, box);
      if (one.runs !== undefined ? Math.abs(one.x - part * PART) < 40 : box[0] + box[2] > part * PART - NEAR && box[0] < (part + 1) * PART + NEAR && box[1] > -NEAR) return true;
    }
    return false;
  };
  return (state, input) => {
    const [part, time] = [Math.floor(state.hero.x / PART), Math.floor(state.steps / WHILE)];
    const key = time * 100 + part;
    let piece = pieces.get(key);
    if (!piece) {
      const ids = level.movers!.flatMap((one, i) => (comes(one, part, time) ? [i] : []));
      pieces.set(key, (piece = { ids, level: { ...level, movers: ids.map((i) => level.movers![i]) } }));
    }
    const { ids } = piece;
    const all = [state.hero, ...state.things];
    for (const one of all) if (one.rider >= 0) one.rider = ids.indexOf(one.rider);
    play(piece.level, state, input);
    for (const one of all) if (one.rider >= 0) one.rider = ids[one.rider];
  };
}

/** `r6 rj26 n14`: to the right for 6 steps, a jump to the right that is held for 26, nothing for 14. */
export function written(run: Run): string {
  const all: [string, number][] = [];
  for (const [{ x, jump, down }, count] of run) {
    const word = (x > 0 ? 'r' : x < 0 ? 'l' : 'n') + (jump ? 'j' : '') + (down ? 'd' : '');
    if (all.at(-1)?.[0] === word) all.at(-1)![1] += count;
    else all.push([word, count]);
  }
  return all.map((one) => one.join('')).join(' ');
}
export const readWay = (text: string): Run => text.split(' ').map((one) => {
  const [, way, jump, down, count] = /^([rln])(j?)(d?)(\d+)$/.exec(one)!;
  const input: Input = { x: way === 'r' ? 1 : way === 'l' ? -1 : 0, ...(jump && { jump: true }), ...(down && { down: true }) };
  return [input, Number(count)] as const;
});

/** A whole way by the true rules of the game: the quickest one from each lamp to the next, the toy going on with the spring and the speed that it has. */
export function wayOf(level: Level, pace: Pace, from: State): Run {
  const feel = feelOf(pace);
  const moment = momentOf(level);
  const run: (readonly [Input, number])[] = [];
  const lit = ({ taken }: State) => level.marks.reduce((sum, { name }, i) => sum + (name === 'lamp' && taken[i] ? 1 : 0), 0);
  for (let state = from, legs = 0; legs <= level.marks.length; legs++) {
    let out = false;
    const before = lit(state);
    const play: Play = (where, now, input) => { stepToy(where, now, input, pace, feel); out = now.won; now.won ||= lit(now) > before; };
    const real = (now: State, input: Input) => play(level, now, input);
    // Nothing is held: the spring counts among what makes two moments different.
    const leg = explore(level, { feel, from: state, step: nearby(level, play), key: (now) => `${Math.floor(now.own[0] * 2.99)},${moment(now)}`, first: true });
    if (!leg.won) throw new Error(`${level.id}, ${pace}: no way after lamp ${before}`);
    run.push(...leg.run);
    state = replay(level, leg.run, { from: state, step: real });
    if (!state.won) throw new Error(`${level.id}, ${pace}: the way after lamp ${before} is none on the whole level`);
    if (out) return run;
    state.won = false;
  }
  return run;
}

const feel = feelOf('normal');
/** Everywhere in a level, from its start, with a spring that stays as it is. `wins`: the way that it found, played again on the level as it is, comes to the end. */
export function searchAll(level: Level, wound: number): { readonly report: Report; readonly wins: boolean } {
  const from = createToy(level, 'normal', 1, wound);
  const hold: Play = (where, state, input) => { stepToy(where, state, input, 'normal', feel); state.own[0] = wound; };
  const report = explore(level, { feel, from, step: nearby(level, hold), key: momentOf(level) });
  return { report, wins: replay(level, report.run, { from: copyState(from), step: (state, input) => hold(level, state, input) }).won };
}

/** What tells two states of the toy apart, beside the place. */
export const boxKey = (level: Level) => { const moment = momentOf(level); return (now: State) => `${Math.floor(now.own[0] * 2.99)},${moment(now)}`; };
const lampsOf = (level: Level): number[] => level.marks.flatMap(({ name }, i) => (name === 'lamp' ? [i] : []));
/** From each lamp to the next one: the pieces of a level that can be searched one by one. */
export const STRETCHES = LEVELS.flatMap((data) => {
  const level = readLevel(data);
  const lamps = [-1, ...lampsOf(level)];
  return lamps.map((lamp, i) => ({ id: data.id, part: i + 1, level, lamp, next: lamps[i + 1] ?? level.marks.findIndex(({ name }) => name === 'exit') }));
});
const isFloor = (level: Level, x: number, y: number) => (tileAt(level, x, y - 1) & TILE.solid) !== 0 && [0, 1].every((up) => !(tileAt(level, x, y + up) & (TILE.solid | TILE.danger)));
/** The places where one stands at the start of a piece: the columns of the floor on both sides of the lamp, three at most, and none beyond a scarab. */
export function placesOf({ level, lamp }: (typeof STRETCHES)[number]): readonly (readonly [x: number, y: number])[] {
  const { x, y } = level.marks[lamp] ?? level.start;
  const [column, row] = [Math.floor(x), Math.round(y)];
  const places: (readonly [number, number])[] = [[x, y]];
  for (const side of [-1, 1]) for (let i = 1; i <= 3 && isFloor(level, column + side * i, row) && !(level.things ?? []).some((thing) => Math.abs(thing.x - x - side * i) < 1.5 && Math.abs(thing.y - y) < 2); i++) places.push([x + side * i, y]);
  return places;
}
const standing = (level: Level, lamp: number, [x, y]: readonly [number, number]): State => {
  const state = createToy(level, 'normal', 1, 0);
  placeHero(state, x, y);
  state.lamp = lamp;
  if (lamp >= 0) state.taken[lamp] = true;
  return state;
};
const empty: Play = (where, state, input) => { stepToy(where, state, input, 'normal', feel); state.own[0] = 0; };
/** From a place beside the lamp, with an empty spring: does one walk to it without a fall? */
export function walksBack({ level, lamp }: (typeof STRETCHES)[number], place: readonly [number, number]): boolean {
  const state = standing(level, lamp, place);
  const { x } = level.marks[lamp] ?? level.start;
  for (let n = 0; n < 240 && (n < 5 || Math.abs(state.hero.x - x) > 0.3); n++) empty(level, state, { x: n < 5 ? 0 : state.hero.x < x ? 1 : -1 });
  return Math.abs(state.hero.x - x) <= 0.3 && state.falls + state.down === 0 && state.hero.ground;
}
/** From a lamp to the next one with an empty spring, from a moment on. The way that is found, played again on the level as it is, does it come there? */
export function reaches({ level, lamp, next }: (typeof STRETCHES)[number], steps: number, pace: Pace = 'normal'): boolean {
  const { x, y } = level.marks[lamp] ?? level.start;
  const from = standing(level, lamp, [x, y]);
  from.steps = steps;
  const feel = feelOf(pace);
  const play: Play = (where, state, input) => { stepToy(where, state, input, pace, feel); state.own[0] = 0; state.won ||= state.taken[next]; };
  const report = explore(level, { feel, from, step: nearby(level, play), key: momentOf(level), first: true });
  return report.won && replay(level, report.run, { from, step: (state, input) => play(level, state, input) }).won;
}
/** Everywhere between two lamps. Whoever goes back beyond the first one is where the piece before has looked. `wins`: the way that it found, played again on the level as it is, gets out. */
export function search({ level, lamp, next }: (typeof STRETCHES)[number], wound: number): { readonly far: boolean; readonly report: Report; readonly wins: boolean } {
  const from = createToy(level, 'normal', 1, wound);
  const { x, y } = level.marks[lamp] ?? level.start;
  placeHero(from, x, y);
  from.lamp = lamp;
  if (lamp >= 0) from.taken[lamp] = true;
  let far = false;
  const play: Play = (where, state, input) => {
    stepToy(where, state, input, 'normal', feel);
    state.own[0] = wound;
    if (state.taken[next]) far = true;
    state.won ||= state.taken[next] || state.hero.x < x - 8;
  };
  const report = explore(level, { feel, from, step: nearby(level, play), key: momentOf(level) });
  return { report, far, wins: replay(level, report.run, { from, step: (state, input) => play(level, state, input) }).won };
}
