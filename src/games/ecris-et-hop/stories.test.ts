import { describe, expect, it, vi } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom, shuffled } from '../../core/random';
import { advance, createRecordingRenderer, createTestContext, frenchFaults, HELP_LIMIT, tap } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { withParts } from '../../core/parts';
import { prepareCover } from '../../shell/catalogue/cover';
import { spokenFaults } from '../../voice/check';
import type { Toy } from '../../gl3d/toys/toy';
import { TOYS } from './art';
import { openBook, storyOf } from './book';
import { fullRound } from './fullRound';
import { sizeOf } from './garden';
import module from './index';
import { BUTTONS, textWidth, trayRect, VIEW } from './layout';
import { createMemory, drawStories, KEY, parseSeen, ROUND, withSeen } from './memory';
import part from './parts/histoires';
import { whole } from './stories/kit';
import { createRound, drawRound, easeOf, isDone, makesSense, piecesOf, start, write } from './rules';
import { compose, ENDING, PASS } from './stage';
import { questionOf } from './questions';
import { fr } from './texts';
import { taskOf } from './voice';
import { bare, joined, type Lang, OBSTACLES, partsOf, THINGS, thingOf, trayOf } from './words';

const LANGS = ['fr', 'en'] as const;
const LEVELS = ['images', 'libre', 'deux'] as const;
const { meta } = module;
const books = whole(part);
const ALL = openBook(...books);
const book = { stories: books.flatMap(({ stories }) => stories), things: { fr: books.flatMap(({ things }) => things.fr), en: books.flatMap(({ things }) => things.en) }, toys: Object.assign({}, ...books.map(({ toys }) => toys)) as Record<string, Toy> };
const IDS = book.stories.map(({ id }) => id);
const middle = (rect: { x: number; y: number; width: number; height: number }) => [rect.x + rect.width / 2, rect.y + rect.height / 2] as const;
const create = (options: Record<string, string>, seed = 1, prepared?: string) => module.create({ ...createTestContext({ seed, meta, options, prepared }), part });
const at = (id: string, lang: Lang, vue = '2d') => create({ langue: lang, vue }, 1, `${id}|${trayOf(lang, id).pieces.join(',')}|0`);
const say = (game: GameInstance, id: string, word: string, lang: Lang) => {
  const { pieces } = trayOf(lang, id);
  for (const part of partsOf(word)) tap(game, ...middle(trayRect(pieces.indexOf(part), pieces.length)));
  tap(game, ...middle(BUTTONS.go));
};
const orders = (pieces: readonly string[]): string[][] => pieces.flatMap((a) => [[a], ...pieces.filter((b) => b !== a).flatMap((b) => [[a, b], ...pieces.filter((c) => c !== a && c !== b).map((c) => [a, b, c])])]);
/** As in rules.test.ts. */
const syllables = (word: string): string[] => {
  const parts = word.match(/[^aeiouyàâéèêëîïôûù]*[aeiouyàâéèêëîïôûù]+(?:[^aeiouyàâéèêëîïôûù]+$)?/g)!;
  for (let i = 1; i < parts.length; i++) {
    const group = /^[^aeiouyàâéèêëîïôûù]*/.exec(parts[i])![0];
    const whole = /(?:ch|ph|gn|th|[bcdfgptv][lr])$/.exec(group)?.[0] ?? group.slice(-1);
    parts[i - 1] += group.slice(0, group.length - whole.length);
    parts[i] = parts[i].slice(group.length - whole.length);
  }
  return parts;
};
/** Two pieces that must not lie on the same tray: they would make a rude or a sad word. */
const NEVER = {
  fr: ['pe-te', 'rot', 'pi-ne', 'bour-bon', 'bour-ré', 'mou-le', 'bi-te', 'cu-le', 'con', 'mer-de', 'pet', 'cul', 'sein'],
  en: ['b-um', 'c-um', 'p-orn', 'c-ock', 'd-ock', 'ch-ink', 'c-oon', 'sh-it', 's-h-at', 'h-ell', 'f-ag', 't-it', 'd-amn', 'cr-ap', 'f-art', 'd-ie', 'k-ill', 'g-un', 'ass'],
};

