import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import {
  advance, costsOf, createEar, createRecordingRenderer, createTestContext, darkTestTheme, type DrawCall, HELP_LIMIT, press, STEP, tap, testTheme,
} from '../../core/testing';
import { luminance } from '../../gl/color';
import { BRASS } from '../../gl/ivory';
import type { Color, Theme } from '../../gl/types';
import { createRandom } from '../../core/random';
import { type Ink, marksOf } from './art';
import { type Cursor, buttonRect, BUTTONS, faceAt, fitBoard, type Frame, MIN_TOUCH, moveCursor, targetAt, tileAt, VIEW } from './board';
import module from './index';
import { LAYOUT_IDS, LAYOUT_SLOTS } from './layouts';
import { type Board, createLayout, deal, freeTiles, isFree, remaining, removePair } from './rules';
import { en, fr, MAX_STATUS, nameOf, type Texts } from './texts';
import { prepareCover } from '../../shell/catalogue/cover';
import { choosePairs, type Kind, SETS } from './tiles';
import doux from './parts/doux';
import laque from './parts/laque';
import { BLOCKED_INK, contrast, LOOK_2D, paletteOf, type TileSkin } from './view';
import { LOOK_3D } from './view3d';
import { energyOf } from '../../shell/catalogue/organise';

const { meta } = module;
type Options = Record<string, string>;
const create = (options: Options = {}, seed = 3) => module.create(createTestContext({ seed, meta, options }));

/** The same deal as the game, built the same way, to know where the tiles are. */
function twin(options: Options = {}, seed = 3): { board: Board; frame: Frame } {
  const { random, options: chosen } = createTestContext({ seed, meta, options });
  const layout = createLayout(LAYOUT_SLOTS[chosen.plateau as keyof typeof LAYOUT_SLOTS]);
  const board = deal(layout, choosePairs(chosen.tuiles as 'images', layout.slots.length / 2, random), random);
  return { board, frame: fitBoard(layout.slots, chosen.vue === '3d' ? LOOK_3D : LOOK_2D) };
}

/** A point of the face where the tile itself is seen, as near to its middle as possible. */
function pointOn(board: Board, frame: Frame, tile: number): { x: number; y: number } {
  const { x, y, z } = board.layout.slots[board.slotOf[tile]];
  const face = faceAt(frame, x, y, z);
  const points = Array.from({ length: 81 }, (_, i) => ({ x: face.x + ((i % 9) + 0.5) * face.width / 9, y: face.y + (Math.floor(i / 9) + 0.5) * face.height / 9 }));
  const far = (point: { x: number; y: number }) => Math.hypot(point.x - face.x - face.width / 2, point.y - face.y - face.height / 2);
  return points.sort((a, b) => far(a) - far(b)).find((point) => tileAt(board, frame, point.x, point.y) === tile)!;
}

const middleOf = (button: (typeof BUTTONS)[number]) => {
  const { x, y, width, height } = buttonRect(button);
  return [x + width / 2, y + height / 2] as const;
};

/** Everything that the shell can see of a game. */
const seen = (game: GameInstance) => [game.status.value, game.score.value, game.outcome.value];
const drawn = (game: GameInstance, reducedMotion = false): DrawCall[] => {
  const r = createRecordingRenderer({ ...meta.view, reducedMotion });
  game.render(r);
  return r.calls;
};

const VIEWS = ['2d', '3d'] as const;

