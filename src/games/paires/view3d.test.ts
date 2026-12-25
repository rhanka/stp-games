import { describe, expect, it } from 'vitest';
import { showsScene } from '../../core/contract';
import { createRandom, randomInt } from '../../core/random';
import { STEP, advance, createEar, createInSession, createRecordingRenderer, createTestContext, darkTestTheme, press, tap, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import { shade } from '../../gl3d/moods';
import { project } from '../../gl3d/picking';
import { RecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3 } from '../../gl3d/types';
import { BACK_COLORS, FACE_THEME, PAPER, WON } from './cards3d';
import module, { type PairesGame, createGame } from './index';
import { HIDES_AT, SHOWS_AT } from './view3d';
import { FACES, MISMATCH_VISIBLE_SECONDS, createDeck, getFace, gridForCards, layoutBoard } from './rules';

const { meta } = module;
const GRIDS = ['12', '16', '24'];

const create = (options: Record<string, string> = {}, seed = 1) => createGame(createTestContext({ seed, meta, options }));
/** The same once the cards are dealt. */
const start = (options?: Record<string, string>, seed?: number) => {
  const game = create(options, seed);
  advance(game, 2);
  return game;
};
/** Notes the names of the models and where each one is shown. */
class Notes extends RecordingRenderer3D {
  readonly names: string[] = [];
  readonly places: { name: string; at: readonly [number, number, number]; up: readonly [number, number, number] }[] = [];
  override still(...args: Parameters<RecordingRenderer3D['still']>) {
    super.still(...args);
    this.names.push(args[0]);
  }
}
const scene = (game: PairesGame, init: { reducedMotion?: boolean; theme?: typeof testTheme } = {}) => new Notes({ ...meta.view, ...init }).record(game);
const names = (game: PairesGame) => scene(game).names.filter((name) => name === 'hidden' || name.startsWith('face:'));
const known = (game: PairesGame) => names(game).filter((name) => name !== 'hidden').sort();
const shadowsOf = (game: PairesGame) => scene(game).look!.shadows;
const tapCard = (game: PairesGame, index: number) => {
  const { x, y } = game.centre(index);
  tap(game, x, y);
};
const deckOf = (seed: number, count: number) => createDeck(createRandom(seed), count / 2);
const twinOf = (deck: readonly string[], index: number) => deck.findIndex((id, i) => i !== index && id === deck[index]);
const otherThan = (deck: readonly string[], index: number) => deck.findIndex((id) => id !== deck[index]);
const pairsOf = (deck: readonly string[]) => [...new Set(deck)].map((id) => [deck.indexOf(id), deck.lastIndexOf(id)]);
/** As two fingers do, in degrees from the view as it is. */
const turnBy = (game: PairesGame, yaw: number, pitch = 0) => {
  game.view!.turn({ phase: 'down', x: 180, y: 600 });
  game.view!.turn({ phase: 'move', x: 180 - yaw / 0.5, y: 600 + pitch / 0.25 });
  game.view!.turn({ phase: 'cancel', x: 0, y: 0 });
};
const drag = (game: PairesGame, from: { x: number; y: number }, by: number) => {
  game.input({ type: 'pointer', phase: 'down', ...from });
  for (let i = 1; i <= 6; i++) {
    game.input({ type: 'pointer', phase: 'move', x: from.x + (by * i) / 6, y: from.y });
    game.update(STEP);
  }
  game.input({ type: 'pointer', phase: 'up', x: from.x + by, y: from.y });
};
const eye = (game: PairesGame) => scene(game).camera!.views[0].view.join();

describe('one round, two views', () => {
  it('opens in 3D, and gives way to the choice of the player', () => {
    const opened = (options: Record<string, string>) => showsScene(module.create(createTestContext({ meta, options })));
    expect([opened({}), opened({ vue: '2d' })]).toEqual([true, false]);
  });

  it.each(GRIDS)('gives the same sentences, scores and outcome for the same touches and keys: %s cards', (grid) => {
    for (const players of ['1', '2']) {
      const count = Number(grid);
      const rounds = ['2d', '3d'].map((vue) => {
        const game = start({ grid, players, vue }, 5);
        const random = createRandom(9);
        const said: unknown[] = [];
        for (let i = 0; i < 260; i++) {
          const index = randomInt(random, count);
          if (i % 5 === 4) {
            press(game, (['up', 'down', 'left', 'right'] as const)[randomInt(random, 4)]);
            press(game, 'primary');
          } else tapCard(game, index);
          advance(game, i % 3 === 0 ? 0.3 : 2.6);
          said.push([game.status.value, game.score.value, game.turn?.value]);
        }
        for (const [a, b] of pairsOf(deckOf(5, count))) {
          tapCard(game, a);
          tapCard(game, b);
          advance(game, 3);
        }
        advance(game, 6);
        return { said, status: game.status.value, outcome: game.outcome.value };
      });
      expect(rounds[1]).toEqual(rounds[0]);
      expect(rounds[0].outcome).not.toBeNull();
    }
  });

  it('keeps every card on its 2D drawing once the scene is flat', () => {
    for (const grid of GRIDS) {
      const game = start({ grid });
      const { cards } = layoutBoard(Number(grid), meta.view.width, meta.view.height);
      game.view!.show('2d');
      const r3 = scene(game);
      const point: MutableVec3 = [0, 0, 0];
      // The boards of the cards: the first mesh of each hidden model.
      const backs = r3.shapes('mesh').filter(({ up, size }) => Math.abs(up[1]) < 0.1 && size[2] < 0.2);
      expect(backs).toHaveLength(Number(grid));
      for (const { x, y, width, height } of cards) {
        const near = backs.some(({ position }) => {
          project(r3.camera!, ...position, point);
          return Math.hypot(point[0] - x - width / 2, point[1] - y - height / 2) < 1;
        });
        expect(near).toBe(true);
      }
    }
  });
});

describe('the secret of the cards', () => {
  it('draws two different decks exactly alike, from every side, from the deal on', () => {
    const [one, other] = [create({}, 1), create({}, 2)];
    expect(deckOf(1, 12)).not.toEqual(deckOf(2, 12));
    // Each table has numbers of its own for its shadows: what could tell something is when they are drawn again. One frame for each picture.
    const last = new Map<PairesGame, number | undefined>();
    const picture = (game: PairesGame) => {
      const r3 = scene(game);
      const { shadows } = r3.look!;
      const drawnAgain = last.get(game) !== shadows;
      last.set(game, shadows);
      return JSON.stringify([r3.names, r3.shapes(), drawnAgain]);
    };
    for (let i = 0; i < 12; i++) {
      expect(picture(other)).toBe(picture(one));
      for (const game of [one, other]) advance(game, 0.2);
    }
    for (const [yaw, pitch] of [[50, -30], [70, 0], [60, 40]]) {
      for (const game of [one, other]) turnBy(game, yaw, pitch);
      expect(picture(other)).toBe(picture(one));
    }
  });

  it('knows a face from the moment its card starts to turn, until it has turned back', () => {
    const seed = 3;
    const deck = deckOf(seed, 12);
    const other = otherThan(deck, 0);
    const game = start({}, seed);
    expect(names(game)).toEqual(Array(12).fill('hidden'));
    tapCard(game, 0);
    expect(known(game)).toEqual([`face:${deck[0]}`]);
    advance(game, 1);
    tapCard(game, other);
    advance(game, 1);
    const both = [`face:${deck[0]}`, `face:${deck[other]}`].sort();
    expect(known(game)).toEqual(both);
    // A third card stays closed, in the scene too.
    tapCard(game, twinOf(deck, 0));
    expect(known(game)).toEqual(both);
    advance(game, 2.5);
    expect(names(game)).toEqual(Array(12).fill('hidden'));
  });

  it('keeps only the faces of the pairs that are won', () => {
    const deck = deckOf(3, 12);
    const game = start({}, 3);
    tapCard(game, 0);
    tapCard(game, twinOf(deck, 0));
    advance(game, 3);
    expect(known(game)).toEqual(Array(2).fill(`face:${deck[0]}`));
    expect(scene(game).names.filter((name) => name === 'won')).toHaveLength(2);
  });
});

describe('the movements', () => {
  const seed = 3;
  const deck = deckOf(seed, 12);
  /** How far each card of the tray has its face up: 1, or -1 for its back. */
  const facesUp = (game: PairesGame) => {
    const r3 = scene(game);
    // The largest flat sheet of a face looks up when its card is open.
    return r3.shapes('mesh').filter(({ color }) => PAPER.every((value, i) => Math.abs(value - color[i]) < 1e-5)).map(({ up }) => up[1]);
  };

  it('shows two cards that differ for the whole time of the rules, then turns them back one after the other', () => {
    const game = start({}, seed);
    tapCard(game, 0);
    advance(game, 0.6);
    tapCard(game, otherThan(deck, 0));
    for (let time = 0.45; time < MISMATCH_VISIBLE_SECONDS - 0.05; time += 0.1) {
      advance(game, time === 0.45 ? 0.45 : 0.1);
      const up = facesUp(game);
      expect(up.length).toBeGreaterThanOrEqual(2);
      expect(Math.min(...up)).toBeGreaterThan(0.6);
    }
    // They lie in their place before they turn: the eye keeps the face and the place together.
    expect(Math.min(...facesUp(game))).toBeGreaterThan(0.99);
    advance(game, 0.4);
    const [first, second] = [...new Set(facesUp(game).map((value) => Math.round(value * 100)))];
    expect(first).not.toBe(second);
    advance(game, 0.6);
    expect(facesUp(game)).toEqual([]);
  });

  it('draws the shadows again while a card moves, and never at rest', () => {
    const game = start({}, seed);
    const r3 = new Notes(meta.view);
    const moment = () => r3.record(game).look!.shadows;
    advance(game, 1);
    const rest = moment();
    advance(game, 1);
    expect(moment()).toBe(rest);
    tapCard(game, 4);
    advance(game, 0.1);
    const moving = moment();
    expect(moving).not.toBe(rest);
    advance(game, 0.1);
    expect(moment()).not.toBe(moving);
    expect(shadowsOf(game)).toBeGreaterThan(0);
  });

  it('gives the outcome once the last pair is home and all the cards rest', () => {
    const game = start({}, seed);
    const pairs = pairsOf(deck);
    pairs.forEach(([a, b], i) => {
      tapCard(game, a);
      tapCard(game, b);
      if (i < pairs.length - 1) advance(game, 0.1);
    });
    advance(game, 1);
    expect(game.outcome.value).toBeNull();
    let seconds = 1;
    for (; !game.outcome.value && seconds < 6; seconds += 0.1) advance(game, 0.1);
    expect(game.outcome.value).not.toBeNull();
    expect(seconds).toBeLessThan(3.6);
    const last = scene(game);
    expect(last.shapes('halo')).toEqual([]);
    expect(last.names.filter((name) => name === 'won')).toHaveLength(12);
    expect(Math.min(...facesUp(game))).toBeGreaterThan(0.99);
  });

  it('shows the end of every movement at once with reduced motion', () => {
    const game = create({}, seed);
    const r3 = () => scene(game, { reducedMotion: true });
    const still = JSON.stringify(r3().shapes());
    advance(game, 0.5);
    expect(JSON.stringify(r3().shapes())).toBe(still);
    for (const [a, b] of pairsOf(deck)) {
      tapCard(game, a);
      tapCard(game, b);
      expect(r3().shapes('halo')).toEqual([]);
      advance(game, 0.1);
    }
    advance(game, 0.4);
    expect(game.outcome.value).not.toBeNull();
  });
});

describe('the sounds', () => {
  const seed = 3;
  const deck = deckOf(seed, 12);
  const [twin, other] = [twinOf(deck, 0), otherThan(deck, 0)];

  it('are those of the 2D view, once for each action, however often the scene is drawn, touched or turned', () => {
    const heard = ['2d', '3d'].map((vue) => {
      const ear = createEar();
      const game = createGame(createTestContext({ seed, meta, options: { vue }, sound: ear.sound }));
      const r3 = new Notes(meta.view);
      const r = createRecordingRenderer(meta.view);
      /** Four frames for each step, as on a fast screen, and a finger that looks for a card. */
      const play = (seconds: number) => {
        for (let time = 0; time < seconds; time += STEP) {
          game.update(STEP);
          for (let i = 0; i < 4; i++) {
            if (vue === '3d') r3.record(game);
            game.render(r);
          }
          game.input({ type: 'pointer', phase: 'move', ...game.centre(5) });
        }
      };
      const act = (index: number, seconds: number) => ear.of(() => {
        tapCard(game, index);
        play(seconds);
      });
      const all = [
        ear.of(() => play(1.5)), act(0, 0.6), act(0, 0.1), act(other, 1), act(twin, 0.1),
        ear.of(() => play(MISMATCH_VISIBLE_SECONDS)), act(0, 0.1), act(twin, 2),
        ear.of(() => { turnBy(game, 40); game.view!.show(vue === '3d' ? '2d' : '3d'); play(1); }),
      ];
      return all;
    });
    expect(heard[1]).toEqual(heard[0]);
    expect(heard[1]).toEqual([[], ['card'], [], ['card'], [], ['card'], ['card'], ['pickup'], []]);
  });

  it('come when the other side of the card is seen, and at once where nothing turns', () => {
    /** Seconds after the call at which each sound is heard, for a card, the two that turn back, and a pair. */
    const times = (vue: string, reducedMotion: boolean) => {
      const after: number[] = [];
      const game = createGame(createTestContext({ seed, meta, options: { vue }, sound: (_, seconds = 0) => { after.push(seconds); } }));
      const look = () => scene(game, { reducedMotion });
      const go = (seconds: number) => {
        look();
        advance(game, seconds);
      };
      go(1.5);
      tapCard(game, 0);
      if (vue === '3d' && !reducedMotion) {
        const upright = () => Math.min(...look().shapes('mesh').filter(({ color }) => PAPER.every((value, i) => Math.abs(value - color[i]) < 1e-5)).map(({ up }) => up[1]));
        advance(game, after[0] - 0.03);
        expect(upright()).toBeLessThan(0);
        advance(game, 0.06);
        expect(upright()).toBeGreaterThan(0);
      }
      go(0.6);
      tapCard(game, other);
      go(MISMATCH_VISIBLE_SECONDS + 1);
      tapCard(game, 0);
      go(0.6);
      tapCard(game, twin);
      return after;
    };
    expect(times('3d', false)).toEqual([SHOWS_AT, SHOWS_AT, HIDES_AT, SHOWS_AT, SHOWS_AT]);
    expect(times('3d', true)).toEqual(Array(5).fill(0));
    expect(times('2d', false)).toEqual(Array(5).fill(0));
  });
});

describe('touch and keys', () => {
  it.each(GRIDS)('answers for no card that is not on its place yet: %s cards', (grid) => {
    const count = Number(grid);
    const deck = deckOf(1, count);
    const places = Array.from({ length: count }, (_, i) => start({ grid }).centre(i));
    const early = create({ grid });
    const said = early.status.value;
    for (const { x, y } of places) tap(early, x, y);
    expect(early.status.value).toBe(said);
    expect(names(early)).toEqual(Array(count).fill('hidden'));
    // The first one is there while the last one still leaves the pile.
    advance(early, 0.5);
    tap(early, places[count - 1].x, places[count - 1].y);
    expect(early.status.value).toBe(said);
    tap(early, places[0].x, places[0].y);
    expect(early.status.value).toMatch(new RegExp(`^${getFace(deck[0]).name}`, 'i'));
    // A finger on the empty tray turns the view, as on the table.
    const other = create({ grid });
    const before = other.view!.moved.value;
    drag(other, places[count - 1], 60);
    expect([before, other.view!.moved.value, other.status.value]).toEqual([false, true, said]);
    // With nothing to show, every card is there at once.
    const calm = create({ grid });
    scene(calm, { reducedMotion: true });
    tap(calm, places[count - 1].x, places[count - 1].y);
    expect(calm.status.value).toMatch(new RegExp(`^${getFace(deck[count - 1]).name}`, 'i'));
  });

  it.each(GRIDS)('opens the card that is seen under the finger, from every side: %s cards', (grid) => {
    const count = Number(grid);
    for (let yaw = 0; yaw < 360; yaw += 60) {
      for (const pitch of [-26, 0, 20]) {
        const game = start({ grid });
        turnBy(game, yaw, pitch);
        const places = Array.from({ length: count }, (_, i) => game.centre(i));
        for (const [i, place] of places.entries()) {
          const round = start({ grid });
          turnBy(round, yaw, pitch);
          tap(round, place.x, place.y);
          expect(round.status.value, `card ${i}, yaw ${yaw}`).toMatch(new RegExp(`^${getFace(deckOf(1, count)[i]).name}`, 'i'));
          if (i >= 4) break; // the picking has its own tests: a corner, an edge and the middle are enough here
        }
      }
    }
  });

  it('turns with a drag on the table or on an open card, and never from a hidden one', () => {
    const game = start();
    const before = eye(game);
    const said = game.status.value;
    drag(game, { x: 180, y: 610 }, 60);
    expect(eye(game)).not.toBe(before);
    expect(game.status.value).toBe(said);

    const other = start();
    drag(other, other.centre(4), 60);
    expect(eye(other)).toBe(before);
    expect(other.status.value).not.toBe(said);
    drag(other, other.centre(4), 60);
    expect(eye(other)).not.toBe(before);
  });

  it('moves the cursor where the player sees the arrow go', () => {
    const deck = deckOf(1, 12);
    const game = start();
    turnBy(game, 180);
    advance(game, 0.5);
    press(game, 'left');
    press(game, 'up');
    press(game, 'primary');
    // Seen from the back, left is to the right of the tray, and away is towards its front.
    expect(game.status.value.toLowerCase()).toContain(getFace(deck[4]).name);
  });

  it('shows the cursor to the keyboard, and not to a finger', () => {
    const game = start();
    const marks = () => scene(game).shapes('mesh').length;
    const without = marks();
    press(game, 'right');
    expect(marks()).toBe(without + 3);
    tapCard(game, 0);
    advance(game, 1);
    press(game, 'left');
    const open = marks();
    tapCard(game, 0);
    expect(marks()).toBe(open - 3);
  });
});

describe('what is seen', () => {
  it.each(GRIDS)('keeps every open card whole, under the line of the score: %s cards', (grid) => {
    const count = Number(grid);
    const { cols } = gridForCards(count);
    for (let i = 0; i < count; i += cols - 1) {
      const game = start({ grid });
      tapCard(game, i);
      advance(game, 1);
      const r3 = scene(game);
      const sheet = r3.shapes('mesh').filter(({ color, up }) => up[1] > 0 && PAPER.every((value, k) => Math.abs(value - color[k]) < 1e-5));
      expect(sheet).toHaveLength(1);
      const point: MutableVec3 = [0, 0, 0];
      const { position, up, size } = sheet[0];
      // Its far and near edges, tilted towards the eye.
      const reach = (size[2] / 2) * 1.3;
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        project(r3.camera!, position[0] + (x * size[0] * 1.3) / 2, position[1] - z * reach * Math.hypot(up[0], up[2]) / 1, position[2] + z * reach * up[1], point);
        expect(point[1]).toBeGreaterThan(50);
        expect(point[1]).toBeLessThan(meta.view.height);
        expect(point[0]).toBeGreaterThan(-4);
        expect(point[0]).toBeLessThan(meta.view.width + 4);
      }
    }
  });

  it('stays light, even with every card open', () => {
    for (const grid of GRIDS) {
      const game = start({ grid });
      const rest = scene(game).stats();
      for (const [a, b] of pairsOf(deckOf(1, Number(grid)))) {
        tapCard(game, a);
        tapCard(game, b);
        advance(game, 0.05);
      }
      advance(game, 1.2);
      const end = scene(game).stats();
      expect(rest.drawCalls).toBeLessThanOrEqual(10);
      expect(rest.triangles).toBeLessThan(14_000);
      expect(end.drawCalls).toBeLessThanOrEqual(23);
      expect(end.triangles).toBeLessThan(26_000);
    }
  });

  it.each([['day', testTheme], ['evening', darkTestTheme]])('keeps the words, the figures and the marks readable in the light of the %s', (_, theme) => {
    const { mood } = scene(start(), { theme }).look!;
    for (const lit of [1, 0]) {
      const seen = (color: typeof PAPER, material: 'matte' | 'varnish') => shade(mood!, [0, 1, 0], color, { lit, air: lit ? 1 : 0.8, material });
      const paper = seen(PAPER, 'matte');
      expect(contrast(seen(FACE_THEME.text, 'matte'), paper)).toBeGreaterThan(lit ? 7 : 4.5);
      expect(contrast(seen(WON, 'matte'), paper)).toBeGreaterThan(3);
      // The main colour of each drawing stands out on the paper.
      for (const { id, colorIndex } of FACES) expect(contrast(seen(FACE_THEME.pieces[colorIndex], 'matte'), paper), id).toBeGreaterThan(2.9);
      // A closed card is not taken for an open one.
      expect(contrast(seen(BACK_COLORS.lacquer, 'varnish'), paper)).toBeGreaterThan(3);
    }
  });

  it('says how to turn until the first card, and only over the scene', () => {
    const help = (game: PairesGame) => {
      const r = createRecordingRenderer(meta.view);
      game.render(r);
      return r.texts().some((text) => text.startsWith('Glisse la table'));
    };
    const game = start();
    expect(help(game)).toBe(true);
    tapCard(game, 0);
    expect(help(game)).toBe(false);
    expect(help(start({ vue: '2d' }))).toBe(false);
  });
});

