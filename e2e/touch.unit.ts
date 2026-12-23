// The shield runs in a browser. Here it meets a small stand-in for the page, where a test chooses what is under the finger.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { playUntilEnd, RoundEnded, touchCanvas, unlessEnded } from './touch';

const BOX = { x: 10, y: 20, width: 300, height: 400 };
const canvas = { localName: 'canvas', textContent: '', getBoundingClientRect: () => BOX };
const link = { localName: 'a', textContent: 'Autres jeux' };
let present = true;
let ended = false;
/** The events that reach the page, after the shield. */
let received: string[] = [];

beforeEach(() => {
  present = true;
  ended = false;
  received = [];
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => setTimeout(run, 0));
  vi.stubGlobal('document', {
    querySelector: (selector: string) => (selector === '.end' ? (ended ? {} : null) : present ? canvas : null),
  });
});
afterEach(() => vi.unstubAllGlobals());

const page = { evaluate: async (run: () => unknown) => run() } as unknown as Parameters<typeof touchCanvas>[0];

function send(type: string, target: object) {
  let stopped = false;
  const event = Object.defineProperties(new Event(type, { cancelable: true }), {
    target: { value: target },
    stopImmediatePropagation: { value: () => { stopped = true; } },
  });
  window.dispatchEvent(event);
  if (!stopped) received.push(`${type} ${(target as typeof link).localName}`);
}
const tapOn = (target: object, clicked = target) => {
  for (const type of ['pointerdown', 'touchstart', 'pointerup', 'touchend']) send(type, target);
  send('click', clicked);
};

test('gives a touch to the canvas, with its place, and leaves the page free afterwards', async () => {
  const touch = vi.fn(async () => tapOn(canvas));
  await touchCanvas(page, touch);
  expect(touch).toHaveBeenCalledWith(BOX);
  expect(received).toHaveLength(5);
  received = [];
  tapOn(link);
  expect(received).toHaveLength(5);
});

test('does not touch at all when the round has ended or the canvas is gone', async () => {
  const touch = vi.fn(async () => {});
  ended = true;
  await expect(touchCanvas(page, touch)).rejects.toThrow(RoundEnded);
  ended = false;
  present = false;
  await expect(touchCanvas(page, touch)).rejects.toThrow('The canvas is not displayed');
  expect(touch).not.toHaveBeenCalled();
});

test('stops a touch when the end screen comes between the look and the finger', async () => {
  await expect(touchCanvas(page, async () => {
    ended = true;
    tapOn(link);
  })).rejects.toThrow(RoundEnded);
  expect(received).toEqual([]);
});

test('stops a touch on anything else, and names it', async () => {
  await expect(touchCanvas(page, async () => tapOn(link))).rejects.toThrow('it fell on a “Autres jeux”, not on the canvas');
  expect(received).toEqual([]);
});

test('counts as given the touch that ends the round, and stops its late click', async () => {
  await touchCanvas(page, async () => {
    ended = true;
    tapOn(canvas, link);
  });
  expect(received).not.toContain('click a');
});

test('removes the shield when the touch itself fails', async () => {
  await expect(touchCanvas(page, async () => { throw new Error('frozen'); })).rejects.toThrow('frozen');
  await vi.waitFor(() => {
    received = [];
    tapOn(link);
    expect(received).toHaveLength(5);
  });
});

test('forgives the end of the round only', async () => {
  await unlessEnded(Promise.reject(new RoundEnded()));
  await expect(unlessEnded(Promise.reject(new Error('other')))).rejects.toThrow('other');
});

test('plays until the end, also when it comes just before a touch', async () => {
  const turns: number[] = [];
  const times = { hasEnded: async () => ended, wait: async () => {}, timeout: 1000, interval: 0 };
  await playUntilEnd(async (turn) => {
    turns.push(turn);
    if (turn < 2) return;
    ended = true;
    throw new RoundEnded();
  }, times);
  expect(turns).toEqual([0, 1, 2]);

  ended = false;
  await expect(playUntilEnd(async () => { throw new Error('The canvas is not displayed'); }, times)).rejects.toThrow('not displayed');
  await expect(playUntilEnd(async () => {}, { ...times, timeout: 0 })).rejects.toThrow('The round did not end in 0 s, after 0 moves');
});
