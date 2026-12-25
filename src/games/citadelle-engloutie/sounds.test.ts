import { expect, it } from 'vitest';
import { CYCLE } from './breath';
import { ROOMS } from './deeper';
import { createDive, enterRoom } from './dive';
import { createSounds } from './sounds';

const room = ROOMS.find(({ id }) => id === 'souffle')!;

it.each([[1.5, 4], [14.7, 8]])('warns near the fan at %i, %i only once per beat', (x, y) => {
  const heard: string[] = [];
  const sounds = createSounds({ sound: (effect) => heard.push(effect) });
  const dive = createDive(room, 'vif');
  const { state } = dive;
  for (const steps of [1, 2, 3, 96, CYCLE]) {
    state.steps = steps;
    Object.assign(state.hero, { x, y: steps === 2 ? 1 : y });
    sounds.hear(dive, state);
    expect(heard).toEqual(steps === CYCLE ? ['splash', 'splash'] : ['splash']);
  }
});

it.each([[96, 10], [144, 10], [1, 2]])('stays silent on first hearing at step %i and x %i', (steps, x) => {
  const heard: string[] = [];
  const sounds = createSounds({ sound: effect => heard.push(effect) });
  const dive = createDive(room, 'vif');
  const { state } = dive;
  state.steps = steps;
  // Only the first crossing is in earshot at this height, below the high jet.
  Object.assign(state.hero, { x, y: 11.5 });
  sounds.hear(dive, state);
  expect(heard).toEqual([]);
  state.steps = CYCLE;
  state.hero.x = 10;
  sounds.hear(dive, state);
  expect(heard).toEqual(['splash']);
});

it('ignores a submerged intake and starts a fresh warning with each dive', () => {
  const heard: string[] = [];
  const sounds = createSounds({ sound: (effect) => heard.push(effect) });
  for (const pace of ['normal', 'vif'] as const) {
    const dive = enterRoom(room, pace);
    const { state } = dive;
    state.steps = 1;
    Object.assign(state.hero, { x: 8, y: 4 });
    sounds.hear(dive, state);
    expect(heard).toHaveLength(pace === 'normal' ? 0 : 1);
    Object.assign(state.hero, dive.level.start);
    sounds.hear(dive, state);
  }
  expect(heard).toEqual(['splash', 'splash']);
});
