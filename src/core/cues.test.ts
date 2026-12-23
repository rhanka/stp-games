import { expect, it } from 'vitest';
import { createCues } from './cues';
import { createEar } from './testing';

it('plays the strongest of the things that happen together, once', () => {
  const ear = createEar();
  const cues = createCues(ear.sound);
  expect(ear.of(() => { cues.add('tap'); cues.add('step'); cues.add(undefined); cues.add('pop'); cues.play(); })).toEqual(['step']);
  expect(ear.of(() => cues.play()), 'nothing is left').toEqual([]);
  expect(ear.of(() => { cues.add('flip'); cues.play(); cues.add('tap'); cues.play(); })).toEqual(['flip', 'tap']);
});

it('is silent in a tutorial', () => {
  const cues = createCues(undefined);
  cues.add('pop');
  expect(() => cues.play()).not.toThrow();
});
