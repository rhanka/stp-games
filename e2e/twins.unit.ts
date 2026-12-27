// A small game that is only a list of pixels: a sprite that the gestures move, and another one that moves by itself.
import type { Page } from '@playwright/test';
import { afterEach, expect, test, vi } from 'vitest';
import { FluidMeter, STEPS } from '../src/gl3d/fluidMeter';
import type { Store } from '../src/gl3d/quality';
import { SCALED_STEPS } from '../src/gl3d/scaled';
import { createImageStore } from '../src/shell/image';
import { Driver } from './driver';
import type { Pixels } from './pixels';
import { expectAnswer, holdTime, keptBySlow, TURNS } from './twins';

afterEach(() => vi.unstubAllGlobals());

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
      gesture: async (advance: () => Promise<void>) => {
        given++;
        said.push(`gesture ${given}`); // the status
        if (given === again) { rounds++; hero++; }
        if (!deaf && (only === undefined || only === given)) hero++;
        if (given === undone) hero--;
        await advance();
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

test('a tap that chooses is an answer, although the next one lets the choice go', async () => {
  // At the first level of dernier-pion, in 3D: the peg in the middle, then an empty hole. All the rest does nothing.
  for (const only of [1, 4, 7, 10]) expect(await answer({ only, undone: only + 1 }, false), String(only)).toBe('answers');
});

test('no comparison has two taps of the phone, nor a gesture and its opposite', () => {
  const page = { locator: () => null, getByRole: () => null };
  const labels = new Driver(page as unknown as Page, 'phone', 'any')['inputs'].map(({ label }) => label);
  expect(labels).toHaveLength(TURNS.reduce((sum, turn) => sum + turn, 0));
  const opposites: Record<string, string> = { left: 'right', right: 'left', up: 'down', down: 'up' };
  const oppositeOf = (label: string) => label.replace(/^tap (\d+)/, (_, x: string) => `tap ${100 - Number(x)}`).replace(/^swipe (\w+)/, (_, way: string) => `swipe ${opposites[way]}`);
  expect(labels.filter((label) => label !== oppositeOf(label) && labels.includes(oppositeOf(label)))).toHaveLength(10);
  let from = 0;
  for (const turn of TURNS) {
    const together = labels.slice(from, from += turn);
    expect(together.filter((label) => label.startsWith('tap')).length, together.join(', ')).toBeLessThanOrEqual(1);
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

test('a game that answers to the first gesture is not played any further', async () => {
  const { twin } = game({}, true);
  const [start, look, pass] = [vi.fn(twin.start), vi.fn(twin.look), vi.fn(twin.pass)];
  await expectAnswer({ ...twin, start, look, pass });
  expect([start, look].map(({ mock }) => mock.calls.length)).toEqual([2, 4]);
  expect(pass.mock.calls.reduce((sum, [count]) => sum + count, 0)).toBeLessThan(30);
});

test('a canvas that a gesture clears fails, although all its pixels changed', async () => {
  for (const moving of [true, false]) expect(await answer({ clears: true }, moving)).toBe('The canvas is blank after gesture 1');
});

test('another round that begins by itself is no answer, although its picture differs', async () => {
  for (const again of [1, 4, 5, 12]) expect(await answer({ deaf: true, again }), String(again)).toContain('Another round began');
});

test('two rounds that differ by themselves are told, and prove nothing', async () => {
  expect(await answer({ chance: true, deaf: true })).toContain('Two rounds of the same seed are not the same');
});

test('the speed of the device is held with the time of the round', () => {
  let real = 1000;
  let frames: ((now: number) => void)[] = [];
  const turn = () => {
    real += 250; // a slow runner
    const due = frames;
    frames = [];
    for (const run of due) run(real);
  };
  vi.stubGlobal('window', { requestAnimationFrame: (run: (now: number) => void) => frames.push(run) });
  vi.stubGlobal('localStorage', { clear: () => {}, setItem: () => {} });
  vi.stubGlobal('performance', { now: () => real });
  vi.stubGlobal('crypto', { getRandomValues: (array: Uint32Array) => array });
  holdTime({ frame: 100, kept: {} });
  real = 2000;
  expect(performance.now()).toBe(2000); // no round yet

  crypto.getRandomValues(new Uint32Array(1));
  const told: number[] = [];
  const measured: number[] = [];
  window.requestAnimationFrame(function look(now) {
    told.push(now);
    measured.push(performance.now());
    window.requestAnimationFrame(look);
  });
  for (let i = 0; i < 20; i++) turn();
  expect(new Set(told)).toEqual(new Set([2000]));
  expect(measured.at(-1)! - measured[0]).toBeLessThan(1);
  void window.stpTime!.pass(3, 0);
  for (let i = 0; i < 20; i++) turn();
  // The game goes on, and the device seems as quick as before.
  expect(told.at(-1)).toBe(2300);
  expect(measured.at(-1)! - measured[0]).toBeLessThan(1);
  // A wait for the end of a share of the frame ends.
  const until = performance.now() + 12;
  let readings = 0;
  while (performance.now() < until) readings++;
  expect(readings).toBeGreaterThan(1000);
});

test.each([['of fast action', STEPS], ['whose camera goes forward', SCALED_STEPS]])('a game %s has its lightest picture from the first frame, and keeps it', (_, steps) => {
  const kept = new Map(Object.entries(keptBySlow('ski')));
  const store = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
  const meter = new FluidMeter('ski', undefined, store as Store, steps);
  meter.image = createImageStore('ski', () => store as unknown as Storage).choice.value;
  expect(meter.image).toBe('fluide');
  meter.begin();
  // The held clock tells almost nothing of each frame.
  for (let i = 0; i < 200; i++) {
    expect(meter.level).toBe('plain');
    expect(meter.add(0.002)).toBe(false);
  }
});
