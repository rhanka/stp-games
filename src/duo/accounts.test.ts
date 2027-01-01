import { expect, it } from 'vitest';
import { readFriends, readMe } from './accounts';
import { nicknameFrom, WORDS } from './words';

const FOX = { id: 'a', nickname: [0, 0], kind: 'child' };

it('has the same number of words in both languages, no word twice, and nothing but letters', () => {
  expect(WORDS.en.animals.length).toBe(WORDS.fr.animals.length);
  expect(WORDS.en.traits.length).toBe(WORDS.fr.traits.length);
  for (const { animals, traits } of [WORDS.fr, WORDS.en]) {
    for (const list of [animals, traits]) {
      expect(new Set(list).size).toBe(list.length);
      for (const word of list) expect(word).toMatch(/^\p{L}{3,9}$/u);
    }
  }
});

it.each([null, 'Léa', '06 12 34 56', 'lea.example.org', [0], [0, 0, 0], [-1, 0], [0, 999], [0.5, 0], ['0', 'length'], ['length', 0], ['06 12', '34 56'], ['0', '0'], [[0], [0]], [null, 0], [NaN, 0], [0, Infinity], { 0: 0, 1: 0, length: 2 }])('makes no nickname from %j', (value) => {
  expect(nicknameFrom(value)).toBeNull();
  expect(readMe({ ...FOX, nickname: value })).toBeNull();
  expect(readFriends([{ ...FOX, nickname: value, state: 'yes' }])).toEqual([]);
});

it('reads who I am, and nothing that is not in the contract', () => {
  expect(readMe({ ...FOX, email: 'lea@example.org', age: 9 })).toEqual({ id: 'a', nickname: 'Renard bleu', kind: 'child' });
});

it.each([null, undefined, 7, 'a', {}, { ...FOX, kind: 'other' }, { ...FOX, kind: undefined }, { ...FOX, id: 3 }, { ...FOX, id: '' }])('knows nobody in %j', (value) => {
  expect(readMe(value)).toBeNull();
});

it('reads my friends, and leaves out those that are damaged', () => {
  const contact = { id: 'b', nickname: [1, 1], kind: 'child', state: 'yes' };
  expect(readFriends([
    { ...contact, name: 'Max', calls: 'aligne-4' }, { ...contact, id: 'c', nickname: [2, 2], state: 'waiting', calls: 'aligne-4' }, { ...contact, id: 'd', state: 'no', calls: 3 },
    { ...contact, state: 'maybe' }, { ...contact, state: 'constructor' }, { ...contact, kind: 'robot' }, { state: 'yes' }, null, 'Max',
  ])).toEqual([{ id: 'b', nickname: 'Panda vert', link: 'friend', calls: 'aligne-4' }, { id: 'c', nickname: 'Lapin rouge', link: 'waiting' }, { id: 'd', nickname: 'Panda vert', link: 'no' }]);
  for (const list of [null, 'Max', {}, 3]) expect(readFriends(list)).toEqual([]);
});
