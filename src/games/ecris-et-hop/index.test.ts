import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import { advance, checkTutorial, createInSession, createRecordingRenderer, createTestContext, frenchFaults, press, sentencesOf, tap } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { fullRound } from './fullRound';
import module, { tutorialOf } from './index';
import { BUTTONS, LETTERS, RAIL, railRects, rowsOf, same, type Target, targetAt, textWidth, trayRect, VIEW } from './layout';
import { createRound, hop, isDone, isWon, type Level, outlined, pick, piecesOf, start, type State, wanted, wordsOf, write } from './rules';
import { en, fr } from './texts';
import { joined, type Lang, OBSTACLES, partsOf, THINGS, TRAYS, trayOf } from './words';

const { meta } = module;
const LEVELS = ['images', 'libre', 'deux'] as const;
const LANGS = ['fr', 'en'] as const;
const create = (options: Record<string, string>, seed = 1, prepared?: string) => module.create(createTestContext({ seed, meta, options, prepared }));
const middle = (rect: { x: number; y: number; width: number; height: number }) => [rect.x + rect.width / 2, rect.y + rect.height / 2] as const;
const seconds = (game: GameInstance, limit: number) => advance(game, limit) / 60;
/** A game in front of an obstacle, with the pieces in the order of the content. */
const at = (obstacle: (typeof OBSTACLES)[number], lang: Lang = 'fr', vue = '3d') => create({ langue: lang, vue }, 1, `${obstacle}|${trayOf(lang, obstacle).pieces.join(',')}|0`);
const touchPieces = (game: GameInstance, word: string, pieces: readonly string[]) => {
  for (const part of partsOf(word)) tap(game, ...middle(trayRect(pieces.indexOf(part), pieces.length)));
};
const say = (game: GameInstance, obstacle: (typeof OBSTACLES)[number], word: string, lang: Lang = 'fr') => {
  touchPieces(game, word, trayOf(lang, obstacle).pieces);
  tap(game, ...middle(BUTTONS.go));
  return game.status.value;
};
const said = (game: GameInstance) => {
  const r = createRecordingRenderer(VIEW);
  game.render(r);
  return r.calls.flatMap((call) => (call.method === 'text' ? [String(call.args[0])] : []));
};

describe('a full round', () => {
  it.each(LEVELS)('ends at level %s by touch, in both languages and both views', (level) => {
    for (const langue of LANGS) {
      for (let seed = 1; seed <= 10; seed++) {
        const game = create({ niveau: level, langue, vue: seed % 2 ? '3d' : '2d' }, seed);
        for (const { x, y, says, then } of fullRound(seed, level, langue)) {
          tap(game, x * VIEW.width, y * VIEW.height);
          expect(game.status.value).toBe(says);
          if (then) advance(game, 3);
          if (then) expect(game.status.value).toBe(then);
        }
        advance(game, 3);
        expect(game.outcome.value?.result).toBe('won');
        expect(game.outcome.value?.message).toContain(`6 étoiles sur 6. Tu as écrit ${level === 'deux' ? 12 : 11} mots`);
      }
    }
  });

  it('is played by the script of the browser in less than 50 seconds, animations included', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const game = create({}, seed);
      let time = 0;
      for (const { x, y, then } of fullRound(seed, 'libre', 'fr')) {
        tap(game, x * VIEW.width, y * VIEW.height);
        time += 0.3; // the browser
        for (let i = 0; then && i < 50 && game.status.value !== then; i++) time += seconds(game, 0.1);
      }
      time += seconds(game, 3);
      expect(game.outcome.value?.result).toBe('won');
      expect(game.score.value).toBe(6);
      expect(time).toBeLessThan(50);
    }
  });

  it.each(LEVELS)('ends at level %s by keyboard alone', (level) => {
    const seed = 6;
    const game = create({ niveau: level }, seed);
    let state = start(createRound(createRandom(seed), level, 'fr'));
    while (!isDone(state)) {
      const pieces = piecesOf(state);
      const rows = rowsOf(pieces.length);
      press(game, 'down'); // shows the outline on the first piece
      let [row, column] = [0, 0];
      const go = (target: Target) => {
        const to = rows.findIndex((targets) => targets.some((one) => same(one, target)));
        while (row !== to) {
          press(game, to > row ? 'down' : 'up');
          const next = row + (to > row ? 1 : -1);
          column = Math.round((column * (rows[next].length - 1)) / (rows[row].length - 1));
          row = next;
        }
        while (!same(rows[row][column], target)) {
          press(game, 'right');
          column = (column + 1) % rows[row].length;
        }
        press(game, 'primary');
      };
      for (const part of partsOf(wanted(state))) {
        const index = pieces.indexOf(part);
        go({ kind: 'piece', index });
        state = pick(state, index)!;
      }
      go({ kind: 'go' });
      state = hop(state).state;
      expect(game.status.value).toContain('Ça marche');
      advance(game, 4);
    }
    advance(game, 2);
    expect(game.outcome.value?.result).toBe('won');
  });

  it('says every way past every obstacle, and always lets the snail through', () => {
    for (const lang of LANGS) {
      for (const { obstacle, helps } of TRAYS[lang]) {
        for (const word of helps) {
          const game = at(obstacle, lang);
          expect(say(game, obstacle, word, lang)).toContain('Ça marche');
          const r3 = createRecordingRenderer3D(VIEW);
          for (let i = 0; i < 28; i++) {
            r3.record(game);
            advance(game, 0.1);
          }
          expect(game.status.value).toBe(fr.obstacles.nuit);
        }
      }
    }
  });
});

