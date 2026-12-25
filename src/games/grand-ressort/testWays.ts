/** For the tests alone: ways through a level, how they are written, and how they are searched. */
import { copyState, type Input, type Level, type Mover, placeHero, readLevel, type State } from '../../platform';
import { explore, replay, type Run } from '../../platform/robot';
import { LEVELS } from './levels';
import { createToy, feelOf, type Pace, stepToy } from './toy';
import { isWagon } from './train';

/** The times that the robot has to tell apart beside its place: where trains pass, the moment between two of them. */
const HEADWAY = 360;
const momentOf = (level: Level) => {
  const tracks = (level.movers ?? []).filter((one) => isWagon(one) && one.track && one.round).map((one) => [one.x - 2, one.x + Math.max(...one.path!.map(([x]) => x)) + 5]);
  return ({ hero, steps }: State) => (tracks.some(([left, right]) => hero.x > left && hero.x < right) ? Math.floor((steps % HEADWAY) / 30) : '');
};

/** The columns where a mover can be. */
function reachOf({ x, w, path = [], turn = 0 }: Mover): readonly [number, number] {
  const far = [0, ...path.map(([dx]) => dx)];
  return [x + Math.min(...far) - Math.abs(turn), x + Math.max(...far) + Math.abs(turn) + w];
}
/** The level with only what moves near these columns: a search moves nothing for nobody. */
const near = (level: Level, left: number, right: number): Level => ({ ...level, movers: (level.movers ?? []).filter((one) => { const [a, b] = reachOf(one); return b > left - 10 && a < right + 6; }), things: (level.things ?? []).filter(({ x }) => x > left - 20 && x < right + 20) });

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

/** A whole way by the true rules of the game: the quickest one from each lamp to the next. */
export function wayOf(level: Level, pace: Pace, from: State): Run {
  const feel = feelOf(pace);
  const moment = momentOf(level);
  const run: (readonly [Input, number])[] = [];
  const lit = ({ taken }: State) => level.marks.reduce((sum, { name }, i) => sum + (name === 'lamp' && taken[i] ? 1 : 0), 0);
  for (let state = from, legs = 0; legs <= level.marks.length; legs++) {
    let out = false;
    const before = lit(state);
    const stepOf = (where: Level) => (now: State, input: Input) => { stepToy(where, now, input, pace, feel); out = now.won; now.won ||= lit(now) > before; };
    // Only what moves on the way to the next lamp is moved. Who stands on a wagon stays on that one.
    const { x } = state.hero;
    const next = Math.min(...level.marks.filter((mark, i) => (mark.name === 'lamp' || mark.name === 'exit') && !state.taken[i] && mark.x > x).map((mark) => mark.x));
    const part = { ...level, movers: near(level, x, next).movers! };
    const start = copyState(state);
    if (state.hero.rider >= 0) start.hero.rider = part.movers.indexOf(level.movers![state.hero.rider]);
    // Nothing is held: the spring counts among what makes two moments different.
    const leg = explore(part, { feel, from: start, step: stepOf(part), key: (now) => `${Math.floor(now.own[0] * 2.99)},${moment(now)}`, first: true });
    if (!leg.won) throw new Error(`${level.id}, ${pace}: no way after lamp ${before}`);
    run.push(...leg.run);
    state = replay(level, leg.run, { from: state, step: stepOf(level) });
    if (out) return run;
    state.won = false;
  }
  return run;
}

const feel = feelOf('normal');
const lampsOf = (level: Level): number[] => level.marks.flatMap(({ name }, i) => (name === 'lamp' ? [i] : []));
/** From each lamp to the next one: the pieces of a level that can be searched one by one. */
export const STRETCHES = LEVELS.flatMap((data) => {
  const level = readLevel(data);
  const lamps = [-1, ...lampsOf(level)];
  return lamps.map((lamp, i) => ({ id: data.id, part: i + 1, level, lamp, next: lamps[i + 1] ?? level.marks.findIndex(({ name }) => name === 'exit') }));
});

/** Everywhere between two lamps, with a spring that stays as it is. Whoever goes back beyond the first one is where the piece before has looked. */
export const search = ({ level: whole, lamp, next }: (typeof STRETCHES)[number], wound: number) => {
  const level = near(whole, (whole.marks[lamp] ?? whole.start).x, whole.marks[next].x);
  const from = createToy(level, 'normal', 1, wound);
  const { x, y } = level.marks[lamp] ?? level.start;
  placeHero(from, x, y);
  from.lamp = lamp;
  if (lamp >= 0) from.taken[lamp] = true;
  const moment = momentOf(level);
  let far = false;
  const play = (state: State, input: Input) => {
    stepToy(level, state, input, 'normal', feel);
    state.own[0] = wound;
    if (state.taken[next]) far = true;
    state.won ||= state.taken[next] || state.hero.x < x - 8;
  };
  const report = explore(level, { feel, from, step: play, key: moment });
  return { far, report };
};
