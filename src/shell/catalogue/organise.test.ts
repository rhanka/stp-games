import { expect, it } from 'vitest';
import type { GameMeta, GameModule } from '../../core/contract';
import { existingGames } from './existingGames';
import { arrange, categoryLabels, matches, normalise } from './organise';
import { DEFAULTS, type Preferences } from './preferences';

function game(id: string, title: string, part: Partial<GameMeta> = {}): GameModule {
  const meta: GameMeta = {
    id, title, summary: 'Un résumé.', learning: 'Un savoir.', rules: ['Une règle.'], players: 1, view: { width: 1, height: 1 }, ...part,
  };
  return { meta, create: () => { throw new Error('Not played here'); } };
}

const games = [
  game('z', 'Zèbre', { categories: ['calcul', 'reflexion'] }),
  game('e', 'Écureuil', { summary: 'Le cœur de la forêt.', categories: ['memoire'], players: '1-2' }),
  game('a', 'Abeille', { learning: 'Compter jusqu’à dix.' }),
];

const look = (query = '', preferences: Partial<Preferences> = {}) =>
  arrange(games, query, { ...DEFAULTS, ...preferences }).groups.map(({ title, games }) => [title, ...games.map(({ meta }) => meta.id)]);

it('sorts by name in French, or by last round with the other games after', () => {
  expect(look()).toEqual([['Tous les jeux', 'a', 'e', 'z']]);
  expect(look('', { sort: 'recent', played: { z: 1, e: 2, gone: 9 } })).toEqual([['Tous les jeux', 'e', 'z', 'a']]);
});

it('puts a game in each of its categories, and in "À deux" from its number of players', () => {
  expect(look('', { sort: 'category' })).toEqual([
    ['Réflexion', 'z'], ['Mémoire', 'e'], ['Calcul', 'z'], ['À deux', 'e'], ['Autres', 'a'],
  ]);
  expect(arrange(games, '', { ...DEFAULTS, sort: 'category' }).count).toBe(3);
});

it('puts the pinned games first and once, in the order of the player, whatever the sort', () => {
  const pinned = ['z', 'gone', 'a'];
  expect(look('', { pinned })).toEqual([['Épinglés', 'z', 'a'], ['Autres jeux', 'e']]);
  expect(look('', { pinned, sort: 'category' })).toEqual([['Épinglés', 'z', 'a'], ['Mémoire', 'e'], ['À deux', 'e']]);
  expect(look('', { pinned: ['a', 'e', 'z'] })).toEqual([['Épinglés', 'a', 'e', 'z']]);
});

it('searches without accents or case in title, summary, learning and categories', () => {
  expect(normalise('  L’ÉCUREUIL, au Cœur ! ')).toBe('l ecureuil au coeur');
  for (const query of ['ecureuil', 'ÉCUR', 'coeur foret', 'forêt écureuil', 'MEMOIRE', 'a deux memoire']) {
    expect(look(query), query).toEqual([['Tous les jeux', 'e']]);
  }
  expect(look('dix')).toEqual([['Tous les jeux', 'a']]);
  expect(look('autres')).toEqual([['Tous les jeux', 'a']]);
  expect(look('  ')).toEqual(look());
  expect(arrange(games, 'girafe', DEFAULTS)).toEqual({ groups: [], count: 0 });
});

it('prefers what a game declares over the shared file', () => {
  const [id, { categories }] = Object.entries(existingGames)[0];
  expect(categoryLabels(game(id, 'Ancien').meta)).toHaveLength(categories.length);
  expect(categoryLabels(game(id, 'Ancien', { categories: ['cartes'] }).meta)).toEqual(['Cartes']);
  expect(matches(game(id, 'Ancien', { categories: [] }).meta, 'reflexion')).toBe(false);
});

it('describes only games that exist in the shared file', () => {
  const ids = Object.keys(import.meta.glob('../../games/*/index.ts')).map((path) => path.split('/')[3]);
  expect(ids).toEqual(expect.arrayContaining(Object.keys(existingGames)));
});