it('takes no piece of the next obstacle with a finger that was there before the key, and lets the last one end the round', () => {
  const create = (options: Record<string, string>, seed: number) => createInSession(module, { seed, options });
  for (const level of LEVELS) {
    for (let seed = 1; seed <= 6; seed++) {
      const taps = fullRound(seed, level, 'fr');
      for (const last of [taps.findIndex(({ then }) => then), taps.length - 1]) {
        const [game, twin] = [create({ niveau: level }, seed), create({ niveau: level }, seed)];
        const { length } = piecesOf(start(createRound(createRandom(seed), level, 'fr')));
        const [x, y] = middle(trayRect(0, length));
        for (const one of [game, twin]) {
          for (const at of taps.slice(0, last)) {
            tap(one, at.x * VIEW.width, at.y * VIEW.height);
            if (at.then) advance(one, 3);
          }
          if (one === game) one.input({ type: 'pointer', phase: 'down', x, y });
          const random = createRandom(9);
          for (let i = 0; i < 500 && one.status.value !== fr.atButton(fr.go); i++) press(one, (['up', 'down', 'left', 'right'] as const)[Math.floor(random() * 4)]);
          press(one, 'primary');
          expect(one.status.value).toBe(taps[last].says);
          advance(one, 4);
          expect(one.status.value).toBe(taps[last].then);
          if (one === game) one.input({ type: 'pointer', phase: 'up', x, y });
          advance(one, 3);
        }
        expect(said(game)).toEqual(said(twin));
        if (last === taps.length - 1) {
          expect(game.outcome.value?.result).toBe('won');
          expect(game.outcome.value).toEqual(twin.outcome.value);
          continue;
        }
        tap(game, ...middle(BUTTONS.go));
        expect(game.status.value).toBe(fr.empty);
      }
    }
  }
});

