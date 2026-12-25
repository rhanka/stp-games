/** For the tests only: a short sum of whole rounds of Le grand ressort, to see at once that a change of the engine changed nothing there. */
import { LEVELS } from './levels';
import { keptOf, writeRound } from './kept';
import { createToy, feelOf, type Pace, stepToy, woundOf } from './toy';
import { readLevel, type State } from '../../platform';
import { explore, replay } from '../../platform/robot';

/** FNV-1a over the text. */
const sumOf = (text: string, from = 0x811c9dc5): number => { let sum = from; for (let i = 0; i < text.length; i++) sum = Math.imul(sum ^ text.charCodeAt(i), 0x01000193) >>> 0; return sum; };

export function roundsOf(pace: Pace): Record<string, string> {
  return Object.fromEntries(LEVELS.map((data) => {
    const [level, feel] = [readLevel(data), feelOf(pace)];
    const from = createToy(level, pace, 1);
    const { run } = explore(level, { feel, from, step: (state, input) => stepToy(level, state, input, pace, feel), key: ({ own: [wound] }) => Math.floor(wound * 2.99), first: true });
    let [sum, steps] = [sumOf(JSON.stringify(run)), 0];
    replay(level, run, { from, step: (state: State, input) => {
      stepToy(level, state, input, pace, feel);
      sum = sumOf(JSON.stringify(state), sum);
      if (state.lamp >= 0) sum = sumOf(writeRound(data.id, { lamp: state.lamp, wound: woundOf(state), steps: state.steps, before: 0, got: 0, all: 0, taken: keptOf(level, state) }), sum);
      steps++;
    } });
    return [`${data.id}/${pace}`, `${steps} steps, ${sum.toString(16)}`];
  }));
}