describe('on a phone', () => {
  it('has the size of the stage at 360 x 640, so one unit is one CSS px', () => {
    expect(meta.view).toEqual({ width: 336, height: 494 });
  });

  it.each(LAYOUT_IDS)('%s: every tile can be touched and the whole board is in view', (id) => {
    for (const look of [LOOK_2D, LOOK_3D]) {
      const frame = fitBoard(LAYOUT_SLOTS[id], look);
      expect(frame.scale).toBeGreaterThanOrEqual(MIN_TOUCH);
      expect(frame.scale * frame.depth).toBeGreaterThanOrEqual(MIN_TOUCH);
      for (const { x, y, z } of LAYOUT_SLOTS[id]) {
        const face = faceAt(frame, x, y, z);
        expect(Math.min(face.x - look.liftX * frame.scale, face.y)).toBeGreaterThanOrEqual(3.9);
        expect(face.x + face.width).toBeLessThanOrEqual(VIEW.width - 3.9);
        expect(face.y + face.height + look.liftY * frame.scale).toBeLessThan(buttonRect('undo').y - 5);
      }
    }
  });

  it.each(LAYOUT_IDS)('%s: a free tile is always seen, and a finger on it plays it', (id) => {
    for (const vue of VIEWS) {
      const { board, frame } = twin({ plateau: id, tuiles: 'familles', vue }, 5);
      while (board.left > 0) {
        for (const tile of freeTiles(board)) {
          const { x, y, z } = board.layout.slots[board.slotOf[tile]];
          const face = faceAt(frame, x, y, z);
          let own = 0;
          for (let i = 0; i < 25; i++) {
            const at = [face.x + ((i % 5) + 0.5) * face.width / 5, face.y + (Math.floor(i / 5) + 0.5) * face.height / 5] as const;
            if (tileAt(board, frame, ...at) !== tile) continue;
            own++;
            expect(targetAt(board, frame, ...at)).toEqual({ type: 'tile', tile });
          }
          expect(own / 25, `${vue} ${x},${y},${z}`).toBeGreaterThan(0.3);
        }
        removePair(board, ...board.plan![0]);
      }
    }
  });

  it('has buttons of 44 px, inside the view', () => {
    for (const button of BUTTONS) {
      const { x, y, width, height } = buttonRect(button);
      expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(VIEW.width);
      expect(y + height).toBeLessThanOrEqual(VIEW.height);
    }
    const sizes = drawn(create()).flatMap((call) => (call.method === 'text' ? [call.args[3]] : []));
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
  });
});

