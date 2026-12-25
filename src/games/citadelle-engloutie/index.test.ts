import { expect, it } from 'vitest';
import { createTestContext } from '../../core/testing';
import module from './index';
import { fr } from './texts';

const open = (options: Record<string, string>, prepared?: string, heard: string[] = []) =>
  module.create({ ...createTestContext({ meta: module.meta, options }), prepared, sound: (effect) => void heard.push(effect) });
const steps = (game: ReturnType<typeof open>, count: number) => { for (let i = 0; i < count; i++) game.update(1 / 60); };

it('shows on the start page a room, a pace and a view, and nothing else', () => {
  expect(module.meta.options!.map(({ id }) => id)).toEqual(['salle', 'allure', 'vue']);
  expect(module.meta.options!.find(({ id }) => id === 'allure')!.choices.map(({ label }) => label)).toEqual(['Calme', 'Normale', 'Vive']);
});
it('goes on at the door of the room where the round was left, at its own pace', () => {
  const game = open({ allure: 'vif' }, '1 dalles calme 5321 bassins');
  expect([game.chapter!.value, game.saves!.value, game.status.value, game.written!.value]).toEqual([{ name: fr.rooms.dalles, count: '3/3' }, '1 dalles calme 5321 bassins', fr.enter.dalles, false]);
  expect(open({}, 'nothing').status.value).toBe(fr.lost);
  expect(open({}).saves!.value).toBe('');
});
it('says aloud what the sea does, then lets it take the room back, and the round goes on in the same room', () => {
  const game = open({ salle: 'bassins', allure: 'vif' });
  const said: string[] = [];
  for (let i = 0; i < 100 * 60; i++) { steps(game, 1); if (said.at(-1) !== game.status.value) said.push(game.status.value); }
  expect(said).toEqual([fr.ready, fr.sea.slack, fr.sea.flood, fr.drowned, fr.sea.slack].slice(0, said.length));
  expect(said).toContain(fr.drowned);
  expect(game.outcome.value).toBeNull();
});
it('shows the reason of a failure to the eyes too, for a moment', () => {
  const heard: string[] = [];
  const game = open({ salle: 'dalles' }, undefined, heard);
  game.input({ type: 'action', action: 'right', phase: 'down' });
  // She wakes on the last safe edge, whatever the water has taken: only the words count here.
  for (let i = 0; i < 60 * 60 && game.status.value !== fr.fell && game.status.value !== fr.stung; i++) steps(game, 1);
  if (game.status.value === fr.fell) { expect(game.written!.value).toBe(false); steps(game, 260); expect(game.written!.value).toBe(true); }
  expect(heard).toContain('flip');
});
