import { expect, it } from 'vitest';
import { advance, createEar, createTestContext } from '../../core/testing';
import module from './index';
import type { GameEvent } from './rules';
import { createSounds, WARN_REST } from './sounds';

const at = { x: 0, d: 5 };

function setup() {
  const ear = createEar();
  const listen = createSounds(ear.sound);
  return (events: GameEvent[], dt = 1 / 60) => ear.of(() => listen(events, dt));
}

it('says the strongest thing of an update, once', () => {
  const heard = setup();
  const home: GameEvent = { type: 'hit', id: 1, kind: 'diver', hits: 0, ...at };
  expect(heard([{ type: 'launch' }, { type: 'moved' }, { type: 'blocked', ...at }]), 'the rockets leave by themselves').toEqual([]);
  expect(heard([{ type: 'hit', id: 1, kind: 'big', hits: 2, ...at }]), 'the ship is still there').toEqual([]);
  expect(heard([home, home])).toEqual(['pop']);
  expect(heard([home, { type: 'caught', power: 'fan', x: 0 }])).toEqual(['pickup']);
  expect(heard([home, { type: 'bouquet', ...at }])).toEqual(['step']);
  expect(heard([{ type: 'giant-out', giant: 'moon', ...at }])).toEqual(['step']);
  expect(heard([home, { type: 'clear' }])).toEqual(['step']);
  expect(heard([home, { type: 'lost', why: 'puff', left: 2, x: 0 }])).toEqual(['error']);
  expect(heard([{ type: 'empty' }]), 'the big firework is not ready').toEqual(['error']);
  expect(heard([{ type: 'win' }]), 'the shell plays the end').toEqual([]);
});

it('warns of a ship that dives or comes near, and leaves some rest between two warnings', () => {
  const heard = setup();
  const dive: GameEvent = { type: 'warn', kind: 'diver', ...at };
  expect(heard([{ type: 'warn', kind: 'dancer', ...at }]), 'a dancer is no danger').toEqual([]);
  expect(heard([dive])).toEqual(['warn']);
  expect(heard([dive, { type: 'near' }], WARN_REST / 2)).toEqual([]);
  expect(heard([], WARN_REST / 2)).toEqual([]);
  expect(heard([{ type: 'near' }])).toEqual(['warn']);
});

it('follows a real round: ships go home, then lanterns are lost', () => {
  const ear = createEar();
  const game = module.create(createTestContext({ seed: 3, meta: module.meta, sound: ear.sound }));
  const heard = ear.of(() => advance(game, 120));
  expect(heard).toContain('pop');
  expect(heard).toContain('error');
  expect(heard.length).toBeLessThan(120);
});
