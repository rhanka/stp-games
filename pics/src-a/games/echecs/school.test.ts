import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Moment } from '../../core/teacher';
import { advance, createRecordingRenderer, createTestContext, darkTestTheme, frenchFaults, press, tap, testTheme } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { ChessGame } from './game';
import module from './index';
import { LESSON_BUTTONS, LESSON_PLATE, SQUARE, squarePosition } from './layout';
import { LESSON_IDS, LESSONS } from './lessons';
import createSchool from './parts/apprendre';
import { material, judge } from './facts';
import { Match, WHITE, moveFrom, moveTo, squareFrom, squareName } from './rules';
import { movesOf, type School } from './school';
import { en, fr, LINES, texts } from './stories/school';
import { createStore, STORAGE_KEY, store } from './store';

const { meta } = module;
const start = (lecon = 'suite', options: Record<string, string> = {}) =>
  new ChessGame({ ...createTestContext({ meta, options: { mode: 'apprendre', lecon, vue: '2d', ...options } }), part: createSchool }) as ChessGame & { school: School };
const button = (game: ChessGame, index: number) => {
  const { x, y, width, height } = LESSON_BUTTONS[index];
  tap(game, x + width / 2, y + height / 2);
};
const touch = (game: ChessGame, name: string) => {
  const { x, y } = squarePosition(squareFrom(name), WHITE);
  tap(game, x + SQUARE / 2, y + SQUARE / 2);
};
const play = (game: ChessGame, move: string) => {
  touch(game, move.slice(0, 2));
  touch(game, move.slice(2));
};
const to = (game: ChessGame & { school: School }, step: number) => {
  for (let guard = 0; Number(game.chapter!.value.count.split('/')[0]) < step && guard < 40; guard++) {
    if (game.school.phase === 'try') solveOnce(game);
    else button(game, 1);
    advance(game, 0.5);
  }
};
/** Asks for the three helps, then plays the move that is shown. */
const solveOnce = (game: ChessGame & { school: School }) => {
  for (let help = 0; help < 3 && game.school.buttons[0]; help++) {
    button(game, 0);
    advance(game, 0.6); // a long mate is worked out over several frames
  }
  const { from, to: goal } = game.school.arrow!;
  play(game, squareName(from) + squareName(goal));
  advance(game, 1);
};
const drawn = (game: ChessGame, dark = false) => {
  const r = createRecordingRenderer(meta.view);
  game.render(dark ? { ...r, theme: darkTestTheme } : r);
  return r;
};
const forget = () => { for (const id of LESSON_IDS) store.keep(id, 0); };
afterEach(forget);

