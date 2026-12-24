import { describe, expect, it } from 'vitest';
import cards from 'virtual:cards';
import { CATEGORIES, type Category } from '../../core/categories';
import type { GameMeta, GameModule } from '../../core/contract';
import {
  arrange, categoryLabels, energyOf, inCategory, isEducational, isForTwo, labelsOf, lastArrived, lastPlayed, matches, newest, normalise, pickFeatured, ROW_LIMIT, shelfLabels, shelves, suggest, unseen,
} from './organise';
import type { GameCard } from './card';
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

it('sorts by the stars of the player, with the games not rated after, and the pinned games still first', () => {
  const stars: Record<string, number> = { z: 5, e: 2, gone: 4 };
  const look = (pinned: string[], starsOf?: (id: string) => number) =>
    arrange(games, '', { ...DEFAULTS, sort: 'rating', pinned }, false, starsOf).groups.map((group) => group.games.map(({ meta }) => meta.id));
  expect(look([], (id) => stars[id] ?? 0)).toEqual([['z', 'e', 'a']]);
  expect(look([], () => 3)).toEqual([['a', 'e', 'z']]);
  expect(look([])).toEqual([['a', 'e', 'z']]);
  expect(look(['a'], (id) => stars[id] ?? 0)).toEqual([['a'], ['z', 'e']]);
});

it('puts a game in each of its categories, and in "À deux" from its number of players', () => {
  expect(look('', { sort: 'category' })).toEqual([
    ['Réflexion', 'z'], ['Mémoire', 'e'], ['Calcul', 'z'], ['À deux', 'e'], ['Autres', 'a'],
  ]);
  expect(arrange(games, '', { ...DEFAULTS, sort: 'category' }).count).toBe(3);
});

it('keeps a game for one to four out of "À deux"', () => {
  const { meta } = games.find(({ meta }) => meta.id === 'e')!;
  expect(categoryLabels(meta)).toContain('À deux');
  expect(categoryLabels({ ...meta, players: '1-4' })).toEqual(['Mémoire']);
  expect(([1, 2, '1-2', '1-4'] as const).filter((players) => isForTwo({ players }))).toEqual([2, '1-2']); // the two pawns of the box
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
  const part = game('p', 'Puzzle', { categories: ['plateaux'] });
  expect([matches(part.meta, 'plateau'), matches(part.meta, 'réflexion'), matches(part.meta, 'glisser')]).toEqual([true, true, false]);
  expect(categoryLabels(part.meta)).toEqual(['Jeux de plateau']);
  expect(look('dix')).toEqual([['Tous les jeux', 'a']]);
  expect(look('autres')).toEqual([['Tous les jeux', 'a']]);
  expect(look('  ')).toEqual(look());
  expect(arrange(games, 'girafe', DEFAULTS)).toEqual({ groups: [], count: 0 });
});

it('labels a game without any category, and counts it as educational only when it says so', () => {
  expect(categoryLabels(game('new', 'Nouveau').meta)).toEqual(['Autres']);
  expect(matches(game('new', 'Nouveau').meta, 'reflexion')).toBe(false);
  expect(isEducational(game('new', 'Nouveau').meta)).toBe(false);
  expect(isEducational(game('new', 'Nouveau', { educational: true }).meta)).toBe(true);
});

it('keeps only the educational games when asked, and finds them by their tag', () => {
  const some = [...games, game('m', 'Mésange', { educational: true })];
  const ids = (query: string, only: boolean) =>
    arrange(some, query, { ...DEFAULTS, pinned: ['z', 'm'] }, only).groups.flatMap((group) => group.games.map(({ meta }) => meta.id));
  expect(ids('', false)).toEqual(['z', 'm', 'a', 'e']);
  expect(ids('', true)).toEqual(['m']);
  expect(ids('educatif', false)).toEqual(['m']);
  expect(ids('zebre', true)).toEqual([]);
});

