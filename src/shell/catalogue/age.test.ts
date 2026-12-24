// The ages of the games in the catalogue: what is said, and what comes first.
import { describe, expect, it } from 'vitest';
import { AGES, type Age } from '../../core/ages';
import { ageName, agesOf, agesShort, choiceOf } from './age';
import type { GameCard } from './card';
import { ROW_LIMIT, shelves } from './organise';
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