describe('mistakes', () => {
  it('shows what was really written, and the snail still waits', () => {
    const game = at('riviere');
    const { score: { value: before } } = game;
    expect(say(game, 'riviere', 'ca-deau')).toBe('Un cadeau ! Mais pour passer ?');
    expect(said(game)).toContain('cadeau');
    advance(game, 0.5);
    expect(say(game, 'riviere', 'ca-deau')).toBe(fr.again);
    advance(game, 0.5);
    expect(game.score.value).toBe(before);
    expect(say(game, 'riviere', 'ba-teau')).toBe('Un bateau ! Ça marche.');
    advance(game, 4);
    expect(game.score.value).toBe(before); // the snail goes past, without the star
    expect(game.status.value).toBe(fr.obstacles.nuit);
  });

  it('shows the star of an obstacle passed without a wrong word', () => {
    const star = (...words: string[]) => {
      const game = at('riviere');
      for (const word of words) {
        say(game, 'riviere', word);
        advance(game, 1);
      }
      const r = createRecordingRenderer(VIEW);
      game.render(r);
      return [game.score.value, r.calls.filter(({ method, args }) => method === 'poly' && (args[0] as readonly number[]).length === 8).length];
    };
    expect([star('ba-teau'), star('ca-deau'), star('ca-deau', 'ba-teau')]).toEqual([[1, 10], [0, 0], [0, 0]]);
  });

  it('says once that one piece is not enough when it is a word: the star is still there, and the piece too', () => {
    const game = at('pluie');
    const { pieces } = trayOf('fr', 'pluie');
    expect(say(game, 'pluie', 'mai')).toBe('Il me faut deux ou trois morceaux.');
    expect(game.hint!.value).toBe('');
    touchPieces(game, 'son', pieces); // after "mai", still on the rail
    tap(game, ...middle(BUTTONS.go));
    expect(game.status.value).toBe('Une maison ! Ça marche.');
    expect(game.score.value).toBe(1);
    const twice = at('pluie');
    say(twice, 'pluie', 'son');
    tap(twice, ...middle(BUTTONS.go));
    expect(twice.status.value).toBe(fr.real);
    advance(twice, 1);
    say(twice, 'pluie', 'mai-son');
    expect(twice.score.value).toBe(0);
  });

  it('gives at the second level a picture after a mistake, as its name says, and none before', () => {
    const thought = (niveau: Level, wrong: boolean) => {
      const game = create({ niveau, vue: '2d' }, 4);
      const state = start(createRound(createRandom(4), niveau, 'fr'));
      const pieces = piecesOf(state);
      const first = pieces.indexOf(partsOf(wanted(state))[0]);
      const other = pieces.findIndex((piece, i) => i !== first && write('fr', state.round.trays[0], [pieces[first], piece]).kind === 'nothing');
      if (wrong) for (const rect of [trayRect(first, pieces.length), trayRect(other, pieces.length), BUTTONS.go]) tap(game, ...middle(rect));
      if (wrong) expect(game.status.value).toBe(fr.nothing);
      advance(game, 3);
      const r = createRecordingRenderer(VIEW);
      game.render(r);
      // The paper over the snail, where the thing wanted is drawn in one colour.
      return r.calls.some(({ method, args }) => method === 'rect' && args[0] === 8 && args[1] === 26 && args[3] === 76);
    };
    expect(meta.options![0].choices.map(({ label }) => label)).toEqual(['Avec des images', 'Image après une erreur', 'Avec plus de morceaux']);
    expect([thought('images', false), thought('libre', false), thought('libre', true)]).toEqual([true, false, true]);
  });

  it('says that "ca" alone is nothing', () => {
    expect(say(at('riviere'), 'riviere', 'ca')).toBe(fr.nothing);
    expect(say(at('route'), 'route', 'ca')).toBe(fr.nothing);
  });

  it('adds the accent that was missing, then says what is written', () => {
    const game = at('riviere');
    expect(say(game, 'riviere', 'cha-teau')).toBe('Château : il lui fallait son accent.');
    expect(said(game)).toContain('chateau');
    advance(game, 1);
    expect(said(game)).toContain('château');
    advance(game, 1.6);
    expect(game.status.value).toBe('Un château ! Mais pour passer ?');
  });

  it('reads again what is not a word, points to the right for a word read backwards, and writes a real word on a cloud', () => {
    const game = at('riviere');
    expect(say(game, 'riviere', 'ba-peau')).toBe(fr.nothing);
    expect(game.hint!.value).toBe(fr.hint);
    advance(game, 0.2);
    const lit = () => {
      const r = createRecordingRenderer(VIEW);
      game.render(r);
      return r.calls.length;
    };
    expect(lit()).toBeGreaterThan(0);
    advance(game, 1.5);
    expect(say(game, 'riviere', 'teau-ba')).toBe(fr.backwards);
    advance(game, 2);
    expect(say(game, 'riviere', 'peau')).toBe(fr.alone);
    tap(game, ...middle(BUTTONS.go));
    expect(game.status.value).toBe(fr.real);
    expect(said(game).filter((text) => text === 'peau')).toHaveLength(2);
  });

  it('says that a rare word is rare', () => {
    const game = at('riviere');
    expect(say(game, 'riviere', 'ca-cha')).toBe(fr.rare);
    expect(said(game).filter((text) => text === 'cacha')).toHaveLength(1);
  });

  it('lets fall the accent that was missing, and no other', () => {
    const falling = (obstacle: 'mur' | 'riviere', word: string) => {
      const game = at(obstacle);
      say(game, obstacle, word);
      advance(game, 0.2);
      return said(game).filter((text) => /^[^a-zé]$/.test(text));
    };
    expect(falling('riviere', 'cha-teau')).toEqual(['^']);
    expect(falling('mur', 'de-cor')).toEqual(['´']);
  });

  it('puts a piece back from the rail or from its nest, says why a fourth one stays, and clears', () => {
    const game = at('riviere');
    const pieces = trayOf('fr', 'riviere').pieces;
    touchPieces(game, 'ba-teau-ra-deau', pieces);
    expect(game.status.value).toBe(fr.full);
    const rects = railRects(['ba', 'teau', 'ra']);
    tap(game, ...middle(rects[2]));
    touchPieces(game, 'teau', pieces); // its empty nest gives it back
    tap(game, ...middle(BUTTONS.go));
    expect(game.status.value).toBe(fr.nothing); // "ba" alone
    advance(game, 1);
    tap(game, ...middle(BUTTONS.go));
    expect(game.status.value).toBe(fr.empty);
    touchPieces(game, 'ba', pieces);
    tap(game, ...middle(BUTTONS.clear));
    tap(game, ...middle(BUTTONS.go));
    expect(game.status.value).toBe(fr.empty);
    press(game, 'secondary');
    expect(game.status.value).toBe(fr.empty);
  });

  it('puts the first piece in place after enough wrong words', () => {
    const game = at('riviere');
    for (let i = 0; i < 3; i++) {
      say(game, 'riviere', 'ba-peau');
      advance(game, 2);
    }
    touchPieces(game, 'teau', trayOf('fr', 'riviere').pieces);
    tap(game, ...middle(BUTTONS.go));
    expect(game.status.value).toBe('Un bateau ! Ça marche.');
  });
});

