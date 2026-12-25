import { describe, expect, it } from 'vitest';
import { showsScene } from '../../core/contract';
import { createRandom } from '../../core/random';
import { STEP, advance, createEar, createInSession, createRecordingRenderer, createTestContext, darkTestTheme, press, tap, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import type { Area } from '../../gl3d/types';
import { shade } from '../../gl3d/moods';
import { project } from '../../gl3d/picking';
import { SIGNAL, WOODS } from '../../gl3d/places/table';
import { RecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3 } from '../../gl3d/types';
import { BACK_COLORS, INKS, PAPER } from './cards3d';
import { createDeal } from './deals';
import module from './index';
import { BUTTON, buttonX, CARD, createLayout, flat, SOLID } from './layout';
import { bestTarget, cardsAt, type Column, COLUMNS, deal, DECK, hiddenCount, isWon, type Move, play, type Source, type State, SUITS, targetsOf } from './rules';
import { solve } from './solver';
import { type SolitaireGame, createGame, createView3D } from './testing/seen';
import type { Table } from './view3d';
import type { Scene } from './view';

const { meta } = module;
const solid = createLayout(SOLID);
type Point = { x: number; y: number };

const create = (options: Record<string, string> = {}, seed = 1) => createGame(createTestContext({ seed, meta, options }));
/** The same once the cards are dealt. */
const start = (options?: Record<string, string>, seed?: number) => {
  const game = create(options, seed);
  advance(game, 2);
  return game;
};
const dealOf = (seed: number, { donne = 'hasard', tirage = 'une' }: Record<string, string>) =>
  createDeal(createRandom(seed), donne as 'hasard' | 'gagnable', tirage === 'trois' ? 3 : 1);

/** Notes the names of the models, in the order in which they are told. */
class Notes extends RecordingRenderer3D {
  readonly names: string[] = [];
  override still(...args: Parameters<RecordingRenderer3D['still']>) {
    super.still(...args);
    this.names.push(args[0]);
  }
}
const scene = (game: Pick<SolitaireGame, 'render3d' | 'render'>, init: { reducedMotion?: boolean; theme?: typeof testTheme } = {}) => new Notes({ ...meta.view, ...init }).record(game);
const CARDS = ['blank', 'hidden', 'open', 'turning'];
const models = (game: SolitaireGame) => scene(game).names.filter((name) => CARDS.includes(name));

/** Where a finger takes the cards of a source: the middle of what is seen of the first one. */
function grip(layout: typeof solid, state: State, from: Source): Point {
  const { x, y } = layout.positionOf(state, from);
  return { x: x + 20, y: y + 11 };
}
const drag = (game: SolitaireGame, from: Point, to: Point) => {
  game.input({ type: 'pointer', phase: 'down', ...from });
  for (const t of [0.3, 0.7, 1]) game.input({ type: 'pointer', phase: 'move', x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
  game.input({ type: 'pointer', phase: 'up', ...to });
};
const button = (id: 'undo' | 'middle' | 'hint') => ({ x: buttonX(id) + BUTTON.width / 2, y: BUTTON.y + BUTTON.height / 2 });
/** Plays a move as a player does: a tap when it leads to the same place, else a drag of the card to the other one. */
function playByTouch(game: SolitaireGame, layout: typeof solid, state: State, move: Move, taps: boolean): void {
  if (move.type !== 'move') {
    const { x, y } = game.seen(layout.STOCK.x + 24, layout.STOCK.y + 33);
    tap(game, x, y);
    return;
  }
  const at = grip(layout, state, move.from);
  const from = game.seen(at.x, at.y);
  if (taps && JSON.stringify(bestTarget(state, move.from)) === JSON.stringify(move.to)) {
    tap(game, from.x, from.y);
    return;
  }
  // As far as the finger must go for the card to come over its new place.
  const home = layout.positionOf(state, move.from);
  const end = layout.landingOf(state, move.to, cardsAt(state, move.from)[0]);
  const [a, b] = [game.seen(home.x + 24, home.y + 33), game.seen(end.x + 24, end.y + 33)];
  drag(game, from, { x: from.x + b.x - a.x, y: from.y + b.y - a.y });
}
const turnBy = (game: SolitaireGame, yaw: number, pitch = 0) => {
  game.view!.turn({ phase: 'down', x: 180, y: 400 });
  game.view!.turn({ phase: 'move', x: 180 - yaw / 0.5, y: 400 + pitch / 0.25 });
  game.view!.turn({ phase: 'cancel', x: 0, y: 0 });
};

/** The view alone, on a position of the test. */
function viewOf(state: State, more: Partial<Scene> = {}, held: ReturnType<Table['held']> = null) {
  const shown: Scene = {
    state, placements: [], flights: new Map(), lifted: null, picked: [], targets: [], aimed: null, stockAimed: false, cursor: null, shake: null, buttons: [], won: null, ...more,
  };
  const view = createView3D({ scene: () => shown, held: () => held, showsHelp: false });
  for (let i = 0; i < 180; i++) view.update(STEP, false);
  return { view, shown, look: () => scene({ render: () => {}, render3d: (r3) => view.draw(r3) }) };
}
/** Positions of rounds played with their solutions. */
function* positions(): Generator<State> {
  for (const [seed, tirage] of [[1, 'une'], [2, 'trois'], [3, 'trois']] as const) {
    let state = dealOf(seed, { donne: 'gagnable', tirage });
    yield state;
    for (const move of solve(state, 3000)!) yield (state = play(state, move)!);
  }
}
const sourcesOf = (state: State): Source[] => [
  ...(state.waste.length > 0 ? [{ pile: 'waste' } as const] : []),
  ...SUITS.filter((suit) => state.foundations[suit] > 0).map((suit) => ({ pile: 'foundation', suit }) as const),
  ...state.columns.flatMap(({ up }, index) => up.map((_, i) => ({ pile: 'column', index, count: up.length - i }) as const)),
];

describe('one round, two views', () => {
  it('opens in 3D, and gives way to the choice of the player', () => {
    const opened = (options: Record<string, string>) => showsScene(module.create(createTestContext({ meta, options })));
    expect([opened({}), opened({ vue: '2d' })]).toEqual([true, false]);
  });

  it.each([[1, 'une'], [4, 'trois']] as const)('says and does the same for the same moves, down to the win: deal %i, draws of %s', (seed, tirage) => {
    const rounds = ['2d', '3d'].map((vue) => {
      const options = { donne: 'gagnable', tirage, vue };
      const game = start(options, seed);
      const layout = vue === '2d' ? flat : solid;
      const said: unknown[] = [];
      let state = dealOf(seed, options);
      solve(state, 3000)!.forEach((move, i) => {
        if (isWon(state)) return;
        playByTouch(game, layout, state, move, i % 3 !== 0);
        advance(game, i % 4 === 0 ? 0.1 : 0.6);
        const before = state;
        state = play(state, move)!;
        said.push([game.status.value, game.score.value]);
        if (i % 7 === 5) {
          const { x, y } = button('undo');
          tap(game, x, y);
          said.push([game.status.value, game.score.value]);
          advance(game, 0.6);
          playByTouch(game, layout, before, move, false);
          advance(game, 0.6);
        }
      });
      advance(game, 6);
      return { said, status: game.status.value, outcome: game.outcome.value };
    });
    expect(rounds[1]).toEqual(rounds[0]);
    expect(rounds[0].outcome?.result).toBe('won');
  });

  it('answers the same keys with the same words', () => {
    const rounds = ['2d', '3d'].map((vue) => {
      const game = start({ vue }, 6);
      const random = createRandom(4);
      return Array.from({ length: 300 }, () => {
        press(game, (['up', 'down', 'left', 'right', 'primary', 'primary', 'secondary'] as const)[Math.floor(random() * 7)]);
        advance(game, 0.05);
        return [game.status.value, game.score.value];
      });
    });
    expect(rounds[1]).toEqual(rounds[0]);
  });

  it('has every card on its 2D drawing once the scene is flat', () => {
    const game = start({ tirage: 'trois' }, 3);
    const { x, y } = game.seen(solid.STOCK.x + 24, solid.STOCK.y + 33);
    tap(game, x, y);
    advance(game, 1);
    game.view!.show('2d');
    const r3 = scene(game);
    const state = play(dealOf(3, { tirage: 'trois' }), { type: 'draw' })!;
    const point: MutableVec3 = [0, 0, 0];
    const seen = r3.shapes('mesh').filter(({ size }) => Math.abs(size[0] - 1) < 0.01 && Math.abs(size[1] - CARD.height / CARD.width) < 0.01).map(({ position }) => {
      project(r3.camera!, ...position, point);
      return [point[0], point[1]];
    });
    for (const placement of flat.placementsOf(state)) {
      expect(seen.some(([cx, cy]) => Math.hypot(cx - placement.x - CARD.width / 2, cy - placement.y - CARD.height / 2) < 1), JSON.stringify(placement)).toBe(true);
    }
  });

  it('waits for the fans of the end, and not with reduced motion', () => {
    for (const reducedMotion of [false, true]) {
      const options = { donne: 'gagnable' };
      const game = start(options, 1);
      let state = dealOf(1, options);
      for (const move of solve(state, 3000)!) {
        if (isWon(state)) break;
        playByTouch(game, solid, state, move, true);
        advance(game, 0.5);
        state = play(state, move)!;
      }
      if (reducedMotion) scene(game, { reducedMotion });
      let waited = 0;
      for (; !game.outcome.value && waited < 10; waited += STEP) {
        game.update(STEP);
        if (reducedMotion) scene(game, { reducedMotion });
      }
      expect(game.outcome.value?.result).toBe('won');
      expect(waited).toBeLessThan(3.2);
      // Four fans, every face up, nothing in movement.
      expect(models(game)).toEqual(Array(52).fill('open'));
    }
  });
});

describe('the sounds', () => {
  it('are those of the 2D view, once for each action, however often the scene is drawn', () => {
    const rounds = ['2d', '3d'].map((vue) => {
      const ear = createEar();
      const options = { donne: 'gagnable', tirage: 'trois', vue };
      const game = createGame(createTestContext({ seed: 1, meta, options, sound: ear.sound }));
      const layout = vue === '2d' ? flat : solid;
      const frames = (seconds: number) => {
        for (let time = 0; time < seconds; time += STEP) {
          game.update(STEP);
          for (let i = 0; i < 2; i++) scene(game);
        }
      };
      let state = dealOf(1, options);
      const heard = [ear.of(() => frames(1.2)), ear.of(() => tap(game, button('undo').x, button('undo').y))];
      for (const [i, move] of solve(state, 3000)!.slice(0, 20).entries()) {
        heard.push(ear.of(() => {
          playByTouch(game, layout, state, move, i % 3 !== 0);
          frames(0.2);
        }));
        state = play(state, move)!;
      }
      heard.push(ear.of(() => {
        tap(game, button('undo').x, button('undo').y);
        frames(0.2);
      }));
      return heard;
    });
    expect(rounds[1]).toEqual(rounds[0]);
    const [dealt, ...actions] = rounds[1];
    expect(dealt).toEqual([]);
    expect(actions.map(({ length }) => length)).toEqual(Array(22).fill(1));
    expect(new Set(actions.flat())).toEqual(new Set(['error', 'card', 'pickup']));
  });

  it('say once that a card has no place, touched or dragged', () => {
    const ear = createEar();
    const game = createGame(createTestContext({ seed: 5, meta, sound: ear.sound }));
    advance(game, 2);
    const state = dealOf(5, {});
    const from = sourcesOf(state).find((source) => targetsOf(state, source).length === 0)!;
    const { x, y } = grip(solid, state, from);
    const at = game.seen(x, y);
    const heard = (act: () => void) => ear.of(() => {
      act();
      for (let i = 0; i < 20; i++) {
        game.update(STEP);
        scene(game);
      }
    });
    expect(heard(() => tap(game, at.x, at.y))).toEqual(['error']);
    expect(heard(() => drag(game, at, { x: at.x, y: at.y + 90 }))).toEqual(['error']);
  });
});

describe('touch', () => {
  const sheets = (r3: Notes) => r3.shapes('mesh').filter(({ size }) => Math.abs(size[0] - 1) < 0.01 && Math.abs(size[1] - CARD.height / CARD.width) < 0.01);

  it('keeps the cards on the way of the finger, over the far edge and past the horizon too', () => {
    const state = dealOf(5, {});
    const from: Source = { pile: 'column', index: 3, count: 1 };
    const at = grip(solid, state, from);
    const finger = { startX: 0, startY: 0, x: 0, y: 0 };
    const { view, look } = viewOf(state, {}, { cards: cardsAt(state, from), finger });
    // The lowest view: the horizon is in reach of the finger.
    view.camera.turn({ phase: 'down', x: 180, y: 400 });
    view.camera.turn({ phase: 'move', x: 180, y: 200 });
    view.camera.turn({ phase: 'cancel', x: 0, y: 0 });
    for (let i = 0; i < 60; i++) view.update(STEP, false);
    const down = view.seen(at.x, at.y);
    Object.assign(finger, { startX: down.x, startY: down.y, x: down.x, y: down.y });
    const cardIn = () => {
      for (let i = 0; i < 12; i++) view.update(STEP, false);
      // The highest: it is held over the others, and over the shelf.
      return sheets(look()).reduce((most, one) => (one.position[1] > most.position[1] ? one : most)).position[2];
    };
    let last = cardIn();
    const first = last;
    for (let y = down.y; y > -900; y -= 40) {
      finger.y = y;
      const next = cardIn();
      expect(next, `finger at ${y}`).toBeLessThanOrEqual(last + 1e-3);
      last = next;
    }
    expect(last).toBeLessThan(first - 3);
    expect(last).toBeGreaterThan(-13);
  });

  it('puts the cards back when the view changes during a drag, and the finger then holds nothing', () => {
    const flatPicture = (game: SolitaireGame) => {
      const r = createRecordingRenderer(meta.view);
      game.render(r);
      return JSON.stringify(r.calls);
    };
    const state = dealOf(5, {});
    const at = grip(solid, state, { pile: 'column', index: 3, count: 1 });
    for (const change of [(game: SolitaireGame) => game.view!.turn({ key: 'switch', phase: 'down' }), (game: SolitaireGame) => game.view!.show('2d')]) {
      const [game, other] = [start({}, 5), start({}, 5)];
      const said = game.status.value;
      const down = game.seen(at.x, at.y);
      game.input({ type: 'pointer', phase: 'down', ...down });
      game.input({ type: 'pointer', phase: 'move', x: down.x + 30, y: down.y + 60 });
      advance(game, 0.2);
      change(game);
      change(other);
      for (const one of [game, other]) advance(one, 1);
      game.input({ type: 'pointer', phase: 'move', x: down.x + 60, y: down.y + 90 });
      expect(flatPicture(game)).toBe(flatPicture(other));
      game.input({ type: 'pointer', phase: 'up', x: down.x + 60, y: down.y + 90 });
      expect([game.status.value, game.score.value]).toEqual([said, 0]);
      expect(flatPicture(game)).toBe(flatPicture(other));
    }
  });

  it('shakes a refused card, and not with reduced motion', () => {
    const state = dealOf(5, {});
    const cards = cardsAt(state, { pile: 'column', index: 3, count: 1 });
    const places = (reducedMotion: boolean, time: number | null) => {
      const { view } = viewOf(state, { shake: time === null ? null : { cards, time } });
      return JSON.stringify(sheets(scene({ render: () => {}, render3d: (r3) => view.draw(r3) }, { reducedMotion })).map(({ position }) => position));
    };
    expect(places(false, 0.1)).not.toBe(places(false, null));
    expect(places(true, 0.1)).toBe(places(true, null));
  });

  it('gives 44 CSS px to each pile and to each column, on a phone of 360 x 640', () => {
    const { view } = viewOf(dealOf(1, {}));
    const scale = 336 / 360;
    // The scene has the whole width of the screen, not only the one of the stage.
    const r3 = new Notes({ ...meta.view });
    Object.defineProperty(r3, 'free', { value: { x: -12 / scale, y: 0, width: 360 / scale, height: 540 } });
    view.draw(r3);
    const least = Math.min(...[solid.STOCK.y, solid.STOCK.y + CARD.height, SOLID.tableau, SOLID.tableau + 120].flatMap((y) => Array.from({ length: COLUMNS - 1 }, (_, i) =>
      (view.seen(solid.columnX(i + 1) + 1, y + 1).x - view.seen(solid.columnX(i) + 1, y + 1).x) * scale)));
    expect(least).toBeGreaterThanOrEqual(44);
  });

  const FREES: Area[] = [{ x: 0, y: 0, width: 360, height: 486 }, { x: -12, y: 0, width: 384, height: 540 }, { x: -300, y: -4, width: 960, height: 500 }];

  it('takes the very card that is seen, in every position, however the table is turned', () => {
    let count = 0;
    for (const state of positions()) {
      if (count++ % 9 !== 0) continue;
      const { view } = viewOf(state);
      for (const [yaw, free] of [[0, 0], [0.5, 1], [-2.4, 2]] as const) {
        const r3 = new Notes({ ...meta.view });
        Object.defineProperty(r3, 'free', { value: FREES[free] });
        view.draw(r3);
        view.camera.turn({ phase: 'down', x: 180, y: 400 });
        view.camera.turn({ phase: 'move', x: 180 - (yaw * 180) / Math.PI / 0.5, y: 400 });
        view.camera.turn({ phase: 'cancel', x: 0, y: 0 });
        for (const from of sourcesOf(state)) {
          const { x, y } = grip(solid, state, from);
          const at = view.seen(x, y);
          const place = view.touch(at.x, at.y);
          expect(Math.hypot(place.x - x, place.y - y), JSON.stringify([from, yaw])).toBeLessThan(1);
        }
        const stock = view.seen(solid.STOCK.x + 24, solid.STOCK.y + 33);
        const place = view.touch(stock.x, stock.y);
        expect(solid.isStock(place.x, place.y)).toBe(true);
      }
    }
    expect(count).toBeGreaterThan(200);
  });

  it('brings the cards under the finger, high over the table, and puts them back when they are released elsewhere', () => {
    const state = dealOf(5, {});
    const from: Source = { pile: 'column', index: 3, count: 1 };
    const game = start({}, 5);
    const at = grip(solid, state, from);
    const down = game.seen(at.x, at.y);
    const before = scene(game).look!.shadows!;
    game.input({ type: 'pointer', phase: 'down', ...down });
    game.input({ type: 'pointer', phase: 'move', x: down.x + 30, y: down.y + 90 });
    advance(game, 0.3);
    const after = scene(game);
    expect(after.look!.shadows).toBeGreaterThan(before);
    // The highest card of the columns is the one in hand.
    const sheet = after.shapes('mesh').filter(({ size }) => Math.abs(size[0] - 1) < 0.01 && Math.abs(size[1] - CARD.height / CARD.width) < 0.01)
      .filter(({ position }) => position[2] > -4)
      .reduce((most, shape) => (shape.position[1] > most.position[1] ? shape : most));
    const point: MutableVec3 = [0, 0, 0];
    project(after.camera!, ...sheet.position, point);
    expect(Math.hypot(point[0] - down.x - 30, point[1] - down.y - 90)).toBeLessThan(26);
    game.input({ type: 'pointer', phase: 'up', x: down.x + 30, y: down.y + 90 });
    advance(game, 1);
    expect(game.score.value).toBe(0);
    const again = game.seen(at.x, at.y);
    expect(Math.hypot(again.x - down.x, again.y - down.y)).toBeLessThan(0.01);
  });

  it('turns the table from the cloth and never from a card or a button', () => {
    const game = start({}, 5);
    const eye = () => scene(game).camera!.views[0].view.join();
    const base = eye();
    const state = dealOf(5, {});
    const at = grip(solid, state, { pile: 'column', index: 6, count: 1 });
    const card = game.seen(at.x, at.y);
    drag(game, card, { x: card.x - 80, y: card.y });
    advance(game, 1);
    drag(game, button('hint'), { x: button('hint').x - 80, y: button('hint').y });
    advance(game, 1);
    expect(eye()).toBe(base);
    const cloth = game.seen(solid.columnX(1) + 24, 440);
    drag(game, cloth, { x: cloth.x + 80, y: cloth.y });
    expect(eye()).not.toBe(base);
    expect(game.score.value).toBe(0);
  });

  it('goes where the arrow is seen to go, once the table is turned', () => {
    const game = start({}, 5);
    const say = (key: 'left' | 'right' | 'down' | 'up') => {
      press(game, key);
      return game.status.value;
    };
    expect(say('down')).toContain('Colonne 1');
    expect(say('right')).toContain('Colonne 2');
    turnBy(game, 180);
    expect(say('right')).toContain('Colonne 1');
    expect(say('left')).toContain('Colonne 2');
  });
});

describe('what the scene tells', () => {
  it('is the same for two rounds that only differ by hidden cards', () => {
    const state = dealOf(8, {});
    const other: State = {
      ...state, stock: [...state.stock].reverse(), columns: state.columns.map((column): Column => ({ ...column, down: [...column.down].reverse() })),
    };
    const told = ({ look }: ReturnType<typeof viewOf>) => {
      const r3 = look();
      return JSON.stringify([r3.names, r3.shapes('mesh')]);
    };
    expect(told(viewOf(other))).toBe(told(viewOf(state)));
  });

  it('shows a face only once its card turns, on the way there too', () => {
    const game = create({}, 1);
    for (let i = 0; i < 90; i++) {
      game.update(STEP);
      const names = models(game);
      expect(names).toHaveLength(52);
      expect(names.filter((name) => name === 'open' || name === 'turning').length).toBeLessThanOrEqual(COLUMNS);
      if (i < 12) expect(names).not.toContain('open');
    }
    advance(game, 1);
    expect(models(game).filter((name) => name === 'open')).toHaveLength(COLUMNS);
    expect(models(game).filter((name) => name === 'hidden')).toHaveLength(21 + 1);
  });

  it('keeps every card over the cloth, whatever it does', () => {
    const options = { donne: 'gagnable', tirage: 'trois' };
    const game = start(options, 2);
    let state = dealOf(2, options);
    for (const move of solve(state, 3000)!.slice(0, 40)) {
      playByTouch(game, solid, state, move, true);
      state = play(state, move)!;
      for (let i = 0; i < 24; i++) {
        game.update(STEP);
        if (i % 4) continue;
        for (const { position, size } of scene(game).shapes('mesh')) {
          if (Math.abs(size[0] - 1) < 0.01 && Math.abs(size[1] - CARD.height / CARD.width) < 0.01) expect(position[1]).toBeGreaterThan(0.015);
        }
      }
    }
  });

  it('draws the shadows again only when a card has moved', () => {
    const game = start({}, 1);
    const at = () => scene(game).look!.shadows;
    const rest = at();
    advance(game, 1);
    expect(at()).toBe(rest);
    const { x, y } = game.seen(solid.STOCK.x + 24, solid.STOCK.y + 33);
    tap(game, x, y);
    advance(game, 0.1);
    expect(at()).toBeGreaterThan(rest!);
  });

  it.each([['day', testTheme], ['evening', darkTestTheme]])('keeps the ranks, the suits and the marks readable in the light of the %s', (_, theme) => {
    const { mood } = scene(start(), { theme }).look!;
    for (const lit of [1, 0]) {
      const seen = (color: typeof PAPER, material: 'matte' | 'varnish' | 'enamel') => shade(mood!, [0, 1, 0], color, { lit, air: lit ? 1 : 0.8, material });
      const paper = seen(PAPER, 'matte');
      expect(contrast(seen(INKS.black, 'matte'), paper)).toBeGreaterThan(lit ? 7 : 4.5);
      expect(contrast(seen(INKS.red, 'matte'), paper)).toBeGreaterThan(4.5);
      // A closed card is not taken for an open one.
      expect(contrast(seen(BACK_COLORS.lacquer, 'varnish'), paper)).toBeGreaterThan(3);
      // The marks have a dark line around them, for they lie on paper and on cloth.
      expect(contrast(seen(SIGNAL, 'enamel'), seen(WOODS.ebony, 'matte'))).toBeGreaterThan(3);
    }
  });

  it('keeps the index of a card at 9 CSS px or more on a phone 360 wide, and the longest column inside the tray', () => {
    const down = Array.from({ length: 6 }, (_, i) => i);
    const run = Array.from({ length: 12 }, (_, i) => 51 - i);
    const state: State = { ...deal(DECK, 1), columns: [{ down, up: run }, ...Array.from({ length: 6 }, () => ({ down: [], up: [] }))], stock: [], waste: [] };
    const { view } = viewOf(state);
    const scale = 336 / 360;
    const top = view.seen(solid.STOCK.x + 24, solid.STOCK.y + 5);
    const foot = view.seen(solid.STOCK.x + 24, solid.STOCK.y + 23.2);
    expect((foot.y - top.y) * scale).toBeGreaterThanOrEqual(9);
    const steps = solid.stepsOf(state.columns[0]);
    expect(steps.up).toBeGreaterThanOrEqual(25);
    const [one, next] = [solid.upY(state.columns[0], 0), solid.upY(state.columns[0], 1)].map((y) => view.seen(solid.columnX(0) + 24, y + 2).y);
    expect((next - one) * scale).toBeGreaterThanOrEqual(14);
    expect(solid.upY(state.columns[0], 11) + CARD.height).toBeLessThanOrEqual(SOLID.bottom + 0.01);
    const end = view.seen(solid.columnX(0) + 24, SOLID.bottom - 1);
    expect(end.y).toBeLessThan(BUTTON.y - 4);
  });

  it('stays light in every position', () => {
    let [calls, triangles] = [0, 0];
    let i = 0;
    for (const state of positions()) {
      if (i++ % 5 !== 0 && hiddenCount(state) > 0) continue;
      const stats = viewOf(state).look().stats();
      calls = Math.max(calls, stats.drawCalls);
      triangles = Math.max(triangles, stats.triangles);
    }
    // The fans of the end show every face.
    let last!: State;
    for (const state of positions()) if (isWon(state)) last = state;
    const fans = viewOf(last, { won: 1 }).look().stats();
    calls = Math.max(calls, fans.drawCalls);
    triangles = Math.max(triangles, fans.triangles);
    if (process.env.COST) throw new Error(JSON.stringify({ calls, triangles, fans, rest: viewOf(dealOf(1, {})).look().stats() }));
    expect(calls).toBeLessThanOrEqual(40);
    expect(triangles).toBeLessThan(60_000);
  });

  it('writes the number of cards left over the stock, and says how to turn until the first move', () => {
    const texts = (game: SolitaireGame) => {
      const r = createRecordingRenderer(meta.view);
      game.render(r);
      return r.texts();
    };
    const game = start({}, 5);
    expect(texts(game)).toContain('24');
    expect(texts(game).some((text) => text.startsWith('Glisse la table'))).toBe(true);
    const { x, y } = game.seen(solid.STOCK.x + 24, solid.STOCK.y + 33);
    tap(game, x, y);
    expect(texts(game)).toContain('23');
    expect(texts(game).some((text) => text.startsWith('Glisse la table'))).toBe(false);
  });
});

describe('a key while a finger holds something', () => {
  const picture = (game: SolitaireGame) => {
    const r = createRecordingRenderer(meta.view);
    game.render(r);
    return JSON.stringify([r.calls, scene(game).shapes(), scene(game).camera!.views[0].view, game.status.value, game.score.value]);
  };
  const point = (game: SolitaireGame, phase: 'down' | 'move' | 'up', { x, y }: Point) => game.input({ type: 'pointer', phase, x, y });
  /** A deal where a card of a column goes on another one. */
  const [seed, move] = (() => {
    for (let one = 1; ; one++) {
      const state = dealOf(one, {});
      for (const from of sourcesOf(state)) {
        const to = from.pile === 'column' && targetsOf(state, from).find(({ pile }) => pile === 'column');
        if (to) return [one, { type: 'move', from, to }] as const;
      }
    }
  })();

  it.each(['2d', '3d'])('puts the cards back, and the finger then plays nothing where it is lifted: %s', (vue) => {
    const layout = vue === '2d' ? flat : solid;
    const state = dealOf(seed, {});
    for (const key of ['left', 'up', 'primary', 'secondary'] as const) {
      const [game, twin] = [0, 1].map(() => createInSession({ meta, create: createGame }, { options: { vue }, seed }));
      for (const one of [game, twin]) advance(one, 2);
      const at = grip(layout, state, move.from);
      const from = game.seen(at.x, at.y);
      const [home, end] = [layout.positionOf(state, move.from), layout.landingOf(state, move.to, cardsAt(state, move.from)[0])];
      const [a, b] = [game.seen(home.x + 24, home.y + 33), game.seen(end.x + 24, end.y + 33)];
      const to = { x: from.x + b.x - a.x, y: from.y + b.y - a.y };
      const before = picture(game);
      point(game, 'down', from);
      for (const t of [0.3, 0.7, 1]) point(game, 'move', { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
      advance(game, 0.2);
      advance(twin, 0.2);
      expect(picture(game)).not.toBe(before);
      for (const one of [game, twin]) {
        press(one, key);
        advance(one, 1);
      }
      // The cards are home, as if no finger had held them.
      expect(picture(game)).toBe(picture(twin));
      point(game, 'move', { x: to.x + 4, y: to.y });
      point(game, 'up', to);
      for (const one of [game, twin]) advance(one, 1);
      expect(picture(game)).toBe(picture(twin));
      expect(game.score.value).toBe(0);
      // The same drag, alone, plays.
      drag(game, from, to);
      expect(game.status.value).toContain(' sur ');
    }
  });

  it('gives up the stock and the turn of the table as well', () => {
    const [game, twin] = [0, 1].map(() => createInSession({ meta, create: createGame }, { seed }));
    for (const one of [game, twin]) advance(one, 2);
    const stock = game.seen(solid.STOCK.x + 24, solid.STOCK.y + 33);
    point(game, 'down', stock);
    for (const one of [game, twin]) press(one, 'right');
    point(game, 'up', stock);
    for (const one of [game, twin]) advance(one, 1);
    expect(picture(game)).toBe(picture(twin));
    const cloth = { x: 180, y: 440 };
    point(game, 'down', cloth);
    for (const by of [20, 40, 60]) point(game, 'move', { x: cloth.x + by, y: cloth.y });
    advance(game, 0.1);
    const eye = () => scene(game).camera!.views[0].view.join();
    expect(eye()).not.toBe(scene(twin).camera!.views[0].view.join());
    press(game, 'left');
    advance(game, 3);
    const still = eye();
    point(game, 'move', { x: cloth.x - 120, y: cloth.y });
    point(game, 'up', { x: cloth.x - 120, y: cloth.y });
    advance(game, 1);
    expect(eye()).toBe(still);
  });
});
