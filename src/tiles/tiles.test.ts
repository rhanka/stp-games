// The engine of the games of tiles: search, measures, turned boards, and what a round does with them. Every game of the family is played here, level by level.
import { describe, expect, it, vi } from 'vitest';
import type { GameModule } from '../core/contract';
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../core/testing';
import { C as QUAY } from '../games/caisses-au-quai/view2d';
import { createRecordingRenderer3D } from '../gl3d/testing';
import { placeWide } from '../shell/placeBoard';
import { levelOfDay, readLevel, starsFor } from './game';
import { cardBoxes, inside, layoutOf, mapOf, upright } from './layout';
import { isGood } from './make';
import { measure } from './measure';
import { createSearch, nameOfBoard, readBoard, type Rules, solve, turnBoard, writeBoard } from './rules';
import { createStore } from './store';
import { fr } from './texts';

/** Counts from 0 to 6, two ways; 9 is a trap. */
const line: Rules = {
  start: '0',
  next: (state) => (state === '9' ? [] : [String(Number(state) + 1), ...(state === '2' ? ['9'] : [])]),
  isDone: (state) => state === '6',
  isState: (state) => /^\d$/.test(state),
};

describe('search', () => {
  it('finds the shortest answer, a little at a time', () => {
    const search = createSearch(line, '0');
    expect(search.step(1)).toBe('searching');
    expect(search.answer()).toEqual([]);
    expect(search.step(100)).toBe('found');
    expect(search.answer()).toEqual(['1', '2', '3', '4', '5', '6']);
  });
  it('proves that there is none', () => expect(createSearch(line, '9').step(100)).toBe('none'));
});

describe('board', () => {
  const board = readBoard('ab./..c');
  it('has the same name however it is turned', () => {
    for (const quarters of [0, 1, 2, 3]) for (const mirrored of [false, true]) expect(nameOfBoard(turnBoard(board, quarters, mirrored))).toBe(nameOfBoard(board));
    expect(writeBoard(turnBoard(board, 1))).toBe('.a/.b/c.');
    expect(writeBoard(turnBoard(board, 4))).toBe(writeBoard(board));
  });
  it('refuses rows of different lengths', () => expect(() => readBoard('ab/c')).toThrow());
});

describe('stars', () => {
  it('gives three for the shortest way, and two at most after a hint', () => {
    expect([10, 11, 15, 16, 40].map((count) => starsFor(count, 10, false))).toEqual([3, 2, 2, 1, 1]);
    expect(starsFor(10, 10, true)).toBe(2);
    expect(starsFor(40, 10, true)).toBe(1);
  });
});

/** A phone on its side; `lesson`: with the bar above the stage. */
const PHONES = [[740, 360], [640, 360], [568, 320]].flatMap(([width, height]) => [false, true].map((lesson) => ({ name: `${width}x${height}${lesson ? ' lesson' : ''}`, ...placeWide({ width: width - 24, height: height - 24 - (lesson ? 60 : 0) }, 540, null, !lesson) })));