it('says what the arrows of the keyboard point at, without what it could make, and nothing of it to a finger', () => {
  const game = at('riviere'); // ba teau ra deau, then ca not cha peau
  const after = (action: Parameters<typeof press>[1]) => (press(game, action), game.status.value);
  expect((['right', 'right', 'left', 'left', 'down', 'down', 'left', 'down', 'up'] as const).map(after)).toEqual([
    'Morceau « ba ».', 'Morceau « teau ».', 'Morceau « ba ».', 'Morceau « deau ».', 'Morceau « peau ».', 'Bouton Hop !', 'Bouton Effacer.', 'Bouton Effacer.', 'Morceau « ca ».',
  ]);
  after('up');
  expect(after('primary')).toBe(fr.obstacles.riviere);
  after('right');
  expect(after('left')).toBe('Morceau « ba », déjà dans le mot.');
  for (const first of ['left', 'right', 'up', 'down'] as const) {
    const fresh = at('riviere');
    press(fresh, first);
    expect(fresh.status.value).toBe('Morceau « ba ».');
  }
  const touched = at('riviere');
  touchPieces(touched, 'teau', trayOf('fr', 'riviere').pieces);
  expect(touched.status.value).toBe(fr.obstacles.riviere);
});

it('plays the tutorial of each language on pieces of that language', () => {
  for (const t of [fr, en]) {
    const steps = tutorialOf(t);
    expect(checkTutorial({ ...module, meta: { ...meta, tutorial: steps } })).toEqual([]);
    // The piece named by the sentence is the one that is pointed at.
    for (const [i, { text, start: { options, prepared } = {}, target }] of steps.entries()) {
      const [obstacle, list] = prepared!.split('|');
      const pieces = list.split(',');
      expect(options).toEqual({ langue: t.lang });
      expect([...pieces].sort()).toEqual([...trayOf(t.lang, obstacle as 'mur').pieces].sort());
      const named = /(?:touche|tap) [«“] ?([^ »”]+)/.exec(text)![1];
      if (i !== 2) expect(target).toEqual(trayRect(pieces.indexOf(named), pieces.length));
    }
  }
});