describe.each(LANGS)('the words of the book in %s', (lang) => {
  it.each(IDS)('%s: every order of one to three pieces gives what is listed, and nothing else gives a thing', (id) => {
    const tray = trayOf(lang, id);
    const all = [...tray.pieces, tray.extra];
    const found: Record<string, Set<string>> = { helps: new Set(), appears: new Set(), real: new Set(), rare: new Set() };
    for (const order of orders(all)) {
      const { kind, word } = write(lang, tray, order);
      found[kind]?.add(word);
    }
    const plain = (list: readonly string[]) => list.map((word) => joined(partsOf(word))).sort();
    expect([...found.helps].sort()).toEqual(plain(tray.helps)); // accents included
    expect([...found.appears].sort()).toEqual(plain(tray.appears));
    expect([...found.real].sort()).toEqual([...tray.real, ...tray.more].sort());
    expect([...found.rare].sort()).toEqual([...tray.rare].sort());
    expect([7, 8]).toContain(tray.pieces.length);
    expect(new Set(all).size).toBe(tray.pieces.length + 1);
    expect(tray.helps.length).toBeGreaterThanOrEqual(2);
    expect(tray.helps.length).toBeLessThanOrEqual(4);
    for (const pair of NEVER[lang]) expect(partsOf(pair).every((part) => all.includes(part)), pair).toBe(false);
    for (const piece of all) {
      expect(piece).toMatch(/^[a-zéèêàâôîûç]+$/);
      expect(textWidth(piece, 26), piece).toBeLessThan(88); // inside its box
    }
  });

  it('are cut as the others: written syllables in French, the first sound and the rest in English', () => {
    for (const id of IDS) {
      const { helps, appears } = trayOf(lang, id);
      for (const dashed of [...helps, ...appears]) {
        if (lang === 'fr') expect(partsOf(dashed)).toEqual(syllables(joined(partsOf(dashed))));
        else expect(dashed).toMatch(/^[^aeiouy-]+-[aeiou][^-]*$/);
      }
    }
  });

  it('have one drawing each, and none is there for nothing', () => {
    const words = THINGS[lang].map(({ word }) => word);
    expect(new Set(words.map(bare)).size).toBe(words.length);
    const written = new Set(ALL.flatMap((id) => [...trayOf(lang, id).helps, ...trayOf(lang, id).appears]).map((dashed) => thingOf(lang, joined(partsOf(dashed)))!.word));
    expect([...written].sort()).toEqual([...words].sort());
    for (const { toy } of THINGS[lang]) expect(TOYS[toy], toy).toBeDefined();
  });

  // Five pieces can have one that makes nothing with the others: only a reader sees which.
  it('leave few useless pieces on each small tray', () => {
    for (const level of LEVELS) {
      for (let i = 0; i < 40; i++) {
        const six = shuffled(createRandom(i), IDS).slice(0, 6);
        const round = createRound(createRandom(i), level, lang, six);
        for (const { pieces, helps, obstacle } of round.trays) {
          expect(pieces.filter((piece) => makesSense(lang, trayOf(lang, obstacle), pieces, piece)).length, `${obstacle} ${pieces}`).toBeGreaterThanOrEqual(Math.min(5, pieces.length - 1));
          expect(helps.filter((word) => partsOf(word).every((part) => pieces.includes(part))).length).toBeGreaterThanOrEqual(2);
        }
      }
    }
  });
});

it('uses every drawing of the book', () => {
  const used = new Set(LANGS.flatMap((lang) => book.things[lang].map(({ toy }) => toy)));
  expect(Object.keys(book.toys).filter((toy) => !used.has(toy))).toEqual([]);
  for (const toy of Object.values(book.toys)) {
    const { left, right, height } = sizeOf(toy);
    expect(left + right, Object.keys(book.toys).find((name) => book.toys[name] === toy)).toBeLessThan(2.1);
    expect(height).toBeGreaterThan(0.6);
    expect(height).toBeLessThan(2);
  }
});

