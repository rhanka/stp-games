import { expect, it } from 'vitest';
import type { SoundEffect } from '../../core/contract';
import { advance, createEar, createTestContext, press } from '../../core/testing';
import module from './index';
import type { GameEvent } from './rules';
import { createSounds } from './sounds';

it('says the strongest thing of a shot, once', () => {
  const ear = createEar();
  const sounds = createSounds(ear.sound);
  const heard = (...events: GameEvent[]) => ear.of(() => { events.forEach(sounds.hear); sounds.play(); });
  const popped: GameEvent = { type: 'popped', places: [], points: 30 };
  const fell: GameEvent = { type: 'fell', places: [], points: 60 };
  expect(heard({ type: 'shot', kind: 1 }, { type: 'bounced', x: 0, y: 0 }, { type: 'swapped' }), 'what comes every time is silent').toEqual([]);
  expect(heard(popped)).toEqual(['pop']);
  expect(heard(popped, fell)).toEqual(['pickup']);
  expect(heard(popped, fell, { type: 'cleared', points: 100 })).toEqual(['step']);
  expect(heard({ type: 'descended', rows: 1 })).toEqual(['warn']);
  expect(heard({ type: 'retry', why: 'line' })).toEqual(['error']);
  expect(heard({ type: 'over', won: false }), 'the shell plays the end').toEqual([]);
});

it('follows a real round: a shot is silent, a group that leaves is heard', () => {
  const ear = createEar();
  const game = module.create(createTestContext({ seed: 4, meta: module.meta, sound: ear.sound }));
  const heard: SoundEffect[] = [];
  for (let shot = 0; shot < 12; shot++) {
    expect(ear.of(() => press(game, 'primary'))).toEqual([]);
    heard.push(...ear.of(() => advance(game, 2)));
    game.input({ type: 'action', action: shot % 2 ? 'left' : 'right', phase: 'down' });
    heard.push(...ear.of(() => advance(game, 0.1 + shot * 0.03)));
    game.input({ type: 'action', action: shot % 2 ? 'left' : 'right', phase: 'up' });
  }
  expect(heard.some((effect) => effect === 'pop' || effect === 'pickup')).toBe(true);
  expect(heard.length).toBeLessThanOrEqual(12);
});
