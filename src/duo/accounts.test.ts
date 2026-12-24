import { expect, it } from 'vitest';
import { readMine } from './accounts';
import { nicknameOf } from './players';
import { nicknameFrom, WORDS } from './words';

const LEA = { id: 'a', nickname: [0, 0], kind: 'child' };

it('has the same number of words in both languages, no word twice, and every nickname can be shown', () => {
  expect(WORDS.en.animals.length).toBe(WORDS.fr.animals.length);
  expect(WORDS.en.traits.length).toBe(WORDS.fr.traits.length);
  for (const { animals, traits, join } of [WORDS.fr, WORDS.en]) {
    for (const list of [animals, traits]) expect(new Set(list).size).toBe(list.length);
    for (const animal of animals) for (const trait of traits) expect(nicknameOf(join(animal, trait))).toBe(join(animal, trait));
  }
});

it.each([null, 'Léa', [0], [0, 0, 0], [-1, 0], [0, 999], [0.5, 0], ['0', 'length'], ['length', 0], { 0: 0, 1: 0, length: 2 }])('makes no nickname from %j', (value) => {
  expect(nicknameFrom(value)).toBeNull();
});

it('reads who I am and my people, and nothing that is not in the contract', () => {
  const read = readMine({ ...LEA, email: 'lea@example.org', people: [
    { id: 'b', nickname: [1, 1], kind: 'child', state: 'yes', name: 'Max' }, { id: 'c', nickname: [2, 2], kind: 'adult', state: 'waiting' },
    { id: 'd', nickname: 'Max', kind: 'child', state: 'yes' }, { id: 'e', nickname: [3, 3], kind: 'child', state: 'maybe' }, null,
  ] }, { b: 'aligne-4', c: 'aligne-4' });
  expect(read).toEqual({
    me: { id: 'a', nickname: 'Renard bleu', kind: 'child' },
    friends: [{ id: 'b', nickname: 'Panda vert', link: 'friend', calls: 'aligne-4' }, { id: 'c', nickname: 'Lapin rouge', link: 'waiting' }],
  });
});

it.each([null, 7, {}, { ...LEA, kind: 'other' }, { ...LEA, id: 3 }, { ...LEA, nickname: 'Léa' }])('knows nobody in %j', (value) => {
  expect(readMine(value)).toBeNull();
});