it('completes the tutorial by touch and by keyboard', () => {
  expect(checkTutorial(module)).toEqual([]);
  const done: string[] = [];
  const step = (index: number) => {
    const { options, prepared } = meta.tutorial![index].start!;
    return module.create({ ...createTestContext({ meta, options }), prepared, did: (action) => done.push(action) });
  };
  const first = step(0);
  for (const key of ['down', 'right', 'primary'] as const) press(first, key);
  const second = step(1);
  for (const key of ['down', 'down', 'primary'] as const) press(second, key);
  const third = step(2);
  for (const key of ['down', 'down', 'down', 'right', 'primary'] as const) press(third, key);
  const fourth = step(3);
  for (const key of ['down', 'down', 'primary'] as const) press(fourth, key);
  expect(done).toEqual(['start', 'word', 'hop', 'word']);
  // Another piece is no beginning of a word that helps, and "bapeau" is no word: the step waits, however long.
  const wrong = step(0);
  tap(wrong, ...middle(trayRect(0, 8)));
  advance(wrong, 3);
  const other = step(1);
  tap(other, ...middle(trayRect(6, 8)));
  advance(other, 3);
  expect(done).toHaveLength(4);
});

describe('layout', () => {
  it('gives every piece and button 44 units, inside the screen, and finds it under the finger', () => {
    for (const count of [5, 7, 8, 9]) {
      for (let index = 0; index < count; index++) {
        const rect = trayRect(index, count);
        expect(Math.min(rect.width, rect.height)).toBeGreaterThanOrEqual(44);
        expect(rect.x).toBeGreaterThanOrEqual(6);
        expect(rect.x + rect.width).toBeLessThanOrEqual(VIEW.width - 5.99);
        expect(targetAt(...middle(rect), count, [])).toEqual({ kind: 'piece', index });
      }
    }
    for (const kind of ['clear', 'go'] as const) expect(targetAt(...middle(BUTTONS[kind]), 8, [])).toEqual({ kind });
    expect(targetAt(168, RAIL.y + 25, 8, [])).toBeNull();
    const y = RAIL.y + 25;
    expect([20, 168, 310].map((x) => targetAt(x, y, 8, ['b', 'r', 'idge']))).toEqual([0, 1, 2].map((index) => ({ kind: 'slot', index })));
  });

  it('holds the letters of every piece, and every word of three pieces on the rail', () => {
    for (const lang of LANGS) {
      for (const { pieces, extra } of TRAYS[lang]) {
        const all = [...pieces, extra];
        for (const piece of all) expect(textWidth(piece, 22), piece).toBeLessThan(trayRect(0, all.length).width - 4);
        const wide = [...all].sort((a, b) => textWidth(b, LETTERS) - textWidth(a, LETTERS)).slice(0, 3);
        const rects = railRects(wide);
        expect(rects[0].x).toBeGreaterThan(RAIL.x);
        expect(rects[2].x + rects[2].width).toBeLessThan(RAIL.x + RAIL.width);
      }
    }
  });
});