describe('touch', () => {
  /** Plays the known order of the deal, one tap after the other. */
  function fullRound(options: Options, seed = 3) {
    const game = create(options, seed);
    const { board, frame } = twin(options, seed);
    const story: unknown[] = [];
    while (board.left > 0) {
      const pair = board.plan![0];
      for (const tile of pair) {
        const { x, y } = pointOn(board, frame, tile);
        tap(game, x, y);
        story.push(seen(game));
        advance(game, 0.1);
      }
      removePair(board, ...pair);
      expect(game.score.value).toBe((board.kinds.length - board.left) / 2);
    }
    expect(game.outcome.value).toBeNull(); // the last pair still flies
    advance(game, 2);
    story.push(seen(game));
    return { game, story };
  }

  it.each(LAYOUT_IDS)('plays a full round of %s, and both views tell the same story', (plateau) => {
    const [flat, solid] = VIEWS.map((vue) => fullRound({ plateau, tuiles: 'familles', vue }));
    expect(solid.story).toEqual(flat.story);
    const pairs = LAYOUT_SLOTS[plateau].length / 2;
    expect(solid.game.outcome.value).toEqual({ result: 'won', score: pairs, message: fr.outcome(pairs, 0, 0) });
    expect(solid.game.status.value).toBe(fr.won);
  });

  it('highlights what the release plays, wherever the finger goes', () => {
    const { board, frame } = twin({ vue: '2d' });
    const random = createRandom(8);
    const [free] = freeTiles(board);
    const start = pointOn(board, frame, free);
    const accent = (game: GameInstance) => {
      const { frames } = paletteOf(createRecordingRenderer().theme);
      return drawn(game).filter((call) => call.method === 'rect' && call.args[4] === frames.pressed).length;
    };
    for (let i = 0; i < 60; i++) {
      const game = create({ vue: '2d' });
      advance(game, 1.5);
      const x = random() * VIEW.width;
      const y = random() * (buttonRect('undo').y - 10);
      game.input({ type: 'pointer', phase: 'down', ...start });
      expect(accent(game)).toBe(1);
      game.input({ type: 'pointer', phase: 'move', x, y });
      const lit = accent(game);
      const target = Math.hypot(x - start.x, y - start.y) <= 14 ? { type: 'tile' as const, tile: free } : targetAt(board, frame, x, y);
      const plays = target.type === 'tile' && isFree(board, target.tile);
      expect(lit).toBe(plays ? 1 : 0);
      game.input({ type: 'pointer', phase: 'up', x, y });
      if (plays) expect(game.status.value).toBe(fr.picked(nameOf(fr, board.kinds[target.tile])));
      else expect([fr.covered, fr.squeezed, fr.table]).toContain(game.status.value);
    }
  });

  it('takes a slow press and a small slide, and nothing from a hover or a cancelled touch', () => {
    for (const vue of VIEWS) {
      const { board, frame } = twin({ vue });
      const [free] = freeTiles(board);
      const at = pointOn(board, frame, free);
      const game = create({ vue });
      const before = JSON.stringify(drawn(game));
      game.input({ type: 'pointer', phase: 'move', ...at });
      expect(JSON.stringify(drawn(game))).toBe(before);
      game.input({ type: 'pointer', phase: 'up', ...at });
      game.input({ type: 'pointer', phase: 'down', ...at });
      game.input({ type: 'pointer', phase: 'cancel', ...at });
      expect(game.status.value).toBe(fr.start);
      game.input({ type: 'pointer', phase: 'down', ...at });
      advance(game, 4);
      game.input({ type: 'pointer', phase: 'move', x: at.x + 9, y: at.y + 9 });
      game.input({ type: 'pointer', phase: 'up', x: at.x + 9, y: at.y + 9 });
      game.input({ type: 'swipe', direction: 'right' });
      expect(game.status.value).toBe(fr.picked(nameOf(fr, board.kinds[free])));
    }
  });

  it('answers every tap on the screen with a sentence or a picture', () => {
    for (const vue of VIEWS) {
      for (let y = 10; y < VIEW.height; y += 48) {
        for (let x = 10; x < VIEW.width; x += 45) {
          const game = create({ plateau: 'papillon', vue });
          advance(game, 1.5);
          const before = [game.status.value, JSON.stringify(drawn(game))].join();
          tap(game, x, y);
          game.update(STEP);
          expect([game.status.value, JSON.stringify(drawn(game))].join()).not.toBe(before);
        }
      }
    }
  });

  const targetsItself = (board: Board, frame: Frame, tile: number) => {
    const at = pointOn(board, frame, tile);
    if (!at) return false;
    const target = targetAt(board, frame, at.x, at.y);
    return target.type === 'tile' && target.tile === tile;
  };

  it('shows why a tile is blocked, then lets the marks go', () => {
    const game = create({ vue: '2d' });
    const { board, frame } = twin({ vue: '2d' });
    const blocked = remaining(board).find((tile) => !isFree(board, tile) && targetsItself(board, frame, tile))!;
    const { x, y } = pointOn(board, frame, blocked);
    const { marked } = paletteOf(createRecordingRenderer().theme).frames;
    const marks = () => drawn(game).filter((call) => call.method === 'rect' && call.args[4] === marked).length;
    tap(game, x, y);
    expect([fr.covered, fr.squeezed]).toContain(game.status.value);
    expect(marks()).toBeGreaterThan(0);
    advance(game, 2);
    expect(marks()).toBe(0);
  });

  it('plays what is seen under the finger, blocked or free, and helps only beside the tiles', () => {
    for (const vue of VIEWS) {
      for (const plateau of LAYOUT_IDS) {
        const { board, frame } = twin({ plateau, vue });
        for (let y = 5; y < buttonRect('undo').y - 5; y += 7) {
          for (let x = 5; x < VIEW.width; x += 7) {
            const tile = tileAt(board, frame, x, y);
            const target = targetAt(board, frame, x, y);
            if (tile >= 0) expect(target).toEqual({ type: 'tile', tile });
            else if (target.type === 'tile') expect(isFree(board, target.tile)).toBe(true);
          }
        }
      }
    }
  });

  it('lands the flying tiles under a finger, so that the picture and the choice agree', () => {
    const game = create({ vue: '2d' });
    const { board, frame } = twin({ vue: '2d' });
    advance(game, 0.1);
    const { face } = paletteOf(testTheme);
    const faces = () => JSON.stringify(drawn(game).flatMap((call) => (call.method === 'rect' && call.args[4] === face ? [call.args.slice(0, 4)] : [])).sort());
    const flying = faces();
    const at = pointOn(board, frame, freeTiles(board)[0]);
    game.input({ type: 'pointer', phase: 'down', ...at });
    const landed = faces();
    expect(landed).not.toBe(flying);
    advance(game, 2);
    expect(faces()).toBe(landed);
  });

  it('undoes, hints and shuffles with the buttons', () => {
    for (const vue of VIEWS) {
      const game = create({ vue });
      tap(game, ...middleOf('undo'));
      expect(game.status.value).toBe(fr.nothingToUndo);
      tap(game, ...middleOf('hint'));
      expect(game.status.value).toBe(fr.sureHint);
      const { board, frame } = twin({ vue });
      for (const tile of board.plan![0]) {
        const { x, y } = pointOn(board, frame, tile);
        tap(game, x, y);
      }
      expect(game.score.value).toBe(1);
      tap(game, ...middleOf('undo'));
      expect([game.status.value, game.score.value]).toEqual([fr.returned, 0]);
      tap(game, ...middleOf('shuffle'));
      expect(game.status.value).toBe(fr.shuffled);
      tap(game, ...middleOf('undo'));
      expect(game.status.value).toBe(fr.unshuffled);
    }
  });
});

