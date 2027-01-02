import { isRecorded } from '../../audio/recorded-ids';
import { expect, it } from 'vitest';
import type { GameLook } from '../../core/look';
import { version } from '../../../package.json';
import { type Age, AGES } from '../../core/ages';
import { AGE_ORDER } from '../../core/ageOrder';
import { RECORDED_LOOPS } from '../../audio/recorded-loops';
import { look as flipperLook } from '../../games/flipper/look';
import { WORLDS } from '../../audio/worlds/testing';
import { charactersOf, placeOf, isHeardIn, worldOf } from '../look';
import { lookOf, unsaid } from './looks';
import { modules } from './modules';

const written = Object.entries(import.meta.glob<GameLook>('../../games/*/look.ts', { import: 'look', eager: true })).map(([path, look]) => [path.split('/').at(-2)!, look] as const);

/** The contrast of white on this colour. */
function contrast(color: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

it('gives every game a colour that white reads on, its own or always the same one of the house', () => {
  const bands = [...Object.keys(modules), ...Array.from({ length: 200 }, (_, index) => `made-up-${index}`)].map((id) => [id, lookOf(id).band] as const);
  for (const [id, band] of bands) {
    expect(band, id).toMatch(/^#[0-9a-f]{6}$/);
    expect(contrast(band), id).toBeGreaterThan(7);
    expect(lookOf(id).band).toBe(band);
  }
  expect(new Set(bands.slice(-200).map(([, band]) => band)).size).toBeGreaterThan(4);
});

it('says since which version each game is there, as a version is written', () => {
  // A branch that waits for its number has a note called next-*.md: a game can name the next version there, and no later one, which would keep it first for long.
  const waits = Object.keys(import.meta.glob('../../../docs/releases/next-*.md', { query: '?url' })).length > 0;
  const numbers = (version: string) => version.split('.').map(Number);
  const [major, minor, patch] = numbers(version);
  const last = `${major}.${minor}.${patch + Number(waits)}`;
  const isLater = (one: string, other: string) => {
    const [a, b] = [numbers(one), numbers(other)];
    const at = a.findIndex((part, index) => part !== b[index]);
    return at >= 0 && a[at] > b[at];
  };
  expect([isLater('0.2.10', '0.2.9'), isLater('0.2.9', '0.2.10'), isLater('0.2.9', '0.2.9'), isLater('1.0.0', '0.9.9')]).toEqual([true, false, false, true]);
  for (const [id, { since, on }] of written) {
    expect(since, id).toMatch(/^\d{1,3}\.\d{1,3}\.\d{1,3}$/);
    expect(isLater(since!, last), `${id}: ${since} is later than ${last}`).toBe(false);
    if (on === undefined) continue;
    expect(new Date(on).toISOString().slice(0, 10), id).toBe(on);
    expect(Date.parse(on), `${id}: ${on} is still to come`).toBeLessThan(Date.now() + 86_400_000); // the day is not the same everywhere
  }
});

it('names a music that exists, for the game and for places that it has', () => {
  expect(written.length).toBeGreaterThan(20);
  for (const [id, { music, musicAt = {} }] of written) {
    for (const one of [...(music ? [music] : []), ...Object.values(musicAt)]) {
      expect(Object.hasOwn(WORLDS, one) || isRecorded(one), `${id}: ${one} is not a music`).toBe(true);
    }
    const options = Object.values(modules[id].meta.options ?? {}).flatMap(({ choices }) => choices.map(({ value }) => value));
    expect(options, id).toEqual(expect.arrayContaining(Object.keys(musicAt).map((place) => place.replace(/ calme$/, ''))));
  }
});

it('keeps age recommendations and first-page exclusions separate', () => {
  for (const [id, { ages = [], notFor = [] }] of written) {
    expect(notFor.filter((age) => ages.includes(age)), id).toEqual([]);
    expect(new Set(notFor).size, id).toBe(notFor.length);
  }
  expect(Object.fromEntries(written.filter(([, look]) => look.notFor).map(([id, look]) => [id, look.notFor]))).toEqual({
    flipper: ['3-6'],
    'par-les-cornes': ['3-6'],
    'poudre-d-escampette': ['11-14', '15'],
  });
  expect(lookOf('poudre-d-escampette').ages).toEqual(['3-6', '7-10']);
  expect(lookOf('par-les-cornes').ages).toEqual(['7-10', '11-14', '15']);
  expect(AGE_ORDER['7-10']?.slice(0, 2)).toEqual(['poudre-d-escampette', 'par-les-cornes']);
});

it('says that a box looks right only for ages of the game, each one once', () => {
  for (const [path, { ages = [], looksFor = [] }] of Object.entries(import.meta.glob<GameLook>('../../games/*/look.ts', { import: 'look', eager: true }))) {
    expect(ages, path).toEqual(expect.arrayContaining([...looksFor]));
    expect(new Set(looksFor).size, path).toBe(looksFor.length);
  }
});

it('orders the shelf of an age with games of that age, each one once, and gives each card its place', () => {
  const looks = Object.fromEntries(written);
  for (const [age, order] of Object.entries(AGE_ORDER) as [Age, readonly string[]][]) {
    expect(order.filter((id) => !looks[id]?.ages?.includes(age)), age).toEqual([]); // a game that has gone, or of another age
    expect(new Set(order).size, age).toBe(order.length);
    expect(order.map((id) => lookOf(id).places?.[age]), age).toEqual(order.map((_, index) => index));
  }
  expect(written.filter(([, look]) => look.places)).toEqual([]);
  expect(lookOf('unknown').places).toBeUndefined();
});

it('says for which ages every game is: side by side, because its box shows one range', () => {
  const looks = Object.fromEntries(written);
  // All of them in one list: with 200 games, one run names every one to complete.
  const wrong = Object.keys(modules).flatMap((id) => {
    const { ages = [], from } = looks[id] ?? {};
    if (ages.length === 0) return `${id}: no age in its look.ts, see docs/AGES.md`;
    const at = AGES.indexOf(ages[0]);
    if (ages.join() !== AGES.slice(at, at + ages.length).join()) return `${id}: ${ages.join()} are not side by side, from the youngest`;
    const [least, most] = ages[0].split('-').map(Number);
    // The first band holds this age: whoever has it finds the game, and the badge tells the same.
    return from === undefined || (from > least && from <= (most ?? 99)) ? [] : `${id}: from ${from} does not go with ${ages.join()}`;
  });
  expect(wrong).toEqual([]);
});

it('gives a story the age that it says itself', () => {
  const stories = Object.entries(import.meta.glob<{ age: number }>('../../games/*/scenario.json', { eager: true, import: 'default' }));
  expect(stories.length).toBeGreaterThan(2);
  for (const [path, { age }] of stories) {
    const { ages, from } = lookOf(path.split('/').at(-2)!);
    expect(from ?? Number(ages![0].split('-')[0]), path).toBe(age);
  }
});

/** A game can be silent, but none of these loses its music by accident. A new game has nothing to write here. */
const SOUNDING = [
  'a-sa-place', 'aligne-4', 'asteroides', 'bloc-qui-roule', 'bond-par-bond', 'briques', 'bulles', 'caisses-au-quai', 'cascade', 'cube',
  'dames', 'degringolade', 'demineur', 'dernier-pion', 'dix-par-boite', 'echecs', 'ecris-et-hop', 'envahisseurs', 'flipper', 'jardin-des-nombres',
  'labyrinthe', 'mahjong', 'mot-mystere', 'paires', 'petit-saut', 'poudre-d-escampette', 'reversi', 'serpent', 'solitaire', 'sudoku', 'sur-la-glace',
  'un-chat-par-jardin', 'verger',
];
const SILENT = ['avis-de-beau-temps', 'bac-endormi', 'gare-en-retard', 'theatre-des-ombres'];

it('keeps the look and the music of the games that have one', () => {
  const looks = Object.fromEntries(written);
  expect(SOUNDING).toHaveLength(33);
  expect(Object.keys(looks)).toEqual(expect.arrayContaining([...SOUNDING, ...SILENT]));
  expect(SOUNDING.filter((id) => !looks[id].music)).toEqual([]);
  expect(SILENT.filter((id) => looks[id].music)).toEqual([]);
  // One for each world, the garden having that of the game, and a slower one at the calm pace for the three fastest.
  expect(looks['petit-saut'].music).toBe('sautille');
  expect(looks['petit-saut'].musicAt).toEqual({
    village: 'poudreuse', port: 'abordage', vallee: 'canyon', marche: 'fanfare', midi: 'rivage', toits: 'neons',
    'village calme': 'poudreuse-calme', 'port calme': 'abordage-calme', 'vallee calme': 'canyon-calme', 'marche calme': 'fanfare', 'midi calme': 'rivage', 'toits calme': 'neons',
  });
});

it('shows the button for the sound where something is heard: a music, or only the sounds of the game', () => {
  expect([{ music: 'ruisseau' } as const, { effects: true } as const, {}, undefined].map((look) => isHeardIn({ look }))).toEqual([true, true, false, false]);
  for (const [id, { music, effects }] of written) expect(effects && music, `${id}: effects is for a game without music`).toBeFalsy();
});

it('gives a place its own music when it has one, and the music of the game when it has none', () => {
  const look: GameLook = { music: 'ruisseau', musicAt: { marche: 'fanfare' } };
  expect(worldOf({ look }, 'marche')).toBe('fanfare');
  for (const place of [undefined, 'jardin', 'constructor']) expect(worldOf({ look }, place)).toBe('ruisseau');
  expect([worldOf({}), worldOf({ look: {} }, 'marche')]).toEqual([undefined, undefined]);
});

it('hears the piece of each pinball table at every age', () => {
  const game = { look: flipperLook };
  for (const [table, entry] of Object.entries(RECORDED_LOOPS)) {
    expect(worldOf(game, table)).toBe(table); // no age chosen
    for (const age of AGES) expect(worldOf(game, table, age)).toBe(table);
    expect(flipperLook.music).toBe(entry.fallback);
  }
  expect(worldOf(game, 'autre', '15')).toBe('fanfare');
});

it('hears the music of a place from the age the look says, and the music of the game below it', () => {
  const plain: GameLook = { music: 'fanfare', musicAt: { marche: 'ruisseau' } };
  const look: GameLook = { ...plain, musicFrom: '11-14' };
  for (const age of [undefined, '11-14', '15'] as const) expect(worldOf({ look }, 'marche', age)).toBe('ruisseau');
  for (const age of ['3-6', '7-10'] as const) expect(worldOf({ look }, 'marche', age)).toBe('fanfare');
  expect(worldOf({ look: plain }, 'marche', '3-6')).toBe('ruisseau'); // without musicFrom, every age hears it
});

it('plays at the table with the pawns of the house, unless the game says otherwise', () => {
  expect([placeOf({}), charactersOf({})]).toEqual(['table', 'pawns']);
  expect([placeOf({ look: { place: 'garden' } }), charactersOf({ look: { characters: 'men' } })]).toEqual(['garden', 'men']);
});

it('names in the log of the build a game that says nothing of its look, or not its colour', () => {
  const looks = { '../../games/whole/look.ts': { band: '#1c4a40', since: '0.2.9', ages: ['7-10'] }, '../../games/pale/look.ts': { music: 'jardin' } } as const;
  expect(unsaid(['whole', 'pale', 'silent'], looks)).toEqual([
    expect.stringMatching(/games\/pale\/look\.ts gives no band/), expect.stringMatching(/games\/pale\/look\.ts does not say since/), expect.stringMatching(/games\/pale\/look\.ts does not say for which ages/), expect.stringMatching(/games\/silent\/look\.ts is missing/),
  ]);
});