describe('drawing', () => {
  it('puts the pieces in place at once with less movement, in both views', () => {
    for (const vue of ['2d', '3d']) {
      const game = at('riviere', 'fr', vue);
      const letters = (reducedMotion: boolean) => {
        const r = createRecordingRenderer({ ...VIEW, reducedMotion });
        game.render(r);
        const { args } = r.calls.find(({ method, args: [text] }) => method === 'text' && text === 'ba')!;
        return [args[1], args[2], args[3]];
      };
      const solid = () => {
        const r3 = createRecordingRenderer3D({ ...VIEW, reducedMotion: true }).record(game);
        return JSON.stringify(r3.shapes());
      };
      const nest = letters(true);
      touchPieces(game, 'ba', trayOf('fr', 'riviere').pieces);
      const [rail, first] = [letters(true), vue === '3d' ? solid() : ''];
      expect(rail).not.toEqual(nest);
      expect(rail[1]).toBe(RAIL.y + (vue === '2d' ? 23 : 25));
      expect(letters(false)).toEqual(nest); // it has just started
      advance(game, 1);
      expect(letters(true)).toEqual(rail);
      if (vue === '3d') expect(solid()).toBe(first);
    }
  });

  it('shows in the garden everything that was written, however much it is', () => {
    for (const lang of LANGS) {
      for (const vue of ['2d', '3d']) {
        const game = create({ niveau: 'deux', langue: lang, vue }, 5);
        let state = start(createRound(createRandom(5), 'deux', lang));
        const writes = (word: string) => {
          const pieces = piecesOf(state);
          tap(game, ...middle(BUTTONS.clear));
          for (const slot of state.picked) void slot, tap(game, ...middle(railRects(state.picked.map((i) => pieces[i]))[0]));
          state = { ...state, picked: [] };
          for (const part of partsOf(word)) {
            tap(game, ...middle(trayRect(pieces.indexOf(part), pieces.length)));
            state = pick(state, pieces.indexOf(part))!;
          }
          tap(game, ...middle(BUTTONS.go));
          state = hop(state).state;
          advance(game, 2.7);
        };
        const { trays } = state.round;
        for (const { helps, appears } of trays) for (const word of [...appears.slice(0, 2), helps[0], ...appears.slice(2), helps[1]]) writes(word);
        expect(isDone(state)).toBe(true);
        expect(state.written.length).toBeGreaterThan(18);
        advance(game, 1.6);
        expect(game.outcome.value).toBeNull();
        for (const { word } of state.written) expect(said(game)).toContain(word);
        if (vue === '2d') continue;
        const { triangles, drawCalls } = createRecordingRenderer3D(VIEW).record(game).stats();
        expect(triangles).toBeLessThan(60_000);
        expect(drawCalls).toBeLessThanOrEqual(40);
      }
    }
  });

  it.each(LEVELS)('level %s stays within 60,000 triangles and 40 draws, and changes nothing', (level) => {
    for (let seed = 1; seed <= 3; seed++) {
      const game = create({ niveau: level }, seed);
      for (const { x, y, then } of fullRound(seed, level, 'fr')) {
        tap(game, x * VIEW.width, y * VIEW.height);
        for (let i = 0; i < (then ? 6 : 1); i++) {
          advance(game, 0.6);
          const r3 = createRecordingRenderer3D(VIEW).record(game);
          const first = JSON.stringify(r3.shapes());
          expect(JSON.stringify(r3.record(game).shapes())).toBe(first);
          expect(r3.stats().triangles).toBeLessThan(60_000);
          expect(r3.stats().drawCalls).toBeLessThanOrEqual(40);
        }
      }
    }
  });

  it('writes nothing smaller than 12 units, in both views', () => {
    for (const vue of ['2d', '3d']) {
      const game = at('mur', 'fr', vue);
      say(game, 'mur', 'sa-la-de');
      const r = createRecordingRenderer(VIEW);
      game.render(r);
      for (const call of r.calls) if (call.method === 'text') expect(call.args[3]).toBeGreaterThanOrEqual(12);
    }
  });
});

