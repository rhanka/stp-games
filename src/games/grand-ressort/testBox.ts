/** Long searches through the music box, one piece or one gear after the other: shared between two test files that run at the same time. */
import { describe, expect, it } from 'vitest';
import { type Input, placeHero, readLevel, type State } from '../../platform';
import { explore, replay } from '../../platform/robot';
import { music } from './music';
import { boxKey, nearby } from './testWays';
import { createToy, feelOf, type Pace, stepToy } from './toy';

const level = readLevel(music);
const lamps = [-1, ...level.marks.flatMap(({ name }, i) => (name === 'lamp' ? [i] : []))];
const exit = level.marks.findIndex(({ name }) => name === 'exit');
/** From a lamp to a mark, by the true rules, on a way that is played again on the whole level. */
function comes(lamp: number, mark: number, pace: Pace, wound: number): boolean {
  const feel = feelOf(pace);
  const from = createToy(level, pace, 1, wound);
  const { x, y } = level.marks[lamp] ?? level.start;
  placeHero(from, x, y);
  from.lamp = lamp;
  if (lamp >= 0) from.taken[lamp] = true;
  const play = (where: typeof level, state: State, input: Input) => { stepToy(where, state, input, pace, feel); state.won ||= state.taken[mark]; };
  const way = explore(level, { feel, from, first: true, step: nearby(level, play), key: boxKey(level) });
  return way.won && replay(level, way.run, { from, step: (state, input) => play(level, state, input) }).won;
}
const ALL = ['calme', 'normal', 'vif'] as const;
const PIECES = ALL.flatMap((pace) => lamps.map((lamp, i) => ({ pace, part: i + 1, lamp, next: lamps[i + 1] ?? exit })));
const GEARS = level.marks.flatMap(({ name, x, y }, mark) => (name === 'piece' ? ALL.map((pace) => ({ pace, mark, x, y, lamp: lamps.findLast((one) => one < 0 || level.marks[one].x <= x)! })) : []));

export const proveBox = (odd: 0 | 1): void => void describe.runIf(process.env.WHOLE)('the music box', () => {
  it.each(PIECES.filter((_, i) => i % 2 === odd))('piece $part leads to the next lamp from an empty spring at the pace $pace', ({ pace, lamp, next }) => expect(comes(lamp, next, pace, 0)).toBe(true), 60_000);
  it.each(GEARS.filter((_, i) => i % 2 === odd))('the gear at $x, $y is within reach of the lamp before it at the pace $pace', ({ pace, mark, lamp }) => expect(comes(lamp, mark, pace, 1)).toBe(true), 60_000);
});
