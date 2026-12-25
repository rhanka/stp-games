// The shield runs in a browser. Here it meets a small stand-in for the page, where a test chooses what is under the finger.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { VIEW_KEYS } from '../src/core/input';
import { GENERIC_KEYS } from './driver';
import { lowerShield, pauseRound, playUntilEnd, raiseShield, RoundEnded, touchCanvas, touchOnly, unlessEnded } from './touch';

const BOX = { x: 10, y: 20, width: 300, height: 400 };
/** In 3D the canvas covers the screen, and the box of the game is a part of it. */
const canvas = { localName: 'canvas', textContent: '', getBoundingClientRect: () => ({ x: 0, y: 0, width: 360, height: 640 }), contains: (other: unknown) => other === canvas };
const board = { getBoundingClientRect: () => BOX };
const arrow = { localName: 'svg', textContent: '' };
const turn = { localName: 'button', textContent: '', getBoundingClientRect: () => ({ x: 40, y: 580, width: 44, height: 44 }), contains: (other: unknown) => other === turn || other === arrow };
const link = { localName: 'a', textContent: 'Autres jeux' };
const pause = { localName: 'button', textContent: 'Pause', getBoundingClientRect: () => ({ x: 280, y: 8, width: 70, height: 48 }), contains: (other: unknown) => other === pause };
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
    querySelector: (selector: string) => {
      if (selector === '.end') return ended ? {} : null;
      return present ? { '.play-bar button': pause, '.stage canvas': canvas, '.stage .board': board, '.turn': turn }[selector] ?? null : null;
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

const page = { evaluate: async (run: (argument: unknown) => unknown, argument: unknown) => run(argument) } as unknown as Parameters<typeof touchCanvas>[0];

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
  await expect(touchCanvas(page, touch)).rejects.toThrow('Not displayed: the canvas');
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

test('never presses a button of the view, which lies over the canvas of a 3D game', async () => {
  for (const target of [turn, arrow]) await expect(touchCanvas(page, async () => tapOn(target))).rejects.toThrow('not on the canvas');
  expect(received).toEqual([]);
  // The only way: to ask for it. The finger can be on its drawing.
  const touch = vi.fn(async () => tapOn(arrow));
  await touchOnly(page, '.turn', 'the button', touch);
  expect(touch).toHaveBeenCalledWith(turn.getBoundingClientRect());
  expect(received).toHaveLength(5);
});

test('has no key of the view among the generic ones', () => {
  expect(GENERIC_KEYS.filter((key) => key in VIEW_KEYS)).toEqual([]);
  expect(Object.keys(VIEW_KEYS)).toContain('KeyV');
});

test('counts as given the touch that ends the round, and stops its late click', async () => {
  await touchCanvas(page, async () => {
    ended = true;
    tapOn(canvas, link);
  });
  expect(received).not.toContain('click a');
});

test('judges each touch by itself when it stays for a whole round', async () => {
  const raise = () => raiseShield({ selector: '.stage canvas', place: '.stage .board' });
  raise();
  tapOn(canvas);
  tapOn(canvas);
  expect(received).toHaveLength(10);
  // A button over the canvas, for one touch only: it is told, and nothing goes through after it, not even in a round that then ends.
  tapOn(turn);
  tapOn(canvas);
  ended = true;
  tapOn(link);
  expect(received).toHaveLength(10);
  expect(await lowerShield()).toEqual({ stopped: 'button “”', during: true, ended: true });

  // The late click of the touch that ends the round is no fault, nor is a whole touch after it.
  ended = false;
  raise();
  tapOn(canvas);
  ended = true;
  tapOn(canvas, link);
  expect(await lowerShield()).toEqual({ stopped: null, during: false, ended: true });
  ended = false;
  raise();
  tapOn(canvas);
  ended = true;
  tapOn(link);
  expect(await lowerShield()).toEqual({ stopped: 'a “Autres jeux”', during: false, ended: true });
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
  const times = { hasEnded: async () => ended, wait: async () => {}, clock: { played: async () => 0, now: () => 0 }, timeout: 1000, interval: 0 };
  await playUntilEnd(async (turn) => {
    turns.push(turn);
    if (turn < 2) return;
    ended = true;
    throw new RoundEnded();
  }, times);
  expect(turns).toEqual([0, 1, 2]);

  ended = false;
  await expect(playUntilEnd(async () => { throw new Error('The canvas is not displayed'); }, times)).rejects.toThrow('not displayed');
  await expect(playUntilEnd(async () => {}, { ...times, timeout: 0 })).rejects.toThrow('No end after 0 s of play, after 0 moves');
});

test('moves that are slow to give do not shorten the round: it has as many of them on any runner', async () => {
  for (const slow of [0, 1000, 4000]) {
    let clock = 0;
    let given = 0;
    const wait = async (milliseconds: number) => void (clock += milliseconds);
    const round = (moves: number) => playUntilEnd(async () => { given++; await wait(slow); }, {
      hasEnded: async () => given >= moves, wait, clock: { played: async () => clock / 1000, now: () => clock }, timeout: 15_000, interval: 300,
    });
    await round(49);
    given = 0;
    await expect(round(Infinity)).rejects.toThrow('No end after 15 s of play, after 50 moves');
  }
});

test('a move that lasts by itself counts: a round that never ends stops in its time, and the message tells the time really shown', async () => {
  let clock = 0;
  const wait = async (milliseconds: number) => void (clock += milliseconds);
  const round = (told: boolean, pace = 1) => {
    clock = 0;
    return playUntilEnd(async () => { await wait(4000 / pace); return told ? 4000 : undefined; }, {
      hasEnded: async () => false, wait, clock: { played: async () => (clock / 1000) * pace, now: () => clock }, timeout: 60_000, interval: 200,
    });
  };
  await expect(round(true)).rejects.toThrow('No end after 60 s of play, after 15 moves');
  expect(clock).toBe(63_000);
  // A browser at half the pace has the same moves.
  await expect(round(true, 0.5)).rejects.toThrow('No end after 60 s of play, after 15 moves');
  // Its time not told, the last limit of the clock ends it: 302 s were shown, not the 14 of the intervals.
  await expect(round(false)).rejects.toThrow('has only shown 302.4 s of play, after 72 moves');
});

test('gives nothing of a swipe whose start was stopped, even when it moves over the canvas', async () => {
  await expect(touchCanvas(page, async () => {
    send('pointerdown', link);
    send('touchstart', link);
    for (const target of [link, canvas]) for (const type of ['pointermove', 'touchmove', 'mousemove']) send(type, target);
    send('pointerup', canvas);
  })).rejects.toThrow('it fell on a “Autres jeux”');
  expect(received).toEqual([]);
});

test('gives the moves of a swipe to the canvas, and judges no touch by a move of the browser', async () => {
  await touchCanvas(page, async () => {
    send('mousemove', link);
    send('pointerdown', canvas);
    send('pointermove', canvas);
    send('pointerup', canvas);
  });
  expect(received).toEqual(['pointerdown canvas', 'pointermove canvas', 'pointerup canvas']);
  await expect(touchCanvas(page, async () => {
    send('mousemove', canvas);
    tapOn(link);
  })).rejects.toThrow('it fell on a “Autres jeux”');
});

test('gives a touch to a button, and names what covers it', async () => {
  const touch = vi.fn(async () => tapOn(pause));
  await touchOnly(page, '.play-bar button', 'the Pause button', touch);
  expect(touch).toHaveBeenCalledWith(pause.getBoundingClientRect());
  expect(received).toContain('click button');
  await expect(touchOnly(page, '.play-bar button', 'the Pause button', async () => tapOn(link))).rejects.toThrow('not on the Pause button');
});

/** A round to pause: `press` tells what happens to each press. */
function pausing(press: (turn: number, round: { paused: boolean; ended: boolean }) => void, timeout = 1000) {
  const round = { paused: false, ended: false };
  const calls = { presses: 0, replays: 0 };
  const done = pauseRound({
    isPaused: async () => round.paused,
    hasEnded: async () => round.ended,
    replayIfEnded: async () => {
      if (round.ended) calls.replays++;
      round.ended = false;
    },
    press: async () => press(calls.presses++, round),
    answer: async () => {},
    wait: async () => {},
    timeout,
  });
  return { done, calls };
}

test('presses Pause again when the press could not be given, or when the round ended first', async () => {
  const { done, calls } = pausing((turn, round) => {
    if (turn === 0) throw new Error('The touch was stopped');
    if (turn === 1) round.ended = true;
    else round.paused = true;
  });
  await done;
  expect(calls).toEqual({ presses: 3, replays: 1 });
});

test('reports a dead Pause button at its first press, and a covered one at the end of the time', async () => {
  const dead = pausing(() => {});
  await expect(dead.done).rejects.toThrow('Pause was pressed, and the round was not paused');
  expect(dead.calls.presses).toBe(1);
  await expect(pausing(() => { throw new Error('it fell on div'); }, 0).done).rejects.toThrow('it fell on div');
});