describe('the sentences', () => {
  it('are short, whole, and never say the answer', () => {
    expect(frenchFaults(book.stories.map(({ told }) => told.fr))).toEqual([]);
    for (const { id, told } of book.stories) {
      const answers = LANGS.flatMap((lang) => trayOf(lang, id).helps.map((word) => joined(partsOf(word))));
      expect(spokenFaults({ fr: [told.fr[0]], en: [told.en[0]] }, answers)).toEqual([]);
      for (const lang of LANGS) {
        const [happens, asks, ends] = told[lang];
        expect(`${happens} ${asks}`.length, `${happens} ${asks}`).toBeLessThanOrEqual(HELP_LIMIT);
        expect(ends.length, ends).toBeLessThanOrEqual(HELP_LIMIT);
        expect(asks).toMatch(/\?$/);
        for (const word of answers) expect(asks.toLowerCase().split(/[^\p{L}]+/u), id).not.toContain(word);
      }
      const state = start(createRound(createRandom(1), 'deux', 'fr', [id]));
      expect(taskOf({ state, used: null })).toMatchObject({ fr: [told.fr[0], expect.any(String)], en: [told.en[0], expect.any(String)] });
    }
  });
});

describe('each story', () => {
  it.each(IDS)('%s: every word solves it in its own way, in both views, and it ends', (id) => {
    for (const lang of LANGS) {
      const { helps } = trayOf(lang, id);
      const seen = new Set<string>();
      for (const [turn, word] of helps.entries()) {
        const game = at(id, lang, turn % 2 ? '2d' : '3d');
        advance(game, 1);
        const trouble = picture(game);
        say(game, id, word, lang);
        expect(game.status.value).toContain('Ça marche');
        advance(game, 2);
        const solved = picture(game);
        expect(solved).not.toBe(trouble);
        seen.add(solved);
        advance(game, PASS - 2 + 0.1);
        expect(game.status.value).toBe(storyOf(id)!.told.fr[2]);
        const [r3, still] = [createRecordingRenderer3D(VIEW), createRecordingRenderer3D({ ...VIEW, reducedMotion: true })];
        const parts = new Set<string>();
        for (let i = 0; i < 17; i++) {
          if (turn % 2) parts.add(picture(game));
          else {
            r3.record(game);
            still.record(game);
          }
          advance(game, 0.2);
        }
        if (turn % 2) expect(parts.size).toBeGreaterThan(5);
        advance(game, ENDING - 3.4);
        expect(game.status.value).toBe(questionOf('nuit'));
      }
      expect(seen.size).toBe(helps.length);
    }
  });

  it.each(IDS)('%s: nothing comes out of the scene but by its sides, nor over the pieces', (id) => {
    for (const word of trayOf('fr', id).helps) {
      const game = at(id, 'fr', '2d');
      say(game, id, word, 'fr');
      for (let i = 0; i < (PASS + ENDING - 0.1) / 0.1; i++) {
        const { count } = stageOf(game);
        expect(count, 'actors').toBeLessThan(79);
        advance(game, 0.1);
      }
    }
  });
});
/** What is drawn now. */
const picture = (game: GameInstance, reducedMotion = false) => {
  if (game.render3d) return JSON.stringify(createRecordingRenderer3D({ ...VIEW, reducedMotion }).record(game).shapes().map(({ position, size }) => [position, size].flat().map((value) => value.toFixed(2))));
  const r = createRecordingRenderer({ ...VIEW, reducedMotion });
  game.render(r);
  return JSON.stringify(r.calls.map(({ method, args }) => [method, args]));
};
/** The stage that the last picture used: `compose` writes it again at each frame. */
const stageOf = (game: GameInstance) => {
  picture(game);
  return lastStage;
};
let lastStage: ReturnType<typeof compose>;

vi.mock('./stage', async (load) => {
  const real = await load<typeof import('./stage')>();
  return { ...real, compose: (...args: Parameters<typeof real.compose>) => (lastStage = real.compose(...args)) };
});