describe('a lesson', () => {
  it('shows, helps, then lets the pupil find', () => {
    const game = start('tour');
    expect(game.chapter!.value).toEqual({ name: 'La tour', count: '1/6' });
    expect(game.school.text).toBe('La tour est en d4 : colonne d, rangée 4. Elle va tout droit, ici vers 14 cases.');
    expect(game.school.lit).toHaveLength(14);
    expect(game.status.value).toContain('Cases éclairées : d8, d7, d6, d5, a4');
    touch(game, 'd4'); // only something to look at
    expect(game.selected).toBe(-1);
    button(game, 1);
    button(game, 1);
    expect([game.chapter!.value.count, game.school.phase]).toEqual(['3/6', 'try']);
    expect(game.school.lit.map(squareName)).toEqual(expect.arrayContaining(['d4', 'd6', 'g4']));

    play(game, 'd4d6');
    expect(game.school.phase).toBe('wrong');
    expect(game.school.text).toBe('Le pion en c7 peut prendre ta tour. Rien ne peut reprendre.');
    expect(game.school.arrow).toEqual({ from: squareFrom('c7'), to: squareFrom('d6') });
    play(game, 'd6d1');
    expect(game.match.history).toHaveLength(1); // the board waits for the button
    button(game, 1);
    expect([game.school.phase, game.match.history.length]).toEqual(['try', 0]);
    play(game, 'd4g4');
    expect([game.school.phase, game.school.text]).toEqual(['right', 'Pris, et aucune prise ne rapporte aux Noirs.']);
    button(game, 1);
    expect([game.chapter!.value.count, game.school.lit]).toEqual(['4/6', []]);
  });

  it('gives its help one step at a time, and never more to a teacher than to the pupil', () => {
    const game = start('tour');
    to(game, 4);
    const told = (): [number, Moment['next']] => {
      const { lesson, next } = game.school.moment();
      return [lesson!.told, next];
    };
    expect(told()).toEqual([0, null]);
    button(game, 0);
    expect(game.school.text).toBe('Regarde ta tour en c4.');
    expect(told()).toEqual([1, { kind: 'where', refs: [{ kind: 'piece', id: 'Rc4' }], value: undefined, basis: 'rule', reveals: 1 }]);
    button(game, 0);
    expect(JSON.stringify(told())).not.toContain('c4e4');
    button(game, 0);
    expect(game.school.text).toBe('Ta tour va de c4 en e4.');
    expect(told()[1]?.refs[0]).toEqual({ kind: 'move', id: 'c4e4' });
    expect(game.school.buttons[0]).toBeNull();
    expect(game.match.history).toEqual([]); // the pupil plays it
  });

  it('counts what was found without help, then goes on or stops', () => {
    const game = start('tour');
    to(game, 4);
    play(game, 'c4e4');
    button(game, 1);
    play(game, 'a1a8');
    button(game, 1);
    play(game, 'a1e1');
    button(game, 1);
    play(game, 'a4g4');
    button(game, 1);
    expect(game.school.text).toBe('Leçon terminée. Trouvé sans aide : 2 sur 3.');
    button(game, 1);
    expect(game.chapter!.value).toEqual({ name: 'Parer l’échec', count: '1/8' });
    const last = start('tour');
    to(last, 6);
    solveOnce(last);
    button(last, 1);
    button(last, 0);
    expect(last.outcome.value).toEqual({ result: 'finished', message: 'Leçon terminée. La suite t’attend dans Apprendre.' });
  });

  it.each(LESSON_IDS.flatMap((id) => (['2d', '3d'] as const).map((vue) => [id, vue] as const)))('is played to its end: %s in %s', (id, vue) => {
    // With the keys: in 3D a touch needs the place where a square is seen.
    const game = start(id, { vue });
    const { school } = game;
    const go = (square: number) => {
      for (let guard = 0; game.focus!.square !== square && guard < 20; guard++) {
        const { square: from } = game.focus!;
        press(game, from >> 3 !== square >> 3 ? (from > square ? 'up' : 'down') : from > square ? 'left' : 'right');
      }
      press(game, 'primary');
    };
    press(game, 'up');
    for (let guard = 0; guard < 120 && school.phase !== 'end'; guard++) {
      advance(game, 1.5);
      expect(game.match.ending === null || school.phase !== 'try').toBe(true);
      if (school.phase === 'try') {
        for (let help = 0; help < 3 && !school.arrow; help++) {
          while (!game.focus!.onButton) press(game, 'down');
          if (game.focus!.button !== 0) press(game, 'left');
          press(game, 'primary');
          advance(game, 0.6);
        }
        expect(school.arrow, `${school.chapter.count} ${game.match.position.toFen()}`).not.toBeNull();
        const { from, to: goal } = school.arrow!;
        press(game, 'up');
        go(from);
        go(goal);
        expect(school.phase, school.text).not.toBe('wrong');
      } else if (school.phase !== 'wait') press(game, 'primary');
    }
    expect(school.phase).toBe('end');
    expect(store.lesson(id)).toEqual({ at: 0, done: true });
  });

  it('gives three moves back one by one, or the whole exercise', () => {
    const game = start('echelle');
    to(game, 4);
    play(game, 'a5a6');
    advance(game, 1);
    expect(game.match.history).toHaveLength(2);
    expect(game.school.text).toMatch(/^Le roi en .\d\. À toi : encore 4 coups\.$/);
    play(game, `b4b${squareName(moveTo(game.match.last!.move))[1]}`);
    if (game.school.phase === 'wrong') button(game, 1);
    else advance(game, 1);
    expect(game.school.phase).toBe('try');
    button(game, 1);
    expect([game.match.history.length, game.school.text]).toEqual([0, texts.steps.ladder]);
  });

  it('says what cannot move, and where the keys are', () => {
    const game = start('parer');
    to(game, 6);
    touch(game, 'g2');
    expect(game.school.aside).toBe('Pion en g2 : le roi est en échec.');
    expect(drawn(game).texts()).toContain('Pion en g2\u00a0: le roi est en échec.');
    press(game, 'up');
    press(game, 'up');
    expect(game.status.value).toMatch(/^[a-h]\d, /);
    while (!game.focus!.onButton) press(game, 'down');
    expect(game.status.value).toMatch(/^Bouton : /);
  });
});

