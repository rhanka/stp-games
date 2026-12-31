import { expect, it, vi } from 'vitest';
import { en, fr } from './selection/texts';
import { previewWindow, tableIndex, tableSlots } from './selectionWindow';
import { READY } from './tables/ready';

it('starts at the remembered playable table, or the first for an unknown value', () => {
  READY.forEach(({ value }, index) => expect(tableIndex(value)).toBe(index));
  expect(tableIndex(undefined)).toBe(0);
  expect(tableIndex('pas-encore')).toBe(0);
});

it('describes every playable table in both languages', () => {
  const playable = READY.map(({ value }) => value);
  expect(Object.keys(fr.descriptions)).toEqual(playable);
  expect(Object.keys(en.descriptions)).toEqual(playable);
});

it('keeps at most the centre and its immediate neighbours without wrapping', () => {
  expect(tableSlots(0)).toEqual([1, 0]);
  expect(tableSlots(1.49)).toEqual([0, 2, 1]);
  expect(tableSlots(1.51)).toEqual([1, 3, 2]);
  expect(tableSlots(READY.length - 1)).toEqual([READY.length - 2, READY.length - 1]);
});

it('loads the centre first, reuses remaining previews, and ignores arrivals after eviction or close', async () => {
  const arrivals = new Map<number, (value: string) => void>();
  const load = vi.fn((index: number) => new Promise<string>(resolve => arrivals.set(index, resolve)));
  const wake = vi.fn();
  const window = previewWindow(index => index === 1 ? 'in memory' : undefined, load, wake);
  window.keep(tableSlots(0));
  expect(load.mock.calls).toEqual([[0]]);
  expect(window.get(1)).toBe('in memory');
  window.keep(tableSlots(2));
  expect(load.mock.calls).toEqual([[0], [2], [3]]);
  arrivals.get(0)!('too late');
  arrivals.get(2)!('ready');
  await Promise.resolve();
  expect(window.get(0)).toBeUndefined();
  expect(window.get(2)).toBe('ready');
  expect(wake).toHaveBeenCalledTimes(1);
  window.dispose();
  arrivals.get(3)!('closed');
  await Promise.resolve();
  expect(window.get(3)).toBeUndefined();
  expect(wake).toHaveBeenCalledTimes(1);
});

it('retries only visible missing files on reconnect and keeps the newest attempt', async () => {
  let interrupted!: (value: string | undefined) => void;
  let recovered!: (value: string) => void;
  const read = (index: number) => index === 1 ? 'ready' : undefined;
  const load = vi.fn(() => new Promise<string | undefined>(resolve => { interrupted = resolve; }));
  const reload = vi.fn(() => new Promise<string>(resolve => { recovered = resolve; }));
  const wake = vi.fn();
  const window = previewWindow(read, load, wake, reload);

  window.keep([1, 0]);
  window.retry();
  expect(reload.mock.calls).toEqual([[0]]);
  recovered('connected');
  interrupted(undefined);
  await Promise.resolve();
  expect(window.get(0)).toBe('connected');
  expect(window.get(1)).toBe('ready');
  expect(wake).toHaveBeenCalledTimes(2);
  window.retry();
  expect(reload).toHaveBeenCalledTimes(1);
});
