// A small game that is only a list of pixels: a sprite that the gestures move, and another one that moves by itself.
import type { Page } from '@playwright/test';
import { expect, test } from 'vitest';
import { Driver } from './driver';
import type { Pixels } from './pixels';
import { expectAnswer, TURNS } from './twins';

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
  /** This gesture, counted from 1, undoes what `only` has done. */
  undone?: number;
  /** The round is over at this gesture, counted from 1, and another one begins by itself. */
  again?: number;
}

function game({ deaf = false, frozen = false, clears = false, chance = false, only, undone, again }: Fault, moving: boolean) {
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
      square(10 + (frozen ? 0 : hero % 4) * 10, 10);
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
        if (given === undone) hero--;
      },
      look,
      rounds: async () => rounds - first,
    },
  };
}
const answer = (fault: Fault = {}, moving = true) => expectAnswer(game(fault, moving).twin).then(() => 'answers', (error: Error) => error.message);

test.each([true, false])('a game that answers passes, whether it moves by itself or not: %s', async (moving) => {
  // The first and the last gesture of some comparisons.
  for (const only of [undefined, 1, 3, 4, 9, 10, 12]) expect(await answer({ only }, moving), String(only)).toBe('answers');
});

test('a gesture that a later one undoes is an answer all the same', async () => {
  // At the station of Poudre d’escampette, in 2D: the arrow before the name of the run, then the one after it. All the rest falls beside the buttons.
  expect(await answer({ only: 8, undone: 11 }, false)).toBe('answers');
});

test('no comparison has a gesture of the phone and its opposite', () => {
  const page = { locator: () => null, getByRole: () => null };
  const labels = new Driver(page as unknown as Page, 'phone', 'any')['inputs'].map(({ label }) => label);
  expect(labels).toHaveLength(TURNS.reduce((sum, turn) => sum + turn, 0));
  const opposites: Record<string, string> = { left: 'right', right: 'left', up: 'down', down: 'up' };
  const oppositeOf = (label: string) => label.replace(/^tap (\d+)/, (_, x: string) => `tap ${100 - Number(x)}`).replace(/^swipe (\w+)/, (_, way: string) => `swipe ${opposites[way]}`);
  expect(labels.filter((label) => label !== oppositeOf(label) && labels.includes(oppositeOf(label)))).toHaveLength(10);
  let from = 0;
  for (const turn of TURNS) {
    const together = labels.slice(from, from += turn);
    expect(together.filter((label) => label !== oppositeOf(label) && together.includes(oppositeOf(label))), together.join(', ')).toEqual([]);
  }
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
  for (const moving of [true, false]) expect(await answer({ clears: true }, moving)).toBe('The canvas is blank after 3 gestures');
});

test('another round that begins by itself is no answer, although its picture differs', async () => {
  for (const again of [1, 4, 5, 12]) expect(await answer({ deaf: true, again }), String(again)).toContain('Another round began');
});

test('two rounds that differ by themselves are told, and prove nothing', async () => {
  expect(await answer({ chance: true, deaf: true })).toContain('Two rounds of the same seed are not the same');
});
