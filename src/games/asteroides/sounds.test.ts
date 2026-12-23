import { expect, it } from 'vitest';
import { advance, createEar, createTestContext, tap } from '../../core/testing';
import module from './index';
import type { GameEvent } from './rules';
import { createSounds } from './sounds';

const at = { x: 0, y: 0 };

it('says the strongest thing of an update, once', () => {
  const ear = createEar();
  const sounds = createSounds(ear.sound);
  const heard = (...events: GameEvent[]) => ear.of(() => { events.forEach(sounds.hear); sounds.play(); });
  const cracked: GameEvent = { type: 'cracked', ...at, angle: 0, size: 1, kind: 'ice', by: 'shot' };
  expect(heard({ type: 'shot', ...at, angle: 0 }, { type: 'dented', ...at, size: 2 }, { type: 'launched' }), 'the hammer strikes by itself').toEqual([]);
  expect(heard(cracked, cracked)).toEqual(['bump']);
  expect(heard({ type: 'hooked', ...at, count: 1 })).toEqual(['pickup']);
  expect(heard(cracked, { type: 'opened', ...at, surprise: 'shield' })).toEqual(['pickup']);
  expect(heard({ type: 'caught' })).toEqual(['pickup']);
  expect(heard({ type: 'smuggler' })).toEqual(['warn']);
  expect(heard(cracked, { type: 'hit', ...at, angle: 0, shield: true }, { type: 'cut', ...at, count: 2 })).toEqual(['error']);
  expect(heard({ type: 'stolen' })).toEqual(['error']);
  expect(heard({ type: 'nothing' })).toEqual(['error']);
  expect(heard({ type: 'clear' })).toEqual(['step']);
  expect(heard({ type: 'losing' }), 'the shell plays the end').toEqual([]);
});

it('hears a row of crystals as one arrival', () => {
  const ear = createEar();
  const sounds = createSounds(ear.sound);
  const heard = ear.of(() => {
    for (const row of [1, 2, 3, 4]) {
      sounds.hear({ type: 'delivered', ...at, row, points: row * 10 });
      sounds.play();
    }
  });
  expect(heard).toEqual(['pickup']);
});

it('follows a real round: the picture of the catalogue, where comets crack and crystals are hooked', () => {
  const ear = createEar();
  const { seed, options, play } = module.cover!;
  const game = module.create(createTestContext({ seed, meta: module.meta, options, sound: ear.sound }));
  const heard = ear.of(() => play!({ tap: (x, y) => tap(game, x, y), wait: (seconds) => advance(game, seconds), press: () => {} } as Parameters<NonNullable<typeof play>>[0]));
  expect(heard).toContain('bump');
  expect(heard).toContain('pickup');
  expect(heard.length).toBeLessThan(15);
});
