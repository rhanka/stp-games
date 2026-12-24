// The ages of the games in the catalogue: what is said, and what comes first.
import { describe, expect, it } from 'vitest';
import { AGES, type Age } from '../../core/ages';
import { ageName, agesOf, agesShort, choiceOf } from './age';
import type { GameCard } from './card';
import { arrange, ROW_LIMIT, shelves } from './organise';
import { DEFAULTS, type Preferences } from './preferences';

describe('with an age', () => {
  const aged = (id: string, title: string, ages?: readonly Age[], from?: number): GameCard => ({ meta: { id, title, summary: 'Un résumé.', learning: 'Un savoir.', players: 1, categories: ['reflexion'], look: { ages, from } } });
  const cards = [aged('a', 'Abeille', ['3-6', '7-10']), aged('b', 'Bambou', ['11-14', '15'], 13), aged('c', 'Cigale', ['11-14']), aged('d', 'Dune')];
  const rows = (age?: Age, part: Partial<Preferences> = {}) => shelves(cards, { ...DEFAULTS, ...part }, undefined, age).map(({ title, games }) => [title, ...games.map(({ meta }) => meta.id)]);

  it('puts its games first, and never hides another one', () => {
    expect(rows()).toEqual([['Réflexion', 'a', 'b', 'c', 'd']]);
    expect(rows('11-14', { pinned: ['a'] })).toEqual([['Ados', 'b', 'c'], ['Épinglés', 'a'], ['Réflexion', 'b', 'c', 'a', 'd']]);
    expect(rows('7-10')).toEqual([['De 7 à 10 ans', 'a'], ['Réflexion', 'a', 'b', 'c', 'd']]);
  });

  it('begins with those whose box looks the age, for that age only', () => {
    const games = [...cards, { meta: { ...aged('e', 'Zinc', ['7-10', '11-14']).meta, look: { ages: ['7-10', '11-14'], looksFor: ['11-14'] } } } satisfies GameCard];
    const first = (age: Age) => shelves(games, DEFAULTS, undefined, age)[0].games.map(({ meta }) => meta.id);
    expect(first('11-14')).toEqual(['e', 'b', 'c']);
    expect(first('7-10')).toEqual(['a', 'e']);
  });

  describe('with an order of ours', () => {
    const placed = (id: string, title: string, at?: number): GameCard => ({ meta: { ...aged(id, title, ['11-14']).meta, look: { ages: ['11-14'], ...(at !== undefined && { places: { '11-14': at } }) } } });
    const teens = [placed('a', 'Abeille', 2), placed('n', 'Bambou'), placed('b', 'Cigale', 0), placed('m', 'Alouette'), placed('c', 'Zinc', 1), aged('x', 'Dune', ['7-10'])];
    const ids = (list: readonly GameCard[]) => list.map(({ meta }) => meta.id);
    const shelf = (part: Partial<Preferences> = {}, ours?: boolean, age: Age = '11-14') => ids(shelves(teens, { ...DEFAULTS, ...part }, undefined, age, ours)[0].games);

    it('follows it, with a game that has no place in it after the others, never lost', () => {
      expect(shelf()).toEqual(['b', 'c', 'a', 'm', 'n']);
      expect(shelf({}, true, '7-10')).toEqual(['x']);
    });

    it('leaves the last word to the player', () => {
      expect(shelf({}, false)).toEqual(['a', 'm', 'n', 'b', 'c'].sort((a, b) => { const name = (id: string) => teens.find(({ meta }) => meta.id === id)!.meta.title; return name(a).localeCompare(name(b), 'fr'); }));
      expect(shelf({ sort: 'recent', played: { n: 5 } })[0]).toBe('n');
    });

    it('goes on in the search, from the first game behind the shelf', () => {
      const many = Array.from({ length: 40 }, (_, index) => placed(`g${index}`, `Jeu ${String(99 - index)}`, index < 35 ? index : undefined));
      const [row] = shelves(many, { ...DEFAULTS, pinned: ['g30'], played: { g31: 5 } }, undefined, '11-14');
      const all = ids(arrange(many, '', DEFAULTS, false, undefined, '11-14').groups[0].games);
      expect(ids(row.games)).toEqual(all.slice(0, ROW_LIMIT));
      expect([all.length, all.slice(0, 35), all.slice(35)]).toEqual([40, ids(many).slice(0, 35), ['g39', 'g38', 'g37', 'g36', 'g35']]);
      expect(ids(arrange(many, '', DEFAULTS).groups[0].games)[0]).toBe('g39'); // by name
    });
  });

  it('stays short with 200 games, and says how many the age has', () => {
    const many = Array.from({ length: 200 }, (_, index) => aged(`g${index}`, `Jeu ${String(index).padStart(3, '0')}`, [AGES[index % 2]]));
    const [first, all] = shelves(many, DEFAULTS, undefined, '7-10');
    expect([first.id, first.games.length, first.total, first.more]).toEqual(['age', ROW_LIMIT, 100, 'De 7 à 10 ans']);
    expect(all.total).toBe(200);
    expect(all.games.every(({ meta }) => meta.look!.ages![0] === '7-10')).toBe(true);
  });

  it('says the ages in a few sober words, that a teenager can pick up', () => {
    expect(cards.map(({ meta }) => agesOf(meta))).toEqual(['De 3 à 10 ans', 'À partir de 13 ans', 'De 11 à 14 ans', null]);
    expect(cards.map(({ meta }) => agesShort(meta))).toEqual(['3-10', '13+', '11-14', null]);
    expect([undefined, ...AGES].map((band) => choiceOf(band).name)).toEqual(['Tous, tous les âges', '3-6, de 3 à 6 ans', '7-10, de 7 à 10 ans', 'Ados, de 11 à 14 ans', '15+, à partir de 15 ans']);
    expect(AGES.map(ageName)).toEqual(['De 3 à 6 ans', 'De 7 à 10 ans', 'Ados', 'À partir de 15 ans']);
  });
});