describe('layout', () => {
  it('leaves the room of the arrow and of the word of the undo on an upright phone', () => {
    const { map, again, undo, hint } = upright.buttons;
    // 78 with the widest of the letters seen, those of the pictures of the checks.
    expect(undo.width).toBeGreaterThanOrEqual(78 + 2 * 10);
    expect(Math.min(again.width, hint.width)).toBeGreaterThanOrEqual(62 + 2 * 8);
    expect(map.x).toBe(4);
    expect(Math.max(...[map, again, undo, hint].map((box) => box.x + box.width))).toBeCloseTo(upright.width - 4);
  });

  it('has buttons of 44 px and letters of 12 px on a phone held flat', () => {
    for (const { name, scale, shape } of PHONES) {
      const layout = layoutOf(shape);
      expect(layout.low, name).toBe(true);
      expect(layout.size * scale, name).toBeGreaterThanOrEqual(12);
      const map = mapOf(layout);
      // A lesson has no map.
      const touched = [...Object.values(layout.buttons), ...Object.values(cardBoxes(layout)), ...(shape.over.left > 0 ? [...map.levels, map.before, map.back, map.after] : [])];
      for (const { width, height } of touched) expect(Math.min(width, height) * scale, name).toBeGreaterThanOrEqual(44);
      // Nothing under the pause, the capsule and the help.
      const page = [{ x: 0, y: 0, width: Math.min(272 / scale, shape.width / 2 - 148), height: shape.over.left * (2 / 3) }, { x: shape.width - 48 / scale, y: 0, width: 48 / scale, height: shape.over.right }];
      if (shape.over.left > 0) for (const box of [...Object.values(layout.buttons), layout.head, ...map.levels]) for (const piece of page) {
        expect(box.x >= piece.x + piece.width || box.x + box.width <= piece.x || box.y >= piece.y + piece.height, `${name} ${JSON.stringify([box, piece])}`).toBe(true);
      }
    }
  });
  it('keeps every button as large as a finger, apart from the board and inside the box', () => {
    for (const layout of [upright, ...PHONES.map(({ shape }) => layoutOf(shape)), ...[[1280, 800], [1280, 720], [1024, 768]].map(([width, height]) => layoutOf(placeWide({ width: width - 24, height: height - 24 }, 540, null).shape))]) {
      const boxes = [...Object.values(layout.buttons), layout.board, layout.head];
      const map = mapOf(layout);
      for (const box of [...boxes, layout.card, ...map.levels, map.rewards, map.before, map.back, map.after, ...Object.values(cardBoxes(layout))]) {
        expect(Math.min(box.x, box.y)).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(layout.width);
        expect(box.y + box.height).toBeLessThanOrEqual(layout.height);
      }
      for (const box of [...Object.values(layout.buttons), ...map.levels]) expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true)));
    }
  });
});

const createStorage = (full = false): Storage => {
  const all = new Map<string, string>();
  return {
    getItem: (key: string) => all.get(key) ?? null,
    setItem(key: string, value: string) {
      if (full) throw new Error('full');
      all.set(key, value);
    },
  } as unknown as Storage;
};
describe('store', () => {
  it('keeps the best stars, and refuses what is damaged', () => {
    const storage = createStorage();
    const store = createStore('sur-la-glace', () => storage);
    store.win(2, 3);
    store.win(2, 1);
    store.save({ level: 1, state: 'b', history: ['a'], count: 1, helped: true });
    expect(store.stars()).toEqual([0, 0, 3]);
    expect(store.saved(() => true)).toEqual({ level: 1, state: 'b', history: ['a'], count: 1, helped: true });
    expect(store.saved((_, state) => state !== 'b')).toBeNull();
    // Never fewer moves than there are to take back.
    store.save({ level: 1, state: 'c', history: ['a', 'b'], count: 1, helped: false });
    expect(store.saved(() => true)?.count).toBe(2);
    storage.setItem('stp-games.sur-la-glace', '[broken');
    expect([store.stars(), store.saved(() => true), store.day('x')]).toEqual([[], null, 0]);
    storage.setItem('stp-games.sur-la-glace', '{"version":2,"stars":"3"}');
    store.win(0, 1);
    expect(storage.getItem('stp-games.sur-la-glace')).toBe('{"version":2,"stars":"3"}');
  });
  it('plays without a storage', () => {
    const store = createStore('sur-la-glace', () => { throw new Error('refused'); });
    store.win(0, 3);
    expect(store.stars()).toEqual([]);
    expect(() => createStore('sur-la-glace', () => createStorage(true)).win(0, 3)).not.toThrow();
  });
});

// The games of the family, with their levels and their rules.
const GAMES = ['caisses-au-quai', 'sur-la-glace', 'bloc-qui-roule', 'dernier-pion', 'la-barque-coincee'] as const;
/** Colours of the pieces that the place shows too, in 2D: the nails of a crate and the lid of a barrel. */
const PIECES: Partial<Record<(typeof GAMES)[number], readonly unknown[]>> = { 'caisses-au-quai': [QUAY.nail, QUAY.lid] };
const parts = async (id: string) => {
  const [levels, game] = await Promise.all([import(`../games/${id}/levels.ts`), import(`../games/${id}/index.ts`)]);
  return { levels: levels as { LEVELS: readonly string[]; DAYS: readonly string[] }, module: game.default as GameModule, rulesOf: game.rulesOf as (board: ReturnType<typeof readBoard>) => import('./game').PlayRules };
};

