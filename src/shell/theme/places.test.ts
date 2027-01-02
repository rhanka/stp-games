// The painted pictures, against the games and against the lists that name them.
import { expect, it, vi } from 'vitest';
import cards from 'virtual:cards';
import pictures from 'virtual:pictures';
import { modules } from '../build/modules';
import { charactersOf, placeOf } from '../look';

const names = Object.keys(import.meta.glob('./pictures/*')).map((path) => path.slice('./pictures/'.length));
const games = Object.keys(import.meta.glob('../../games/*/index.ts')).map((path) => path.split('/').at(-2)!);
/** Parts of a game that the page offers. One that no option names comes with its game, and is never shown: it has no picture. */
const offered = (id: string) => modules[id].meta.options?.some((option) => option.id === modules[id].meta.parts?.option) ?? false;
/** Of the games made of parts: `<game>-<part>`. */
const parts = Object.keys(import.meta.glob('../../games/*/parts/*.ts')).filter((path) => !path.includes('.test.')).map((path) => path.split('/')).filter((path) => offered(path.at(-3)!)).map((path) => `${path.at(-3)}-${path.at(-1)!.slice(0, -'.ts'.length)}`);
const has = (name: string) => names.includes(`${name}.webp`);
const inBothLights = (name: string) => has(`${name}-light`) && has(`${name}-dark`);

/** The first games have painted boxes. The racing cover ships a render with its drawn fallback. */
const PAINTED = 26;

it('has a painted box for each of the first games, and a drawn one for the others', () => {
  const listed = cards.filter(({ meta }) => !meta.draft).map(({ meta }) => meta.id);
  expect(listed.length).toBeGreaterThan(10);
  expect(has('box-quai-sillage')).toBe(true);
  expect(listed.filter((id) => id !== 'quai-sillage' && has(`box-${id}`))).toHaveLength(PAINTED);
  expect(listed.filter((id) => !has(`box-${id}`)).sort()).toEqual(Object.keys(pictures).sort());
  // Nothing is published for a game that is not here.
  expect(names.filter((name) => name.startsWith('box-')).filter((name) => !games.includes(name.slice('box-'.length, -'.webp'.length)))).toEqual(['box-ecris-et-hop-en.webp', 'box-solitaire-en.webp']);
});

it('shows the letters of the language on the boxes that have some', async () => {
  const addresses = async (language: 'fr' | 'en') => {
    vi.resetModules();
    (await import('../../core/i18n')).speak(language);
    return (await import('./pictures')).default;
  };
  const [fr, en] = [await addresses('fr'), await addresses('en')];
  for (const box of ['box-solitaire', 'box-ecris-et-hop']) {
    expect(en[box]).toBe(fr[`${box}-en`]);
    expect(en[box]).not.toBe(fr[box]);
  }
  expect(en['box-echecs']).toBe(fr['box-echecs']);
});

/** Parts that only some choices of an option need: they are chosen among the usual words (startPlan.ts), without pictures. */
const WITHOUT_PICTURE = ['bocaux-de-sable-cols', 'bocaux-de-sable-dunes', 'bocaux-de-sable-hauts', 'bocaux-de-sable-secrets', 'echecs-apprendre', 'echecs-emo', 'echecs-salon', 'la-barque-coincee-jour', 'degringolade-paris-etoile-arc', 'degringolade-paris-etoile-facades', 'degringolade-paris-etoile-fond0', 'degringolade-paris-etoile-fond1', 'degringolade-paris-etoile-rues0', 'degringolade-paris-etoile-rues1', 'degringolade-paris-etoile-sol', 'labyrinthe-foret', 'petit-saut-marche', 'petit-saut-midi', 'petit-saut-port', 'petit-saut-toits', 'petit-saut-vallee', 'petit-saut-village', 'ponts-et-ilots-bay', 'ponts-et-ilots-doubles', 'ponts-et-ilots-straits'];

it('has a picture for each part of a game, the same in both lights, and no other', () => {
  expect(parts.length).toBeGreaterThan(1);
  expect(parts).toEqual(expect.arrayContaining(WITHOUT_PICTURE));
  const shown = parts.filter((part) => !WITHOUT_PICTURE.includes(part));
  expect(names.filter((name) => name.startsWith('part-')).sort()).toEqual(shown.map((part) => `part-${part}.webp`).sort());
});

it('has, by day and in the evening, everything that a screen can ask for', () => {
  const featured = cards.filter(({ meta }) => meta.featured).map(({ meta }) => meta.id);
  expect(featured.length).toBeGreaterThan(0);
  const asked = new Set(['shelf', ...featured.map((id) => `hero-${id}`)]);
  for (const { meta } of Object.values(modules)) {
    asked.add(`place-${placeOf(meta)}`).add(`shade-${placeOf(meta)}-${charactersOf(meta)}`);
    for (const level of [1, 2, 3]) asked.add(`level-${charactersOf(meta)}-${level}`);
  }
  expect([...asked].filter((name) => !inBothLights(name))).toEqual([]);
  // The stars of a round are the same in both lights.
  const stars = ['star-full', 'star-empty'];
  expect(stars.filter((name) => !has(name))).toEqual([]);
  // And nothing that no screen asks for: it would be stored on every device.
  expect(names.filter((name) => !/^(box|part)-/.test(name) && !stars.includes(name.slice(0, -'.webp'.length)) && !asked.has(name.replace(/-(light|dark)\.webp$/, '')))).toEqual([]);
});