describe('keyboard', () => {
  /** The cursor as a player sees it: the frame drawn around a tile or a button. */
  function cursorOf(game: GameInstance, board: Board, frame: Frame): Cursor {
    const { theme } = createRecordingRenderer();
    const ring = drawn(game, true).findLast((call) => call.method === 'rect' && call.args[4] === theme.text && (call.args[5]?.stroke ?? 0) >= 3);
    if (ring?.method !== 'rect') throw new Error('No cursor is drawn');
    const [x, y, width, height] = ring.args;
    const cursors: Cursor[] = [...freeTiles(board).map((tile) => ({ type: 'tile' as const, tile })), ...BUTTONS.map((button) => ({ type: 'button' as const, button }))];
    // A picked tile stands a little higher than its place.
    const gap = (cursor: Cursor) => {
      const slot = cursor.type === 'tile' ? board.layout.slots[board.slotOf[cursor.tile]] : null;
      const rect = slot ? faceAt(frame, slot.x, slot.y, slot.z) : buttonRect((cursor as { button: (typeof BUTTONS)[number] }).button);
      return Math.hypot(rect.x + rect.width / 2 - x - width / 2, rect.y + rect.height / 2 - y - height / 2);
    };
    const nearest = cursors.sort((one, other) => gap(one) - gap(other))[0];
    expect(gap(nearest)).toBeLessThan(12);
    return nearest;
  }

  const same = (a: Cursor, b: Cursor) => JSON.stringify(a) === JSON.stringify(b);

  /** The shortest way from one place to another with the arrows. */
  function way(board: Board, frame: Frame, from: Cursor, to: Cursor): ('up' | 'down' | 'left' | 'right')[] {
    const paths = [{ at: from, keys: [] as ('up' | 'down' | 'left' | 'right')[] }];
    for (const { at, keys } of paths) {
      if (same(at, to)) return keys;
      for (const key of ['up', 'down', 'left', 'right'] as const) {
        const next = moveCursor(board, frame, at, key);
        if (!paths.some((path) => same(path.at, next))) paths.push({ at: next, keys: [...keys, key] });
      }
    }
    throw new Error('No way there');
  }

  it.each([['nid', '3d'], ['pont', '2d'], ['montagne', '3d']])('plays a full round of %s in %s', (plateau, vue) => {
    const options = { plateau, tuiles: 'familles', vue };
    const game = create(options);
    const { board, frame } = twin(options);
    press(game, 'right'); // shows the cursor
    let most = 0;
    while (board.left > 0) {
      const pair = board.plan![0];
      for (const tile of pair) {
        const keys = way(board, frame, cursorOf(game, board, frame), { type: 'tile', tile });
        most = Math.max(most, keys.length);
        for (const key of keys) press(game, key);
        press(game, 'primary');
      }
      removePair(board, ...pair);
      expect(game.score.value).toBe((board.kinds.length - board.left) / 2);
    }
    advance(game, 2);
    expect(game.outcome.value?.result).toBe('won');
    expect(most).toBeLessThan(12);
  });

  it('shows no cursor while the last pair flies away', () => {
    const options = { vue: '2d' };
    const game = create(options);
    const { board, frame } = twin(options);
    press(game, 'right');
    while (board.left > 0) {
      const pair = board.plan![0];
      for (const tile of pair) {
        for (const key of way(board, frame, cursorOf(game, board, frame), { type: 'tile', tile })) press(game, key);
        press(game, 'primary');
      }
      removePair(board, ...pair);
    }
    expect(game.outcome.value).toBeNull();
    expect(drawn(game).some((call) => call.method === 'rect' && call.args[4] === testTheme.text && (call.args[5]?.stroke ?? 0) >= 3)).toBe(false);
  });

  it('reaches every free tile and every button, from anywhere', () => {
    for (const plateau of LAYOUT_IDS) {
      const { board, frame } = twin({ plateau, tuiles: 'familles', vue: '3d' }, 6);
      while (board.left > 0) {
        const key = (cursor: Cursor) => (cursor.type === 'tile' ? `t${cursor.tile}` : cursor.button);
        const all = [...freeTiles(board).map((tile) => `t${tile}`), ...BUTTONS].sort();
        const first: Cursor = { type: 'button', button: 'undo' };
        const found = new Map<string, Cursor>([[key(first), first]]);
        for (const cursor of found.values()) {
          for (const direction of ['up', 'down', 'left', 'right'] as const) {
            const next = moveCursor(board, frame, cursor, direction);
            if (!found.has(key(next))) found.set(key(next), next);
          }
          // From any tile, going down long enough leads to the buttons.
          let down = cursor;
          for (let i = 0; i < 30 && down.type === 'tile'; i++) down = moveCursor(board, frame, down, 'down');
          expect(down.type).toBe('button');
        }
        expect([...found.keys()].sort()).toEqual(all);
        removePair(board, ...board.plan![0]);
      }
    }
  });

  it('puts the picked tile back, then undoes, with the second key', () => {
    const game = create();
    press(game, 'up');
    press(game, 'primary');
    expect(game.status.value).toMatch(/double/);
    press(game, 'secondary');
    expect(game.status.value).toBe(fr.dropped);
    press(game, 'secondary');
    expect(game.status.value).toBe(fr.nothingToUndo);
  });
});