describe('what stays on the device', () => {
  const memory = (first?: string) => {
    const data = new Map(first === undefined ? [] : [[STORAGE_KEY, first]]);
    return { data, storage: () => ({ getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) }) as unknown as Storage };
  };
  it('comes back to the step and to the lesson where the pupil stopped', () => {
    const game = start('parer');
    to(game, 4);
    expect(start().chapter!.value).toEqual({ name: 'Parer l’échec', count: '4/8' });
    expect(start('parer').chapter!.value.count).toBe('4/8');
    expect(start('tour').chapter!.value.count).toBe('1/6');
  });
  it('goes on with the next lesson that is not done', () => {
    const { data, storage } = memory();
    const kept = createStore(storage);
    expect(kept.next()).toBe('tour');
    kept.keep('tour', LESSONS.tour.length);
    expect([kept.lesson('tour'), kept.next()]).toEqual([{ at: 0, done: true }, 'parer']);
    kept.keep('fourchette', 2);
    expect(createStore(storage).next()).toBe('fourchette');
    kept.keep('fourchette', LESSONS.fourchette.length);
    expect(kept.next()).toBe('parer');
    for (const id of LESSON_IDS) kept.keep(id, LESSONS[id].length);
    expect(kept.next()).toBe('tour');
    expect(JSON.parse(data.get(STORAGE_KEY)!).version).toBe(1);
  });
  it('reads a damaged entry as a beginning, and never writes over a later one', () => {
    for (const text of ['', '{', 'null', '[]', '{"version":1,"lessons":[1]}', '{"version":1,"lessons":{"tour":{"at":99,"done":"yes"}}}', '{"version":1,"last":7,"lessons":{"tour":{"at":-1}}}']) {
      expect(createStore(memory(text).storage).lesson('tour'), text).toEqual({ at: 0, done: false });
      expect(createStore(memory(text).storage).next(), text).toBe('tour');
    }
    const { data, storage } = memory('{"version":2,"new":1}');
    const kept = createStore(storage);
    kept.lesson('tour');
    kept.keep('tour', 2);
    expect([data.get(STORAGE_KEY), kept.lesson('tour').at]).toEqual(['{"version":2,"new":1}', 2]);
    const none = createStore(() => { throw new Error('No storage'); });
    none.keep('tour', 3);
    expect(none.lesson('tour').at).toBe(3);
  });
});

describe.each([['fr', fr], ['en', en]] as const)('the words: %s', (language, t) => {
  const pieces = [{ kind: 'piece', id: 'Nd4' }, { kind: 'piece', id: 'nd5' }, { kind: 'piece', id: 'bg8' }] as const;
  const move = { kind: 'move', id: 'd5d4' } as const;
  const said = [
    ...Object.values(t.steps), ...Object.values(t.ideas), ...t.hints, t.over, t.lost, t.unaided(2, 3), t.replied(pieces[1], 12),
    ...(Object.keys(t.facts) as (keyof typeof t.facts)[]).flatMap((kind) => [0, 1].map((value) => t.facts[kind](kind === 'escape' || kind === 'move' ? [move, pieces[0]] : pieces, value))),
    t.facts['one-target']([pieces[0]], 0), t.facts.exits([], 0),
  ];
  // What the rules say of every first move of every exercise.
  for (const id of LESSON_IDS) for (const step of LESSONS[id]) {
    if (step.part === 'watch') continue;
    const match = new Match(step.fen);
    const before = material(match.position);
    for (const first of match.legal) {
      match.play(first);
      const { fact } = judge(match, step.goal, movesOf(step.goal) - 1, before);
      match.takeBack();
      if (fact.kind !== 'aim') said.push(t.facts[fact.kind](fact.refs, fact.value ?? 0));
    }
  }
  it('are those of the site, and hold in two lines', () => {
    if (language === 'fr') expect(frenchFaults(said)).toEqual([]);
    expect(said.filter((text) => /undefined|\s[:;!?]/.test(language === 'en' ? text : text.replace(/ [:;!?]/g, '')))).toEqual([]);
    expect([...new Set(said)].filter((text) => text.replace('{n}', '14').length > LINES)).toEqual([]);
    for (const id of LESSON_IDS) for (const { say } of LESSONS[id]) expect(t.steps[say], say).toBeTruthy();
  });
  it('are drawn whole, over the board, in both lights, with their buttons', async () => {
    vi.resetModules();
    (await import('../../core/i18n')).speak(language);
    const testing = await import('../../core/testing');
    const { default: chess } = await import('./index');
    const { default: school } = await import('./parts/apprendre');
    const { store: kept } = await import('./store');
    for (const id of LESSON_IDS) for (let step = 1; step <= LESSONS[id].length; step++) {
      kept.keep(id, step - 1);
      const game = chess.create({ ...testing.createTestContext({ meta: chess.meta, options: { mode: 'apprendre', lecon: id, vue: '2d' } }), part: school }) as typeof start extends (...args: never[]) => infer G ? G : never;
      for (let help = 0; help < 4; help++) {
        const r = testing.createRecordingRenderer({ ...meta.view });
        // Letters as wide as in the font of the page: 0.5 of their height on average.
        game.render({ ...r, theme: step % 2 ? testTheme : darkTestTheme, measureText: (text, size) => text.length * size * 0.5 });
        const texts = r.calls.flatMap((call) => (call.method === 'text' ? [call.args] : []));
        const lines = texts.filter(([, , y]) => y < LESSON_PLATE.height);
        expect(lines.length).toBeLessThanOrEqual(2);
        expect(lines.map(([text]) => text).join(' ').replaceAll('\u00a0', ' ')).toBe(game.school.text);
        for (const [text, , , size] of lines) expect(text.length * size * 0.5, text).toBeLessThanOrEqual(LESSON_PLATE.width - 8);
        for (const [text, , , size] of texts.filter(([, , y]) => y > LESSON_BUTTONS[0].y)) expect(text.length * size * 0.6, text).toBeLessThanOrEqual(LESSON_BUTTONS[0].width - 16);
        if (game.school.phase !== 'try' || !game.school.buttons[0]) break;
        game.school.press(0);
        advance(game, 0.5);
      }
      expect(Object.values(t.steps).some((text) => game.school.text === text.replace('{n}', '14')) || game.school.phase === 'try', game.school.text).toBe(true);
      kept.keep(id, 0);
    }
    vi.resetModules();
  });
});

