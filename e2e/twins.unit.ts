// A small game that is only a list of pixels: a sprite that the gestures move, and another one that moves by itself.
import { expect, test } from 'vitest';
import type { Pixels } from './pixels';
import { expectAnswer } from './twins';

const SIZE = 60;
interface Fault {
  /** The game does nothing of the gestures. */
  deaf?: boolean;
  /** The status changes, and the picture never does. */
  frozen?: boolean;
  /** A gesture clears the whole canvas. */
  clears?: boolean;
  /** Each round is another one. */
  chance?: boolean;
  /** Only this gesture, counted from 1, has an effect. */
  only?: number;
  /** The round is over at this gesture, counted from 1, and another one begins by itself. */
  again?: number;
}

function game({ deaf = false, frozen = false, clears = false, chance = false, only, again }: Fault, moving: boolean) {
  let rounds = 0;
  let first = 0;
  let frames = 0;
  let given = 0;
  let hero = 0;
  const said: string[] = [];
  const look = async (): Promise<Pixels> => {
    const data = new Uint8Array(SIZE * SIZE * 3);
    const square = (x: number, y: number) => { for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) data.fill(255, ((y + j) * SIZE + x + i) * 3, ((y + j) * SIZE + x + i) * 3 + 3); };
    if (!(clears && given > 0)) {
      square(10 + (frozen ? 0 : hero % 3) * 10, 10);
      square(10 + (moving && !frozen ? (frames + (chance ? rounds * 9 : 0)) % 30 : 0), 40);
    }
    return { width: SIZE, height: SIZE, channels: 3, data };
  };
  return {
    said,
    twin: {
      start: async () => { first = rounds++; frames = given = hero = 0; },
      pass: async (count: number) => void (frames += count),
      gesture: async () => {
        given++;
        said.push(`gesture ${given}`); // the status
        if (given === again) { rounds++; hero++; }
        if (!deaf && (only === undefined || only === given)) hero++;
      },
      look,
      rounds: async () => rounds - first,
    },
  };
}
const answer = (fault: Fault = {}, moving = true) => expectAnswer(game(fault, moving).twin).then(() => 'answers', (error: Error) => error.message);

test.each([true, false])('a game that answers passes, whether it moves by itself or not: %s', async (moving) => {
  // The fifth gesture and the last one come after the first comparison.
  for (const only of [undefined, 1, 4, 5, 12]) expect(await answer({ only }, moving), String(only)).toBe('answers');
});

test('a movement of the game alone never passes for an answer', async () => {
  for (const moving of [true, false]) expect(await answer({ deaf: true }, moving)).toBe('The canvas shows the same after 12 different gestures as without any');
});

test('a canvas that is frozen fails, although the status changes', async () => {
  const { said, twin } = game({ frozen: true }, true);
  await expect(expectAnswer(twin)).rejects.toThrow('the same after 12 different gestures');
  expect(said).toHaveLength(12);
});

test('a canvas that a gesture clears fails, although all its pixels changed', async () => {
  for (const moving of [true, false]) expect(await answer({ clears: true }, moving)).toBe('The canvas is blank after 4 gestures');
});

test('another round that begins by itself is no answer, although its picture differs', async () => {
  for (const again of [1, 4, 5, 12]) expect(await answer({ deaf: true, again }), String(again)).toContain('Another round began');
});

test('two rounds that differ by themselves are told, and prove nothing', async () => {
  expect(await answer({ chance: true, deaf: true })).toContain('Two rounds of the same seed are not the same');
});