describe('when no pair is left', () => {
  it('says so, lights the ways out, and goes on after a shuffle', () => {
    let met = 0;
    for (let seed = 1; seed <= 30 && met < 3; seed++) {
      const options = { plateau: 'escargot', tuiles: 'familles', vue: '3d' };
      const { board, frame } = twin(options, seed);
      const game = create(options, seed);
      // Always the first pair in sight, without thinking.
      for (;;) {
        const free = freeTiles(board);
        const pair = free.flatMap((a) => free.filter((b) => b > a && board.kinds[a] === board.kinds[b]).map((b) => [a, b] as const))[0];
        if (!pair) break;
        for (const tile of pair) {
          const { x, y } = pointOn(board, frame, tile);
          tap(game, x, y);
        }
        removePair(board, ...pair);
      }
      if (board.left === 0) continue;
      met++;
      expect(game.status.value).toBe(fr.stuck);
      advance(game, 30);
      expect(game.outcome.value).toBeNull(); // no defeat, no hurry
      // Of brass: its edge is drawn under the button and around it.
      expect(drawn(game).filter((call) => call.method === 'rect' && call.args[4] === BRASS.day.edge).length).toBe(4);
      tap(game, ...middleOf('shuffle'));
      expect(game.status.value).toBe(fr.shuffled);
      tap(game, ...middleOf('hint'));
      expect(game.status.value).toBe(fr.sureHint);
    }
    expect(met).toBe(3);
  });
});

