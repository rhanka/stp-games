import { expect, it } from 'vitest';
import { soundOf, soundsOf } from './sounds';

it('gives one sound to an action, the strongest one', () => {
  expect(soundOf([{ type: 'captured', piece: 1, at: 2 }, { type: 'moved', piece: 2, from: 1, to: 2 }])).toBe('capture');
  expect(soundOf([{ type: 'moved', piece: 1, from: 8, to: 0 }, { type: 'promoted', at: 0, piece: 1, into: 5 }])).toBe('pickup');
  expect(soundOf([{ type: 'refused', at: 3 }])).toBe('error');
  expect(soundOf([{ type: 'undone' }, { type: 'moved', piece: 1, from: 1, to: 0 }])).toBe('move');
  expect(soundOf([{ type: 'noted', what: 'checked', at: 1 }, { type: 'ended', reason: 'mate', fallen: 1 }])).toBeNull();
});

it('plays it when the piece touches the board, at once when a finger brought it', () => {
  const heard: unknown[] = [];
  const listen = soundsOf((...sound) => heard.push(sound), 8, (distance) => distance / 10);
  listen([{ type: 'moved', piece: 1, from: 0, to: 27 }]); // three squares aside, three rows further
  listen([{ type: 'captured', piece: 1, at: 28 }, { type: 'moved', piece: 1, from: 1, to: 28, dropped: 28 }]);
  listen([{ type: 'refused', at: 3 }]);
  listen([{ type: 'ended', reason: 'mate', fallen: 1 }]);
  expect(heard).toEqual([['move', 0.3], ['capture', 0], ['error', 0]]);
});
