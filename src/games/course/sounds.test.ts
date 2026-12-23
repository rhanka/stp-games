import { expect, it } from 'vitest';
import type { SoundEffect } from '../../core/contract';
import { advance, createEar, createTestContext, press } from '../../core/testing';
import module from './index';
import type { Phase, RaceEvent } from './rules';
import { createSounds } from './sounds';

function setup() {
  const ear = createEar();
  const race = { events: [] as RaceEvent[], phase: 'race' as Phase };
  const listen = createSounds(ear.sound, race);
  return { race, heard: (...events: RaceEvent[]) => ear.of(() => { race.events = events; listen(); }) };
}

it('says what happens to the kart of the player', () => {
  const { heard } = setup();
  const kart = 0;
  const said: [RaceEvent, SoundEffect][] = [
    [{ type: 'count', value: 3 }, 'tap'], [{ type: 'go' }, 'step'], [{ type: 'bump', kart }, 'tap'], [{ type: 'edge', kart }, 'tap'],
    [{ type: 'found', kart, bonus: 'vent' }, 'pickup'], [{ type: 'used', kart, bonus: 'vent' }, 'hop'], [{ type: 'dash', kart, full: true }, 'hop'],
    [{ type: 'tricked', kart, bonus: 'vent' }, 'error'], [{ type: 'empty', kart }, 'error'], [{ type: 'straight', kart }, 'error'], [{ type: 'lap', kart, lap: 2 }, 'step'],
  ];
  for (const [event, effect] of said) expect(heard(event), event.type).toEqual([effect]);
  expect(heard({ type: 'drift', kart })).toEqual([]);
  expect(heard({ type: 'edge', kart }, { type: 'dash', kart, full: false }), 'one sound').toEqual(['hop']);
});

it('is silent for the other karts, a hand that tries the button before the start, and after the line', () => {
  const { heard, race } = setup();
  expect(heard({ type: 'bump', kart: 1 }, { type: 'finish', kart: 2, rank: 1 })).toEqual([]);
  race.phase = 'countdown';
  expect(heard({ type: 'empty', kart: 0 })).toEqual([]);
  race.phase = 'race';
  expect(heard({ type: 'edge', kart: 0 }, { type: 'finish', kart: 0, rank: 1 }, { type: 'edge', kart: 0 })).toEqual(['step']);
  expect(heard({ type: 'edge', kart: 0 }, { type: 'podium' })).toEqual([]);
});

it('counts before a real race', () => {
  const ear = createEar();
  const game = module.create(createTestContext({ seed: 3, meta: module.meta, sound: ear.sound }));
  const heard = ear.of(() => {
    press(game, 'secondary');
    // The hint goes away at the start.
    for (let i = 0; i < 60 && game.hint!.value; i++) advance(game, 0.1);
  });
  expect(heard).toEqual(['tap', 'tap', 'tap', 'step']);
});