describe('help and catalogue', () => {
  it('explains the first pair in the help line, then keeps quiet', () => {
    const game = create();
    const { board, frame } = twin();
    expect(game.hint!.value).toBe(fr.help.free);
    const [a, b] = board.plan![0].map((tile) => pointOn(board, frame, tile));
    tap(game, a.x, a.y);
    expect(game.hint!.value).toBe(fr.help.twin);
    tap(game, b.x, b.y);
    expect(game.hint!.value).toBe('');
    for (const texts of [fr, en]) for (const line of Object.values(texts.help)) expect(line.length, line).toBeLessThanOrEqual(HELP_LIMIT);
  });

  it('shows twin tiles on its picture, one of them picked', () => {
    const { game, area } = prepareCover(module);
    expect(game.status.value).toBe(fr.picked(fr.names.lapin));
    const { board, frame } = twin({ ...module.cover!.options, vue: '2d' }, module.cover!.seed);
    const inside = freeTiles(board).filter((tile) => {
      const { x, y, z } = board.layout.slots[board.slotOf[tile]];
      const face = faceAt(frame, x, y, z);
      return face.x > area.x && face.y > area.y && face.x + face.width < area.x + area.size && face.y + face.height < area.y + area.size;
    });
    expect(inside.filter((tile) => board.kinds[tile] === 'lapin').length).toBe(2);
    expect((frame.scale / area.size) * 104).toBeGreaterThan(30); // CSS px of a tile on a small card
  });
});

describe('texts', () => {
  const lines = (texts: Texts) => [
    texts.start, texts.dropped, texts.covered, texts.squeezed, texts.left(71), texts.last, texts.returned, texts.shuffled, texts.unshuffled,
    texts.sureHint, texts.unsureHint, texts.table, texts.nothingToUndo, texts.stuck, texts.won,
    ...[...SETS.images, ...SETS.familles].map((kind) => texts.picked(nameOf(texts, kind))),
  ];

  it('keeps every status on one line, in both languages', () => {
    for (const texts of [fr, en]) for (const line of lines(texts)) expect(line.length, line).toBeLessThanOrEqual(MAX_STATUS);
  });

  it('gives every tile its own name, in both languages', () => {
    const kinds = [...new Set<Kind>([...SETS.images, ...SETS.familles])];
    for (const texts of [fr, en]) expect(new Set(kinds.map((kind) => nameOf(texts, kind))).size).toBe(kinds.length);
  });

  it('has the same keys in both languages', () => {
    const keys = (value: object): string[] => Object.entries(value).flatMap(([key, item]) =>
      (typeof item === 'object' && !Array.isArray(item) ? keys(item).map((inner) => `${key}.${inner}`) : [key])).sort();
    expect(keys(en)).toEqual(keys(fr));
    expect(en.rules.length).toBe(fr.rules.length);
  });
});

const hex = (value: number): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];

