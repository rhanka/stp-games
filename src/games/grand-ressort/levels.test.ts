import { expect, it } from 'vitest';
import { type Input, type Level, readLevel, type State } from '../../platform';
import { explore, replay, type Run } from '../../platform/robot';
import { LEVELS } from './levels';
import { createToy, feelOf, type Pace, stepToy } from './toy';

const feel = feelOf('normal');
/** Everywhere, with a spring that stays as it is. */
const all = (data: (typeof LEVELS)[number], wound: number) => {
  const level = readLevel(data);
  const from = createToy(level, 'normal', 1, wound);
  const play = (state: State, input: Input) => { stepToy(level, state, input, 'normal', feel); state.own[0] = wound; };
  return { level, from, play, report: explore(level, { feel, from, step: play }) };
};

it.each(LEVELS.map((data) => ({ id: data.id, data })))('$id can be finished with an empty spring, and locks nobody', ({ data }) => {
  const { level, from, play, report } = all(data, 0);
  // A fall costs less than ten seconds: a lamp every 32 tiles at most, that a toy crosses in four seconds with a spring half wound.
  const lamps = [level.start.x, ...level.marks.filter(({ name }) => name === 'lamp' || name === 'exit').map(({ x }) => x)];
  for (let i = 1; i < lamps.length; i++) expect(lamps[i] - lamps[i - 1], `lamp ${i}`).toBeLessThanOrEqual(32);
  console.log(data.id, 'empty:', (report.steps / 60).toFixed(1), 's; states', report.states, 'locked', JSON.stringify(report.locked.slice(0, 8)), 'missed', JSON.stringify(level.marks.filter((_, i) => !report.reached[i])));
  expect(report).toMatchObject({ won: true, cut: false, locked: [] });
  expect(replay(level, report.run, { from, step: play }).won).toBe(true);
}, 120_000);

/** A whole way through a level by its true rules: the quickest one from each lamp to the next, the toy going on with the spring and the speed that it has. */
const wayOf = (level: Level, pace: Pace, from: State): Run => {
  const own = feelOf(pace);
  const run: (readonly [Input, number])[] = [];
  for (let state = from, legs = 0; legs <= level.marks.length; legs++) {
    let out = false;
    const lit = ({ taken }: State) => level.marks.reduce((sum, { name }, i) => sum + (name === 'lamp' && taken[i] ? 1 : 0), 0);
    const before = lit(state);
    const step = (now: State, input: Input) => { stepToy(level, now, input, pace, own); out = now.won; now.won ||= lit(now) > before; };
    // Nothing is held: the spring counts among what makes two moments different.
    const leg = explore(level, { feel: own, from: state, step, key: ({ own: [wound] }) => Math.floor(wound * 2.99), first: true });
    if (!leg.won) return [];
    run.push(...leg.run);
    state = replay(level, leg.run, { from: state, step });
    if (out) return run;
    state.won = false;
  }
  return [];
};

it.each(LEVELS.flatMap((data) => (['calme', 'normal', 'vif'] as const).map((pace) => ({ id: data.id, pace, data }))))('$id is finished at the pace $pace with a spring that runs down and is wound on the way', ({ data, pace }) => {
  const level = readLevel(data);
  const own = feelOf(pace);
  const from = createToy(level, pace, 1);
  const step = (state: State, input: Input) => stepToy(level, state, input, pace, own);
  const run = wayOf(level, pace, from);
  const springs: number[] = [];
  const end = replay(level, run, { from, step: (state, input) => { step(state, input); springs.push(state.own[0]); } });
  expect(end.won).toBe(true);
  // It did run down, and it was wound up again.
  expect(Math.min(...springs)).toBeLessThan(0.95);
  expect(springs.some((wound, i) => i > 0 && wound > springs[i - 1] + 0.05)).toBe(true);
}, 60_000);

it.each(LEVELS.map((data) => ({ id: data.id, data })))('$id gives all its gears to a wound toy', ({ data }) => {
  const { level, report } = all(data, 1);
  console.log(data.id, 'wound:', (report.steps / 60).toFixed(1), 's; states', report.states, 'locked', JSON.stringify(report.locked.slice(0, 8)));
  expect(report).toMatchObject({ won: true, cut: false, locked: [] });
  expect(level.marks.filter((_, i) => !report.reached[i])).toEqual([]);
}, 120_000);