it('works out a long mate over several frames, and drops it when the pupil plays', () => {
  const game = start('echelle');
  to(game, 6);
  button(game, 0);
  game.update(1 / 60);
  expect([game.school.moment().lesson!.told, game.school.moment().next]).toEqual([0, null]);
  advance(game, 0.4);
  expect(game.school.moment()).toMatchObject({ lesson: { told: 1 }, next: { kind: 'where', basis: 'search' } });

  const other = start('echelle');
  to(other, 6);
  button(other, 0);
  play(other, 'a1a4');
  advance(other, 1);
  expect([other.school.phase, other.school.moment().lesson!.told]).toEqual(['try', 0]);
});

it('gives a teacher all that the second help shows', () => {
  for (const id of LESSON_IDS) for (let step = 1; step <= LESSONS[id].length; step++) {
    if (LESSONS[id][step - 1].part !== 'alone') continue;
    store.keep(id, step - 1);
    const game = start(id);
    for (let help = 0; help < 2; help++) {
      button(game, 0);
      advance(game, 0.5);
    }
    const { next, said, lesson } = game.school.moment();
    expect([lesson!.told, next!.kind, said], `${id} ${step}`).toEqual([2, 'aim', game.school.spoken]);
    expect(game.school.text.length).toBeGreaterThan(20);
    expect(next!.refs.slice(1).map(({ kind, id: name }) => (kind === 'piece' ? name.slice(1) : name))).toEqual(game.school.lit.map(squareName));
  }
});

it('lights the squares and the arrow in 3D too', () => {
  const game = start('tour', { vue: '3d' });
  advance(game, 1);
  const record = () => createRecordingRenderer3D(meta.view).record(game).shapes().length;
  const lit = record();
  game.school.lit = [];
  expect(record()).toBeLessThan(lit);
});

it('tells its moment as plain data that the game can read back', () => {
  const game = start('fourchette');
  to(game, 3);
  play(game, 'd5b4');
  const moment = game.school.moment();
  expect(JSON.parse(JSON.stringify(moment))).toMatchObject({ turn: 'none', lesson: { id: 'fourchette', step: 3, of: 6, goal: 'fork' }, mistake: { kind: 'one-target', basis: 'rule' }, next: null });
  expect(moment.recent).toEqual([{ move: { kind: 'move', id: 'd5b4' }, piece: 'ton cavalier' }]);
  expect(moment.state).toBe(game.match.position.toFen());
  expect(moveFrom(game.match.last!.move)).toBe(squareFrom('d5'));
});