/** Fixed copy of the dark default theme, converted from oklch() to sRGB, for the colours used here. */
const darkTheme: Theme = {
  ...testTheme,
  dark: true,
  background: hex(0x080c10), surface: hex(0x0f141a), raised: hex(0x13191f), inverse: hex(0xeff2f5),
  text: hex(0xeff2f5), textMuted: hex(0x8a939d), textInverse: hex(0x080c10), borderStrong: hex(0x474e56),
  pieces: [hex(0x5386ac), hex(0xe89b3e), ...testTheme.pieces.slice(2, 4), hex(0x53af65), ...testTheme.pieces.slice(5)] as unknown as Theme['pieces'],
};

const LOOK_CASES: readonly (readonly [string, TileSkin | undefined])[] = [['salon', undefined], ['laque', laque], ['doux', doux]];
const THEME_CASES: readonly (readonly [string, Theme])[] = [['light', testTheme], ['evening', darkTestTheme], ['dark', darkTheme]];

describe.each(LOOK_CASES)('drawings, %s look', (lookName, skin) => {
  describe.each(THEME_CASES)('%s theme', (_name, theme) => {
    const palette = paletteOf(theme, skin);

    it('keeps bright faces, clear table contour, and tells free tiles from blocked ones', () => {
      expect(luminance(palette.face)).toBeGreaterThanOrEqual(0.75);
      if (lookName === 'laque') {
        expect(palette.face[2]).toBeGreaterThanOrEqual(palette.face[1]);
        expect(palette.face[1]).toBeGreaterThanOrEqual(palette.face[0]);
      } else {
        expect(palette.face[0]).toBeGreaterThanOrEqual(palette.face[1]);
        expect(palette.face[1]).toBeGreaterThanOrEqual(palette.face[2]);
      }
      expect(contrast(palette.face, palette.faceBlocked)).toBeGreaterThan(1.5);
      expect(contrast(palette.face, palette.table)).toBeGreaterThanOrEqual(3);
      expect(contrast(palette.faceBlocked, palette.table)).toBeGreaterThanOrEqual(3);
      expect(contrast(palette.frames.free, palette.face)).toBeGreaterThan(2);
      expect(contrast(palette.frames.free, palette.faceBlocked)).toBeGreaterThanOrEqual(3.2);
    });

    it('keeps every drawing visible, also on a blocked tile', () => {
      // The light parts and the holes lie on another ink, so they are not measured against the tile.
      const inks = [...new Set([...SETS.images, ...SETS.familles].flatMap((kind) => marksOf(kind).map(({ ink }) => ink)))]
        .filter((ink: Ink) => ink !== 'pale' && ink !== 'face' && ink !== 'dot');
      expect(inks.length).toBeGreaterThan(8);
      for (const ink of inks) {
        expect(contrast(palette.inks[ink], palette.face), ink).toBeGreaterThanOrEqual(4.5);
        expect(contrast(palette.inksBlocked[ink], palette.faceBlocked), ink).toBeGreaterThanOrEqual(BLOCKED_INK);
        expect(contrast(palette.inksBlocked[ink], palette.faceBlocked), ink).toBeLessThan(contrast(palette.inks.ink, palette.face));
      }
    });
  });
});

it('gives every tile its own shapes, whatever the colours', () => {
  const kinds = [...new Set<Kind>([...SETS.images, ...SETS.familles])];
  const shapes = kinds.map((kind) => JSON.stringify(marksOf(kind).map(({ ink: _ink, ...shape }) => shape)));
  expect(new Set(shapes).size).toBe(kinds.length);
});