it('suggests three educational games, the least recently played first', () => {
  const some = ['d', 'c', 'b', 'a', 'e'].map((id) => game(id, id.toUpperCase(), { educational: id !== 'a' }));
  expect(suggest(some, { b: 9, d: 5 }, isEducational).map(({ meta }) => meta.id)).toEqual(['c', 'e', 'd']);
  expect(suggest(some.slice(3, 4), {}, isEducational)).toEqual([]);
});

it('gives a level of energy to every game, and the more careful one to a game that says nothing', () => {
  const energy = (part: Partial<GameMeta>, id = 'new') => energyOf(game(id, 'Nouveau', part).meta);
  expect(energy({ categories: ['calcul', 'reflexion'] })).toBe('calm');
  expect(energy({ categories: ['reflexion', 'adresse'] })).toBe('lively');
  expect(energy({})).toBe('lively');
  expect(energy({ categories: ['adresse'], energy: 'calm' })).toBe('calm');
  expect(energy({}, 'serpent')).toBe('lively');
  expect(energy({ energy: 'calm' }, 'serpent')).toBe('calm');
});

describe('the first page', () => {
  const rows = (some: GameModule[], preferences: Partial<Preferences> = {}, starsOf?: (id: string) => number) =>
    shelves(some, { ...DEFAULTS, ...preferences }, starsOf).map(({ title, games }) => [title, ...games.map(({ meta }) => meta.id)]);
  const many = (count: number, category: 'reflexion' | 'adresse') =>
    Array.from({ length: count }, (_, index) => game(`${category[0]}${index}`, `${category} ${String(index).padStart(3, '0')}`, { categories: [category] }));

  it('has one shelf for each category, and one for the small ones together, each game once in it', () => {
    const some = [...many(3, 'reflexion'), game('m', 'Mésange', { categories: ['memoire', 'cartes'] }), game('c', 'Canard', { categories: ['calcul'] })];
    expect(rows(some)).toEqual([['Réflexion', 'r0', 'r1', 'r2'], ['Mémoire, calcul, cartes', 'c', 'm']]);
    expect(labelsOf(some)).toEqual(['Réflexion', 'Mémoire', 'Calcul', 'Cartes']);
    expect(rows([])).toEqual([]);
  });

  it('gives the escape games a shelf of their own, before the others, even for one game', () => {
    const some = [...many(3, 'reflexion'), game('b', 'Bac', { categories: ['escape'] }), game('m', 'Mésange', { categories: ['memoire'] }), game('c', 'Canard', { categories: ['calcul'] })];
    expect(rows(some)).toEqual([['Escape games', 'b'], ['Réflexion', 'r0', 'r1', 'r2'], ['Mémoire, calcul', 'c', 'm']]);
  });

  it('puts the pinned games first, in the order of the player, and leaves them in their category', () => {
    expect(rows(many(3, 'reflexion'), { pinned: ['r2', 'gone', 'r0'] })).toEqual([['Épinglés', 'r2', 'r0'], ['Réflexion', 'r0', 'r1', 'r2']]);
  });

  it('starts with the eight latest games, the newest first, which stay in their category', () => {
    const versions = ['0.2.9', '0.2.10', '0.1.0', '0.10.0', '0.2.10', undefined, '0.2.1', '0.2.2', '0.2.3', '0.2.4'];
    const some = many(versions.length, 'adresse').map((game, index): GameCard => ({ meta: { ...game.meta, look: { since: versions[index] } } }));
    const [first, second] = shelves(some, { ...DEFAULTS, sort: 'recent', pinned: ['a0'], played: { a2: 5 } });
    expect([first.id, first.title, first.more, ...first.games.map(({ meta }) => meta.id)]).toEqual(['new', 'Nouveautés', null, 'a3', 'a1', 'a4', 'a0', 'a9', 'a8', 'a7', 'a6']);
    expect(second.id).toBe('pinned');
    expect(shelves(some, DEFAULTS)[1].games).toHaveLength(versions.length);
    expect(newest(many(3, 'adresse'))).toEqual([]); // no shelf when no game says when it came
    expect([...unseen(some, { played: { a2: 5, a3: 5 } }, 0)]).toEqual(['a1', 'a4', 'a0', 'a9', 'a8', 'a7', 'a6']); // the ninth does not take the place of the one played
    const dated = (on?: string): GameCard => ({ meta: { ...some[0].meta, look: { since: '0.2.9', on } } });
    const isNew = (on: string | undefined, day: string) => unseen([dated(on)], { played: {} }, Date.parse(day)).size === 1;
    expect([isNew('2026-12-23', '2026-12-20'), isNew('2026-12-23', '2027-01-20'), isNew('2026-12-23', '2027-01-24'), isNew(undefined, '2030-01-01'), isNew('hier', '2026-12-24')]).toEqual([true, true, false, true, false]);
    expect(lastArrived([some[0], some[1], some[4]]).map(({ meta }) => meta.id)).toEqual(['a1', 'a4']);
    expect(lastArrived([some[5]])).toHaveLength(1);
  });

  it('keeps the games of the player on a shelf too long, then the latest ones, in the order of the shelf', () => {
    const some = many(40, 'adresse').map((game, index): GameCard => ({ meta: { ...game.meta, look: { since: index > 15 ? `0.2.${index}` : '0.1.0' } } }));
    const row = shelves(some, { ...DEFAULTS, pinned: ['a3'], played: { a7: 5 } }).at(-1)!;
    expect(row.games.map(({ meta }) => meta.id)).toEqual(['a3', 'a7', ...Array.from({ length: ROW_LIMIT - 2 }, (_, index) => `a${index + 18}`)]);
    expect([row.total, row.more]).toEqual([40, 'Adresse']);
  });

  it('follows the order chosen by the player inside each shelf', () => {
    const some = many(3, 'reflexion');
    expect(rows(some, { sort: 'recent', played: { r1: 5 } })).toEqual([['Réflexion', 'r1', 'r0', 'r2']]);
    expect(rows(some, { sort: 'rating' }, (id) => (id === 'r2' ? 4 : 0))).toEqual([['Réflexion', 'r2', 'r0', 'r1']]);
    expect(rows(some, { sort: 'category' })).toEqual([['Réflexion', 'r0', 'r1', 'r2']]);
  });

  it('stays short with 200 games: a shelf shows the first ones, and says how many there are', () => {
    const [first, second] = shelves([...many(150, 'reflexion'), ...many(50, 'adresse')], DEFAULTS);
    expect([first.games.length, first.total, first.more]).toEqual([ROW_LIMIT, 150, 'Réflexion']);
    expect([second.games.length, second.total, second.more]).toEqual([ROW_LIMIT, 50, 'Adresse']);
    expect(shelves(many(ROW_LIMIT, 'adresse'), DEFAULTS)[0].more).toBeNull();
  });

  /** Each name of a shelf has a game there, and each game that belongs there is shown. The names of small shelves are read whole: one of them has commas. */
  const checkShelves = (listed: readonly GameCard[]) => {
    const shown = shelves(listed, DEFAULTS).filter(({ id }) => id !== 'new');
    const labels = labelsOf(listed);
    for (const { id, title, games, total } of shown) {
      const names = id === 'category-together' ? labels.filter((label) => title.toLowerCase().includes(label.toLowerCase())) : [title];
      expect(names.join(', ').toLowerCase(), title).toBe(title.toLowerCase());
      for (const name of names) {
        const members = listed.filter(({ meta }) => shelfLabels(meta).includes(name)).map(({ meta }) => meta.id);
        expect(members.length, `${title}: ${name} has no game`).toBeGreaterThan(0);
        // A name here is hidden behind "Tout voir": this shelf is too long, and needs a new part in src/core/categories.ts.
        expect(members.filter((member) => !games.some(({ meta }) => meta.id === member)), title).toEqual([]);
      }
      expect(games.length, title).toBe(total);
    }
    for (const { meta } of listed) expect(shown.some(({ games }) => games.some((one) => one.meta.id === meta.id)), meta.id).toBe(true);
    return shown.map(({ title }) => title);
  };

  it('shows every game of the site on each of its shelves, without looking further, and names no shelf without a game', () => {
    const titles = checkShelves(cards.filter(({ meta }) => !meta.draft));
    expect(titles).toEqual(expect.arrayContaining(['Grilles et mots', 'Jeux de plateau', 'Pousser, glisser, tourner']));
    expect(titles.filter((title) => title.includes('Réflexion'))).toEqual([]);
  });

  it('puts several small categories on one shelf under all their names, and only theirs', () => {
    const small = (id: string, ...categories: Category[]) => game(id, id, { categories });
    const some = [...many(3, 'adresse'), small('s', 'adresse', 'reflexion'), small('p', 'pousser'), small('q', 'pousser'), small('m', 'memoire', 'cartes')];
    expect(checkShelves(some)).toEqual(['Pousser, glisser, tourner, mémoire, cartes', 'Adresse']);
  });

  it('leaves no game out of every shelf with 200 of them, whatever they say: on it, or behind its "Tout voir"', () => {
    const said: Category[][] = [...CATEGORIES.map(({ id }) => [id]), ['calcul', 'grilles'], ['adresse', 'reflexion'], []];
    const some = Array.from({ length: 200 }, (_, index) => game(`g${index}`, `Jeu ${index}`, { categories: said[index % said.length], players: index % 5 ? 1 : '1-2' }));
    const all = shelves(some, DEFAULTS);
    for (const one of some) {
      const own = all.filter(({ title }) => shelfLabels(one.meta).includes(title));
      expect(own.length, one.meta.id).toBeGreaterThan(0);
      for (const { games, more, title } of own) expect(games.includes(one) || (more === title && inCategory(one.meta, more)), one.meta.id).toBe(true);
    }
  });

  it('gives each shelf and each group an id that can name it: one word, used once', () => {
    const some = [...CATEGORIES.map(({ id }) => id), undefined].flatMap((id, index) => [0, 1, 2].map((k) =>
      game(`g${index}${k}`, `Jeu ${index}${k}`, { categories: id && [id], players: '1-2', look: { since: '0.2.1' } })));
    const preferences: Preferences = { ...DEFAULTS, pinned: ['g00'], sort: 'category' };
    for (const list of [shelves(some, preferences), shelves(some.filter((_, index) => index % 3 === 0), preferences), arrange(some, '', preferences).groups, arrange(some, '', DEFAULTS).groups]) {
      const ids = list.map(({ id }) => id);
      expect(ids.filter((id) => !/^[a-z0-9-]+$/.test(id))).toEqual([]);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('keeps the whole of a larger category in the search, and its games on their other shelves', () => {
    const some = [...many(3, 'adresse'), game('s', 'Serpent', { categories: ['adresse', 'reflexion'] }), game('p', 'Puzzle', { categories: ['plateaux'] }), game('t', 'Tout', { categories: ['reflexion'] })];
    expect(labelsOf(some)).toEqual(['Réflexion', 'Jeux de plateau', 'Adresse']);
    expect(some.filter(({ meta }) => inCategory(meta, 'Réflexion')).map(({ meta }) => meta.id)).toEqual(['s', 'p', 't']);
    expect(shelfLabels(some[3].meta)).toEqual(['Adresse']);
    expect(shelfLabels(some[5].meta)).toEqual(['Réflexion']);
  });

  it('features another game each week, the same on every device', () => {
    const some = many(3, 'reflexion');
    const monday = Date.UTC(2026, 11, 21);
    const day = 86_400_000;
    const at = (time: number) => pickFeatured(some, time)!.meta.id;
    expect(at(monday)).toBe(at(monday + 7 * day - 1));
    expect(new Set([0, 7, 14].map((days) => at(monday + days * day))).size).toBe(3);
    expect(pickFeatured([...some].reverse(), monday)!.meta.id).toBe(at(monday));
    expect(pickFeatured([], monday)).toBeUndefined();
  });

  it('finds the last game played, unless it is gone or none was', () => {
    expect(lastPlayed(games, { z: 1, e: 2, gone: 9 })!.meta.id).toBe('e');
    expect(lastPlayed(games, {})).toBeUndefined();
  });
});