describe.each(GAMES)('%s', async (id) => {
  const { levels: { LEVELS, DAYS }, module, rulesOf } = await parts(id);
  const all = [...LEVELS, ...DAYS].map(readLevel);

  it('has at least sixty levels on its path and sixty for the days, all different', () => {
    expect(LEVELS.length).toBeGreaterThanOrEqual(60);
    expect(DAYS.length).toBeGreaterThanOrEqual(60);
    expect(new Set(all.map(({ board }) => nameOfBoard(board))).size).toBe(all.length);
  });

  it('has a shortest answer for each level, as long as written, within reach of the hint', () => {
    for (const { board, best } of all) {
      const rules = rulesOf(board);
      expect(solve(rules, rules.start, 40_000)?.length, writeBoard(board)).toBe(best);
    }
  }, 60_000);

  it('has good levels after the first ones', () => {
    for (const { board } of all.slice(10)) {
      const rules = rulesOf(board);
      expect(isGood(rules, measure(rules, 40_000)!), writeBoard(board)).toBe(true);
    }
  }, 60_000);

  it('shows every move of an answer as steps that lead to it', () => {
    for (const { board } of all.slice(0, 75)) {
      const rules = rulesOf(board);
      let state = rules.start;
      for (const next of solve(rules, state, 40_000)!) {
        const steps = rules.steps(state, next);
        expect(steps.filter(({ counts }) => counts)).toHaveLength(1);
        expect(rules.pointer(state, next).every((cell) => cell >= 0 && cell < board.tiles.length)).toBe(true);
        state = steps.at(-1)!.to;
        expect(rules.isState(state)).toBe(true);
        expect(rules.key?.(state) ?? state).toBe(rules.key?.(next) ?? next);
      }
      expect(rules.isDone(state)).toBe(true);
    }
  }, 60_000);

  it('gives the same level to everybody on one day, and another one the day after', () => {
    const [one, two] = ['2026-12-23', '2026-12-24'].map((day) => writeBoard(levelOfDay(DAYS, day).board));
    expect(writeBoard(levelOfDay(DAYS, '2026-12-23').board)).toBe(one);
    expect(two).not.toBe(one);
  });

  const open = (options: Record<string, string> = {}, storage = createStorage()) => {
    vi.stubGlobal('window', { localStorage: storage });
    return { storage, game: module.create(createTestContext({ meta: module.meta, options })) };
  };
  /** The hint, then the hint again: the arrow, then the move. */
  const follow = (game: ReturnType<typeof open>['game']) => {
    const { x, y } = upright.buttons.hint;
    for (let i = 0; i < 80 && !createTexts(game).includes(NEXT) && !game.outcome.value; i++) {
      tap(game, x + 20, y + 20);
      advance(game, 0.6);
    }
    advance(game, 2);
  };
  const createTexts = (game: ReturnType<typeof open>['game']) => {
    const r = createRecordingRenderer(module.meta.view);
    game.render(r);
    return r.texts();
  };
  const NEXT = 'Suivant';

  it('is won by its hints, three levels in a round, and keeps the stars', () => {
    const { game, storage } = open();
    for (let i = 0; i < 3; i++) {
      follow(game);
      if (i < 2) {
        expect(createTexts(game)).toContain(NEXT);
        press(game, 'primary');
      }
    }
    expect(game.outcome.value?.result).toBe('won');
    expect(createStore(id, () => storage).stars()).toEqual([2, 2, 2]);
  });

  it('keeps the words of the win when a hint is asked during the last step', () => {
    const { game } = open();
    const { x, y } = upright.buttons.hint;
    const ask = () => tap(game, x + 20, y + 20);
    // The first level: one move. The arrow, the move, then once more before it lands.
    ask();
    advance(game, 0.2);
    for (let i = 0; i < 12 && !fr.solved.includes(game.status!.value); i++) {
      ask();
      advance(game, 1 / 60);
      expect(game.status!.value).not.toBe(fr.searching);
    }
    expect(fr.solved).toContain(game.status!.value);
  });
  it('comes back where it was left, with its moves', () => {
    const storage = createStorage();
    // A level of several moves.
    storage.setItem(`stp-games.${id}`, JSON.stringify({ version: 1, stars: '11111111' }));
    const { game } = open({}, storage);
    const hint = upright.buttons.hint;
    for (let i = 0; i < 2; i++) {
      tap(game, hint.x + 20, hint.y + 20);
      advance(game, 1);
    }
    game.dispose?.();
    const again = open({}, storage).game;
    expect(createTexts(again).join(' ')).toMatch(/ 1( |$)/);
    const { undo } = upright.buttons;
    tap(again, undo.x + 20, undo.y + 20);
    expect(createTexts(again).join(' ')).toMatch(/ 0( |$)/);
  });

  it('counts from 0 again at the bottom of a history that was cut', () => {
    const storage = createStorage();
    const rules = rulesOf(all[8].board);
    const [state] = solve(rules, rules.start, 40_000)!;
    storage.setItem(`stp-games.${id}`, JSON.stringify({ version: 1, stars: '11111111', saved: { level: 8, state, history: [], count: 240, helped: false } }));
    const { game } = open({}, storage);
    expect(createTexts(game).join(' ')).toMatch(/ 240( |$)/);
    const { undo } = upright.buttons;
    tap(game, undo.x + 20, undo.y + 20);
    expect(createTexts(game).join(' ')).toMatch(/ 0( |$)/);
    expect(game.status.value).toMatch(/ : 0\.$/);
  });

  it('says the way of the arrow, then how many moves there are', () => {
    const { game } = open();
    const { x, y } = upright.buttons.hint;
    tap(game, x + 20, y + 20);
    advance(game, 0.6);
    expect(game.status.value).toMatch(/^Suis la flèche vers (le haut|la droite|le bas|la gauche) : ligne \d+, colonne \d+\.$/);
    expect(game.written!.value).toBe(false);
    tap(game, x + 20, y + 20);
    // The first level is done by it in some games: the count comes with the move before the end.
    if (all[0].best > 1) {
      advance(game, 1);
      expect(game.status.value).toMatch(/ : 1\.$/);
      expect(game.written!.value).toBe(true);
    }
  });

  it('opens a level from the map, and keeps the far ones closed', () => {
    const { game } = open();
    const press = (box: { x: number; y: number; width: number; height: number }) => tap(game, box.x + box.width / 2, box.y + box.height / 2);
    press(upright.buttons.map);
    press(mapOf(upright).levels[9]);
    expect(createTexts(game)).toContain('10');
    press(mapOf(upright).levels[2]);
    expect(game.chapter!.value).toEqual({ name: 'Niveau', count: '3/60' });
  });

  it('plays the level of the day', () => {
    const { game } = open({ partie: 'jour' });
    follow(game);
    expect(game.outcome.value?.result).toBe('won');
  });

  const atLevel = (level: number, options: Record<string, string>) => {
    const storage = createStorage();
    storage.setItem(`stp-games.${id}`, JSON.stringify({ version: 1, stars: '1'.repeat(level - 1) }));
    return open(options, storage).game;
  };

  it('gives the same picture again while nobody plays, on a slow device and under reduced motion', () => {
    for (const level of [1, 40]) for (const calm of [{ level: 'low' }, { level: 'plain' }, { reducedMotion: true }] as const) {
      const game = atLevel(level, { vue: '3d' });
      const picture = () => JSON.stringify(createRecordingRenderer3D({ ...module.meta.view, ...calm }).record(game).shapes());
      const first = picture();
      advance(game, 1.3);
      expect(picture() === first, `${level} ${JSON.stringify(calm)}`).toBe(true);
    }
  });

  it('draws its place in 2D where a phone and a flat screen show it, and nothing like a piece within one square of the board', () => {
    // The canvas goes beyond the box: about 25 units at the least on a phone of 360 x 640.
    expect(module.meta.around).toBe(true);
    for (const level of [1, 40]) for (const screen of [null, [1256, 776], [716, 336]]) {
      const game = atLevel(level, { vue: '2d' });
      const shape = screen ? placeWide({ width: screen[0], height: screen[1] }, 540, null).shape : { ...module.meta.view, wide: false, over: { left: 0, right: 0 } };
      game.fit!(shape);
      const r = createRecordingRenderer(shape);
      game.render(r);
      const [left, top, right, , , foot] = game.field!();
      const { tiles, width } = all[level - 1].board;
      const square = (right - left) / (width + 1);
      expect(tiles.length).toBeGreaterThan(0);
      const boxes = r.calls.flatMap((call) => {
        if (call.method === 'circle') return [{ x: call.args[0] - call.args[2], y: call.args[1] - call.args[2], width: 2 * call.args[2], height: 2 * call.args[2], color: call.args[3] }];
        return call.method === 'rect' ? [{ x: call.args[0], y: call.args[1], width: call.args[2], height: call.args[3], color: call.args[4] }] : [];
      });
      const outside = (box: (typeof boxes)[number], more = 0) => box.x + box.width <= left - more || box.x >= right + more || box.y + box.height <= top - more || box.y >= foot + more;
      const { head } = layoutOf(shape);
      const free = (box: (typeof boxes)[number]) => box.x >= head.x + head.width || box.x + box.width <= head.x || box.y >= head.y + head.height || box.y + box.height <= head.y;
      const seen = boxes.filter((box) => box.width >= 24 && box.width < 200 && box.height >= 10 && box.x >= -4 && box.y >= -25 && box.x + box.width <= shape.width + 4 && box.y + box.height <= upright.buttons.map.y && outside(box) && free(box));
      expect(seen.length, `${level} ${screen}`).toBeGreaterThanOrEqual(2);
      const pieces = PIECES[id] ?? [];
      for (const box of boxes) if (pieces.includes(box.color) && outside(box)) expect(outside(box, square), `${level} ${screen} ${JSON.stringify(box)}`).toBe(true);
    }
  });

  it('is light enough on every board', () => {
    for (const [i] of LEVELS.entries()) {
      const storage = createStorage();
      storage.setItem(`stp-games.${id}`, JSON.stringify({ version: 1, stars: '1'.repeat(i) }));
      const { drawCalls, triangles } = createRecordingRenderer3D(module.meta.view).record(open({ vue: '3d' }, storage).game).stats();
      expect(drawCalls).toBeLessThanOrEqual(40);
      expect(triangles, String(i + 1)).toBeLessThanOrEqual(60_000);
    }
  });

  it('fills a screen held flat with every board, in both views', () => {
    const low: string[] = [];
    for (const [i, { board }] of all.entries()) for (const vue of ['2d', '3d']) for (const [width, height] of [[1256, 776], [1256, 696], [1000, 744]]) {
      const storage = createStorage();
      if (i < LEVELS.length) storage.setItem(`stp-games.${id}`, JSON.stringify({ version: 1, stars: '1'.repeat(i) }));
      else continue;
      const { game } = open({ vue }, storage);
      const { shape } = placeWide({ width, height }, 540, vue ? { width: 100, height: 220 } : null);
      game.fit!(shape);
      const points = game.field!();
      let twice = 0;
      for (let k = 0; k < points.length; k += 2) twice += points[k] * points[(k + 3) % points.length] - points[(k + 2) % points.length] * points[k + 1];
      const share = Math.abs(twice) / 2 / (shape.width * shape.height);
      if (share < 0.45) low.push(`${writeBoard(board)} ${vue} ${width}x${height}: ${share.toFixed(3)}`);
      for (let k = 0; k < points.length; k += 2) expect(inside({ x: 0, y: 0, width: shape.width, height: shape.height }, points[k], points[k + 1], 0.01)).toBe(true);
    }
    expect(low).toEqual([]);
  });
});