it('marks a hinted tile and one that blocks another in different places', () => {
  const { frames } = paletteOf(testTheme);
  const diamonds = (game: GameInstance, color: Color) => drawn(game, true)
    .flatMap((call) => (call.method === 'rect' && call.args[4] === color && call.args[5]?.rotation ? [call.args] : []));
  const game = create({ vue: '2d' });
  tap(game, ...middleOf('hint'));
  const { board, frame } = twin({ vue: '2d' });
  const hinted = diamonds(game, frames.hinted).slice(0, 4).map(([left, , width]) => left + width / 2);
  expect(hinted.length).toBe(4);
  for (const at of hinted) expect(hinted.filter((other) => Math.abs(other - at) < 1).length).toBe(2); // two on each side
  const blocked = remaining(board).find((tile) => !isFree(board, tile) && pointOn(board, frame, tile))!;
  const point = pointOn(board, frame, blocked);
  tap(game, point.x, point.y);
  const marked = diamonds(game, frames.marked).slice(0, 4).map(([left, , width]) => left + width / 2);
  expect(marked.length).toBe(4);
  expect(new Set(marked.map(Math.round)).size).toBe(3); // left, middle twice, right
});

it('frames the free tiles only', () => {
  const palette = paletteOf(createRecordingRenderer().theme);
  const { board } = twin({ vue: '2d' });
  const frames = drawn(create({ vue: '2d' })).filter((call) => call.method === 'rect' && call.args[4] === palette.frames.free && call.args[5]?.stroke);
  expect(frames.length).toBe(freeTiles(board).length);
});

it('takes little time for each step, even when it looks for a new plan', () => {
  const options = { plateau: 'montagne', tuiles: 'familles', vue: '3d' };
  const steps = costsOf((measure) => {
    const game = create(options, 4);
    const { board, frame } = twin(options, 4);
    while (board.plan) {
      const free = freeTiles(board);
      const pairs = free.flatMap((a) => free.filter((b) => b > a && board.kinds[a] === board.kinds[b]).map((b) => [a, b] as const));
      const pair = pairs.find((other) => !board.plan!.some((known) => known.includes(other[0]) && known.includes(other[1]))) ?? pairs[0];
      if (!pair) break;
      for (const tile of pair) {
        const { x, y } = pointOn(board, frame, tile);
        tap(game, x, y);
      }
      removePair(board, ...pair);
    }
    for (let step = 0; step < 300; step++) measure(() => game.update(STEP));
  });
  expect(Math.max(...steps)).toBeLessThan(4);
});

it('is calm for the time limits', () => {
  expect(energyOf(module.meta)).toBe('calm');
});

it('gives one sound to each touch, and none to a table that nobody touches', () => {
  const ear = createEar();
  const later: number[] = [];
  const options = { vue: '2d' };
  const game = module.create(createTestContext({ seed: 3, meta, options, sound: (effect, after = 0) => { ear.sound(effect); later.push(after); } }));
  const { board, frame } = twin(options);
  const touch = (tile: number) => ear.of(() => {
    const { x, y } = pointOn(board, frame, tile);
    tap(game, x, y);
  });
  const push = (button: (typeof BUTTONS)[number]) => ear.of(() => tap(game, ...middleOf(button)));
  expect(ear.of(() => { advance(game, 3); })).toEqual([]);
  expect(push('undo')).toEqual(['error']);
  expect(push('hint')).toEqual([]);
  const [first, second] = board.plan![0];
  expect(touch(first), 'picked').toEqual(['tap']);
  expect(touch(first), 'let go').toEqual(['tap']);
  expect(ear.of(() => tap(game, 2, 2)), 'beside the tiles').toEqual([]);
  expect(touch(remaining(board).find((tile) => !isFree(board, tile) && pointOn(board, frame, tile))!), 'blocked').toEqual(['error']);
  touch(first);
  expect(touch(second), 'a pair').toEqual(['wood']);
  expect(later.at(-1), 'when the twins meet').toBeCloseTo(0.22, 2);
  expect(push('undo'), 'the pair comes back').toEqual(['move']);
  expect(push('shuffle')).toEqual(['card']);
  expect(ear.of(() => { advance(game, 3); })).toEqual([]);
});
