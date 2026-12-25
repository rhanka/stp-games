import { it } from 'vitest';
import { placeHero, type Input, type State } from '../../platform';
import { explore } from '../../platform/robot';
import { momentOf, nearby, STRETCHES, written } from './testWays';
import { createToy, feelOf, stepToy } from './toy';
const feel = feelOf('calme');
it.each(STRETCHES.filter((_, i) => i % 3 === 2))('calme $id $part', ({ id, part, level, lamp, next }) => {
  const from = createToy(level, 'calme', 1, 0);
  const { x, y } = level.marks[lamp] ?? level.start;
  placeHero(from, x, y); from.lamp = lamp; if (lamp >= 0) from.taken[lamp] = true;
  const report = explore(level, { feel, from, first: true, step: nearby(level, (where, state: State, input: Input) => { stepToy(where, state, input, 'calme', feel); state.own[0] = 0; state.won ||= state.taken[next]; }), key: momentOf(level) });
  console.log('PACE calme', id, part, Math.round(x), report.won, (report.steps / 60).toFixed(1), report.states, written(report.run).slice(0, 200));
}, 120_000);