describe('a round of the book', () => {
  it('has six different stories, the easy ones first', () => {
    for (const lang of LANGS) {
      for (let seed = 1; seed <= 200; seed++) {
        const ids = drawRound(createRandom(seed), lang, ALL, () => []);
        expect(new Set(ids).size).toBe(ROUND);
        const ease = ids.map((id) => easeOf(trayOf(lang, id)));
        expect(ease).toEqual([...ease].sort((a, b) => a - b));
      }
    }
  });

  it('never brings a story of the last round, nor one already seen, while there are others', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const random = createRandom(seed);
      let seen: readonly string[] = [];
      let last: readonly string[] = [];
      const met = new Set<string>();
      for (let round = 0; round < 12; round++) {
        const fresh = ALL.filter((id) => !seen.includes(id));
        const ids = drawStories((list) => shuffled(random, list), ALL, seen);
        expect(new Set(ids).size).toBe(ROUND);
        expect(ids.filter((id) => last.includes(id))).toEqual([]);
        expect(ids.filter((id) => fresh.includes(id))).toHaveLength(Math.min(ROUND, fresh.length));
        for (const id of ids) {
          seen = withSeen(seen, id, ALL);
          met.add(id);
        }
        last = ids;
        if (round === Math.ceil(ALL.length / ROUND) - 1) expect(met.size, 'all of them are met').toBe(ALL.length);
      }
    }
  });

  it('is played to its end by the script, at each level, in both languages and both views', () => {
    for (const level of LEVELS) {
      for (const langue of LANGS) {
        for (let seed = 1; seed <= 6; seed++) {
          const game = create({ niveau: level, langue, vue: seed % 2 ? '3d' : '2d' }, seed);
          for (const { x, y, says, then } of fullRound(seed, level, langue, part)) {
            tap(game, x * VIEW.width, y * VIEW.height);
            expect(game.status.value).toBe(says);
            for (let i = 0; then && i < 30 && game.status.value !== then; i++) advance(game, 0.1);
            if (then) expect(game.status.value).toBe(then);
            if (then) advance(game, 0.3);
          }
          advance(game, 3);
          expect(game.outcome.value?.message).toContain('6 étoiles sur 6.');
        }
      }
    }
  });

  it('begins with the boat on the picture of the game', () => {
    expect(prepareCover(withParts(module, () => part)).game.status.value).toMatch(/bateau.*Ça marche/i);
  });

  it('starts at the first story again for the second snail, that asks for another idea', () => {
    const state = start(createRound(createRandom(1), 'deux', 'fr', IDS.slice(0, 6)));
    expect(piecesOf(state)).toHaveLength(trayOf('fr', IDS[0]).pieces.length);
    expect(isDone(state)).toBe(false);
    expect([questionOf(IDS[0]), questionOf(IDS[0], true)]).toEqual([book.stories[0].told.fr.slice(0, 2).join(' '), fr.other]);
  });
});

describe('the memory', () => {
  const shelf = () => {
    const kept = new Map<string, string>();
    return { kept, storage: () => ({ getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) }) as unknown as Storage };
  };
  it('is one small entry, written story by story', () => {
    const { kept, storage } = shelf();
    const memory = createMemory(storage);
    expect(memory.of(1)).toEqual([]);
    for (const id of ALL) memory.add(id, ALL);
    expect([...kept.keys()]).toEqual([KEY]);
    expect(createMemory(storage).of(2)).toHaveLength(ROUND);
    expect(kept.get(KEY)!.length).toBeLessThan(400);
  });
  it('gives the same stories to the same round, and the new ones to the next', () => {
    const memory = createMemory(shelf().storage);
    expect(memory.of(0.5)).toEqual([]);
    memory.add('mur', ALL);
    expect([memory.of(0.5), memory.of(0.6)]).toEqual([[], ['mur']]);
  });
  it('reads nothing but names, and keeps those that it does not know', () => {
    for (const text of [null, '', '{', '[]', 'null', '{"seen":4}']) expect(parseSeen(text)).toEqual([]);
    expect(parseSeen('{"seen":["mur",3,"mur","later"]}')).toEqual(['mur', 'later']);
    expect(withSeen(['later', 'mur'], 'nuit', ALL)).toEqual(['later', 'mur', 'nuit']);
  });
  it('is not needed to play', () => {
    const memory = createMemory(() => { throw new Error('refused'); });
    memory.add('mur', ALL);
    expect(memory.of(1)).toEqual([]);
    expect(OBSTACLES.every((id) => ALL.includes(id))).toBe(true);
  });
});
