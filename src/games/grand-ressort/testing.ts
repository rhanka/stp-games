/** For the tests only: a short sum of whole rounds, to see at once that a change of the engine changed nothing here. */
import { readLevel, type State } from '../../platform';
import { explore, replay } from '../../platform/robot';
import { LEVELS } from './levels';
import { createToy, feelOf, stepToy } from './toy';

/** FNV-1a over the text. */
const sumOf = (text: string, from = 0x811c9dc5): number => { let sum = from; for (let i = 0; i < text.length; i++) sum = Math.imul(sum ^ text.charCodeAt(i), 0x01000193) >>> 0; return sum; };

/** The way that the robot finds through a level at the usual pace, and every state on it, among them all that a kept round is written from. */
export function roundOf(id: string): string {
  const level = readLevel(LEVELS.find((data) => data.id === id)!);
  const feel = feelOf('normal');
  const from = createToy(level, 'normal', 1);
  const { run } = explore(level, { feel, from, step: (state, input) => stepToy(level, state, input, 'normal', feel), key: ({ own: [wound] }) => Math.floor(wound * 2.99), first: true });
  let [sum, steps] = [sumOf(JSON.stringify(run)), 0];
  replay(level, run, { from, step: (state: State, input) => { stepToy(level, state, input, 'normal', feel); sum = sumOf(JSON.stringify(state), sum); steps++; } });
  return `${steps} steps, ${sum.toString(16)}`;
}