it('keeps every status within 38 characters, and the helps within 60, in both languages', () => {
  for (const t of [fr, en]) {
    const statuses = [
      ...Object.values(t.obstacles), t.real, t.rare, t.nothing, t.backwards, t.again, t.accent('château'), t.empty, t.alone, t.full, t.second, t.arrived,
      ...LANGS.flatMap((lang) => TRAYS[lang].flatMap(({ pieces, extra }) => [...pieces, extra].map((piece) => t.atPiece(piece, true)))), t.atButton(t.clear), t.atButton(t.go),
      ...LANGS.flatMap((lang) => THINGS[lang].map((thing) => t.helps(thing, lang))),
      ...LANGS.flatMap((lang) => THINGS[lang].filter(({ word }) => TRAYS[lang].some(({ appears }) => appears.some((one) => write(lang, trayOf(lang, 'riviere'), partsOf(one)).word === word))).map((thing) => t.appears(thing, lang))),
    ];
    for (const status of statuses) expect(status.length, status).toBeLessThanOrEqual(38);
    for (const help of [t.hint, ...sentencesOf(t.tutorial).map(({ text }) => text)]) expect(help.length, help).toBeLessThanOrEqual(60);
    expect(Object.keys(t)).toEqual(Object.keys(fr));
    // The sentences with a word: src/shell/helpWords.test.ts sees the rest, as for every game.
    if (t === fr) expect(frenchFaults([statuses, t.won(['bateau', 'vélo'], 1, 6), t.won(['bateau', 'vélo'], 0, 6)])).toEqual([]);
  }
  expect(fr.won(['bateau', 'cadeau', 'échelle', 'lampe', 'étoile', 'vélo'], 5, 6)).toBe('L’escargot est arrivé ! 5 étoiles sur 6. Tu as écrit 6 mots : bateau, cadeau, échelle, lampe, étoile, vélo.');
  expect(fr.won(['bateau', 'vélo'], 0, 6)).toBe('L’escargot est arrivé ! Tu as écrit 2 mots : bateau, vélo.');
  expect(en.helps(THINGS.fr[0], 'fr')).toBe('“Bateau”! It works.');
});

/**
 * A child, 0.4 s from thought to finger: often writes the word at once; otherwise finds its first piece and guesses the next one, or
 * turns it round. An outline over the snail helps, and so does a first piece in its place.
 */
function child(seed: number, level: Level, lang: Lang, knows: number) {
  const game = create({ niveau: level, langue: lang }, seed);
  const random = createRandom(seed + 1000);
  let state: State = start(createRound(createRandom(seed), level, lang));
  let time = 0;
  while (!isDone(state)) {
    if (time > 900) break;
    time += seconds(game, 2); // looks, and reads the pieces
    const pieces = piecesOf(state);
    const goal = partsOf(wanted(state)).map((part) => pieces.indexOf(part));
    const chance = knows + (outlined(state).length > 0 && level !== 'images' ? 0.15 : 0) + (state.picked.length > 0 ? 0.15 : 0);
    let word = goal;
    if (random() >= chance) word = random() < 0.2 ? [...goal].reverse() : [goal[0], Math.floor(random() * pieces.length)];
    word = [...new Set(word)];
    if (state.picked.length > 0 && word[0] !== state.picked[0]) word = goal;
    for (const index of word) {
      if (state.picked.includes(index)) continue;
      tap(game, ...middle(trayRect(index, pieces.length)));
      state = pick(state, index)!;
      time += seconds(game, 0.7);
    }
    tap(game, ...middle(BUTTONS.go));
    const { state: after, answer } = hop(state);
    state = after;
    time += seconds(game, answer.kind === 'helps' ? 3.2 : 1.6);
  }
  time += seconds(game, 2);
  expect(game.score.value).toBe(state.stars);
  return { time, state, done: game.outcome.value !== null, won: game.outcome.value?.result === 'won' };
}