describe('a key while a finger is down', () => {
  const ARROWS = ['left', 'right', 'up', 'down'] as const;
  const picture = (game: PairesGame) => {
    const r = createRecordingRenderer(meta.view);
    game.render(r);
    return JSON.stringify([r.calls, scene(game).shapes(), eye(game), game.status.value, game.score.value]);
  };
  const point = (game: PairesGame, phase: 'down' | 'move' | 'up', { x, y }: { x: number; y: number }) => game.input({ type: 'pointer', phase, x, y });

  it.each(['2d', '3d'])('leaves the cursor to the keys, and the card that the finger has turned stays so: %s', (vue) => {
    for (const key of ARROWS) {
      // The twin has lifted its finger before the key.
      const [game, twin] = [0, 1].map(() => createInSession({ meta, create: createGame }, { options: { vue }, seed: 1 }));
      for (const one of [game, twin]) {
        advance(one, 2);
        point(one, 'down', one.centre(4));
      }
      point(twin, 'up', twin.centre(4));
      const { value } = game.status;
      expect(value).toContain(getFace(deckOf(1, 12)[4]).name.slice(1));
      for (const one of [game, twin]) press(one, key);
      point(game, 'move', game.centre(0));
      for (const one of [game, twin]) advance(one, 1);
      expect(picture(game)).toBe(picture(twin));
      // Enter turns the card that the arrow has chosen, and not the one under the finger.
      for (const one of [game, twin]) press(one, 'primary');
      point(game, 'move', game.centre(11));
      point(game, 'up', game.centre(11));
      for (const one of [game, twin]) advance(one, 0.5);
      expect(picture(game)).toBe(picture(twin));
      expect(game.status.value).not.toBe(value);
    }
  });

  it.each(['2d', '3d'])('leaves the cursor of the next player where it is, when it was there before the turn has changed: %s', (vue) => {
    const deck = deckOf(1, 12);
    const game = start({ vue, players: '2' });
    press(game, 'left'); // the cursor shows
    tapCard(game, 0);
    point(game, 'down', game.centre(otherThan(deck, 0)));
    press(game, 'left');
    const before = picture(game);
    advance(game, MISMATCH_VISIBLE_SECONDS + 1);
    expect([game.turn!.value, game.status.value]).toEqual([1, 'Joueur 2, retourne une carte.']);
    const still = picture(game);
    expect(still).not.toBe(before);
    for (const phase of ['move', 'up'] as const) {
      point(game, phase, game.centre(11));
      expect(picture(game)).toBe(still);
    }
    // A mouse that hovers takes it again.
    point(game, 'move', game.centre(11));
    expect(picture(game)).not.toBe(still);
  });

  it('ends the turn of the table that the finger was leading', () => {
    for (const key of [...ARROWS, 'primary', 'secondary'] as const) {
      const game = createInSession({ meta, create: createGame }, { seed: 1 });
      advance(game, 2);
      const before = eye(game);
      const cloth = { x: 180, y: meta.view.height - 12 };
      point(game, 'down', cloth);
      for (const by of [20, 40, 60]) point(game, 'move', { x: cloth.x + by, y: cloth.y });
      advance(game, 0.1);
      expect(eye(game)).not.toBe(before);
      press(game, key);
      advance(game, 3);
      const still = eye(game);
      point(game, 'move', { x: cloth.x - 120, y: cloth.y });
      point(game, 'up', { x: cloth.x - 120, y: cloth.y });
      advance(game, 1);
      expect(eye(game)).toBe(still);
    }
  });
});