it('is finished by every child, sooner or later', () => {
  const knows = { images: 0.7, libre: 0.6, deux: 0.6 };
  for (const lang of LANGS) {
    for (const level of LEVELS) {
      const rounds = Array.from({ length: 50 }, (_, seed) => child(seed, level, lang, knows[level]));
      const mean = (get: (round: (typeof rounds)[number]) => number) => rounds.reduce((sum, one) => sum + get(one), 0) / rounds.length;
      const share = mean(({ done }) => (done ? 1 : 0));
      console.log(
        `ecris-et-hop ${lang} ${level}: finished ${Math.round(share * 100)} %, ${mean(({ time }) => time).toFixed(0)} s, first try ${Math.round((100 * mean(({ state }) => state.firstTry)) / mean(({ state }) => state.served))} %, ${mean(({ state }) => state.tries).toFixed(1)} words for ${wordsOf(rounds[0].state.round)}, won ${Math.round(100 * mean(({ won }) => (won ? 1 : 0)))} %`,
      );
      expect(share).toBe(1);
      // A minute and a half to two minutes.
      expect(mean(({ time }) => time)).toBeGreaterThan(85);
      expect(mean(({ time }) => time)).toBeLessThan(125);
    }
  }
  expect(joined(['ba', 'teau'])).toBe('bateau');
});

/** Plays in the real game, word after word, until the garden: `words` gives the pieces to touch, by their index, once those in place are taken back. */
function robot(seed: number, level: Level, lang: Lang, words: (state: State, random: () => number) => readonly number[]) {
  const game = create({ niveau: level, langue: lang, vue: '2d' }, seed);
  const random = createRandom(seed + 1000);
  let state: State = start(createRound(createRandom(seed), level, lang));
  for (let tries = 0; !isDone(state) && tries < 2000; tries++) {
    for (const index of words(state, random)) {
      if (state.picked.includes(index)) continue;
      tap(game, ...middle(trayRect(index, piecesOf(state).length)));
      state = pick(state, index) ?? state;
    }
    tap(game, ...middle(BUTTONS.go));
    state = hop(state).state;
    // The end of what was read again, or of the way past.
    advance(game, 3);
  }
  advance(game, 3);
  expect(game.score.value).toBe(state.stars);
  return { result: game.outcome.value?.result, won: isWon(state) };
}

/** Two pieces by chance, then "Hop !"; three now and then once two were not enough, as some words need three. */
const chance = (state: State, random: () => number) => {
  const { length } = piecesOf(state);
  const size = state.misses > 0 && random() < 0.5 ? 3 : 2;
  const word = new Set(state.picked);
  while (word.size < size) word.add(Math.floor(random() * length));
  return [...word];
};
/** Knows the answer, and is wrong one time in five. */
const pupil = (state: State, random: () => number) => {
  const pieces = piecesOf(state);
  const goal = partsOf(wanted(state)).map((part) => pieces.indexOf(part));
  if (state.picked.length > 0 || random() >= 0.2) return goal;
  const useful = (word: readonly number[]) => write(state.round.lang, state.round.trays[state.at], word.map((i) => pieces[i])).kind === 'helps';
  const others = pieces.map((_, i) => [goal[0], i]).filter((word) => word[1] !== goal[0] && !useful(word));
  return others[Math.floor(random() * others.length)];
};

describe.each(LANGS)('robots in %s', (lang) => {
  it.each(LEVELS)('chance does not win level %s, and a child of six who is wrong one time in five does', (level) => {
    const share = (words: typeof chance, rounds: number) => {
      const all = Array.from({ length: rounds }, (_, seed) => robot(seed, level, lang, words));
      // Everybody comes to the garden, and only the stars tell who has won.
      for (const { result, won } of all) expect(result).toBe(won ? 'won' : 'finished');
      return all.filter(({ won }) => won).length / rounds;
    };
    const [lucky, able] = [share(chance, 100), share(pupil, 100)];
    console.log(`ecris-et-hop ${lang} ${level}: chance wins ${(lucky * 100).toFixed(1)} % of 100 rounds, a child wrong one time in five ${(able * 100).toFixed(0)} % of 100; all finished`);
    expect(lucky).toBeLessThan(0.1);
    expect(able).toBeGreaterThan(0.9);
  }, 30_000);
});
