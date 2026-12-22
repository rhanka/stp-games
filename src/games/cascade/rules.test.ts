import { describe, expect, it, vi } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import game from './index';
import { BUTTONS, CELL, VIEW, WELL, buttonAt, type ButtonId } from './layout';
import {
  COLUMNS, KINDS, MAX_LEVEL, ROWS, SHAPES, cellIndex, clearScore, createPiece, createSupply, emptyGrid, fallInterval, findClears,
  fits, landPiece, levelFor, lockPiece, movePiece, placedCells, removeAndSettle, rotatePiece, type Grid, type Kind,
  type Piece,
} from './rules';
import { LOCK_DELAY, createSession, describeClears, type CascadeInstance } from './session';
import { texts } from './texts';

const [PAIR, STICK, CORNER, SQUARE, FORK] = SHAPES;
const LETTERS: Record<string, Kind | null> = { '.': null, l: 'leaf', d: 'drop', s: 'sun', o: 'stone' };

/** Reads the bottom rows of a well; the rows above are empty. */
function well(...rows: string[]): Grid {
  const cells = rows.flatMap((row) => [...row].map((letter) => LETTERS[letter]));
  return [...emptyGrid().slice(cells.length), ...cells];
}

const positions = (piece: Piece) => placedCells(piece).map(({ x, y }) => `${x},${y}`).sort();
const session = (grid?: Grid, seed = 1, options: Record<string, string> = {}): CascadeInstance => (
  createSession(createTestContext({ seed, meta: game.meta, options }), grid)
);

describe('pieces', () => {
  it('have two to four cells and start inside the well, at the top', () => {
    for (const shape of SHAPES) {
      const piece = createPiece(shape, 'leaf', 'sun');
      expect(piece.cells.length).toBeGreaterThanOrEqual(2);
      expect(piece.cells.length).toBeLessThanOrEqual(4);
      expect(fits(emptyGrid(), piece)).toBe(true);
      expect(Math.min(...placedCells(piece).map((cell) => cell.y))).toBe(0);
    }
  });

  it('come in runs that hold every shape once, the same for the same seed', () => {
    const draw = (seed: number) => {
      const supply = createSupply(createTestContext({ seed }).random);
      return Array.from({ length: 50 }, supply);
    };
    const pieces = draw(4);
    expect(pieces).toEqual(draw(4));
    expect(pieces).not.toEqual(draw(5));
    const sizes = pieces.slice(0, 5).map((piece) => piece.cells.length).sort();
    expect(sizes).toEqual([2, 3, 3, 4, 4]);
    expect(new Set(pieces.flatMap((piece) => piece.cells.map((cell) => cell.kind))).size).toBe(KINDS.length);
    expect(pieces.every((piece) => new Set(piece.cells.map((cell) => cell.kind)).size <= 2)).toBe(true);
  });
});

describe('rotation', () => {
  it('returns to the start after four quarter turns, and undoes a turn the other way', () => {
    for (const shape of SHAPES) {
      const start = { ...createPiece(shape, 'leaf', 'sun'), y: 6 };
      let piece = start;
      for (let i = 0; i < 4; i++) piece = rotatePiece(emptyGrid(), piece)!;
      expect(piece).toEqual(start);
      expect(rotatePiece(emptyGrid(), rotatePiece(emptyGrid(), start)!, false)).toEqual(start);
    }
  });

  it('turns clockwise and carries the symbols along', () => {
    const turned = rotatePiece(emptyGrid(), { ...createPiece(SQUARE, 'leaf', 'sun'), y: 6 })!;
    const kindAt = (x: number, y: number) => turned.cells.find((cell) => cell.x === x && cell.y === y)?.kind;
    // Suns on the right go to the bottom.
    expect([kindAt(0, 0), kindAt(1, 0), kindAt(0, 1), kindAt(1, 1)]).toEqual(['leaf', 'leaf', 'sun', 'sun']);
  });

  it('is pushed away from both walls', () => {
    const upright = rotatePiece(emptyGrid(), { ...createPiece(STICK, 'leaf'), y: 5 })!;
    const left = { ...upright, x: -1 };
    const right = { ...upright, x: COLUMNS - 2 };
    expect(positions(left)).toEqual(['0,5', '0,6', '0,7']);
    expect(positions(right)).toEqual(['7,5', '7,6', '7,7']);
    expect(positions(rotatePiece(emptyGrid(), left)!)).toEqual(['0,6', '1,6', '2,6']);
    expect(positions(rotatePiece(emptyGrid(), right)!)).toEqual(['5,6', '6,6', '7,6']);
  });

  it('is pushed down from the top and up from the floor', () => {
    const stick = createPiece(STICK, 'leaf');
    expect(positions(rotatePiece(emptyGrid(), stick)!)).toEqual(['3,0', '3,1', '3,2']);
    expect(positions(rotatePiece(emptyGrid(), landPiece(emptyGrid(), stick))!)).toEqual(['3,11', '3,12', '3,13']);
  });

  it('is refused when there is no room', () => {
    const grid = well(...Array.from({ length: 6 }, () => 'dsd.dsds'));
    const upright = { ...rotatePiece(emptyGrid(), createPiece(STICK, 'leaf'))!, x: 2, y: 10 };
    expect(fits(grid, upright)).toBe(true);
    expect(rotatePiece(grid, upright)).toBeNull();
  });
});

describe('moves', () => {
  it('stop at the walls, the floor and other cells', () => {
    const pair = createPiece(PAIR, 'leaf');
    expect(movePiece(emptyGrid(), { ...pair, x: 0 }, -1, 0)).toBeNull();
    expect(movePiece(emptyGrid(), { ...pair, x: COLUMNS - 2 }, 1, 0)).toBeNull();
    expect(landPiece(emptyGrid(), pair).y).toBe(ROWS - 1);
    expect(landPiece(well('...d....', '...d....'), pair).y).toBe(ROWS - 3);
  });

  it('lock the symbols in place', () => {
    const grid = lockPiece(emptyGrid(), landPiece(emptyGrid(), createPiece(CORNER, 'leaf', 'sun')));
    expect(grid).toEqual(well('...l....', '...ls...'));
  });
});

describe('clears', () => {
  it('finds a full row, and nothing in an incomplete one', () => {
    expect(findClears(well('ldsoldso'))).toMatchObject({ rows: [ROWS - 1], groups: [] });
    expect(findClears(well('ldsold.o'))).toBeNull();
  });

  it('finds a group of five that touch by a side, not four, not by a corner', () => {
    expect(findClears(well('ll......', '.lll....'))).toMatchObject({ rows: [], groups: [{ kind: 'leaf' }] });
    expect(findClears(well('ll......', '.ll.....'))).toBeNull();
    expect(findClears(well('ll......', 'll......', '..l.....'))).toBeNull();
  });

  it('does not connect the end of a row to the start of the next one', () => {
    expect(findClears(well('.....lll', 'll......'))).toBeNull();
  });

  it('counts a cell shared by a row and a group once', () => {
    const clears = findClears(well('l.......', 'llllsdso'))!;
    expect(clears.rows).toHaveLength(1);
    expect(clears.groups).toHaveLength(1);
    expect(clears.cells).toHaveLength(9);
  });

  it('lets every unsupported cell fall and reports how far', () => {
    const grid = well('d.......', '.s......', 'ldsoldso');
    const settled = removeAndSettle(grid, findClears(grid)!.cells);
    expect(settled.grid).toEqual(well('ds......'));
    expect(settled.falls[cellIndex(0, ROWS - 1)]).toBe(2);
    expect(settled.falls[cellIndex(1, ROWS - 1)]).toBe(1);
  });

  it('scores more along a chain, and speeds up gently except in calm mode', () => {
    expect([clearScore(5, 1), clearScore(5, 2), clearScore(8, 3)]).toEqual([50, 100, 240]);
    expect([levelFor(0), levelFor(39), levelFor(40), levelFor(1e6)]).toEqual([1, 1, 2, MAX_LEVEL]);
    expect(fallInterval(2, false)).toBeLessThan(fallInterval(1, false));
    expect(fallInterval(MAX_LEVEL, false)).toBeGreaterThan(0.1);
    expect(fallInterval(MAX_LEVEL, true)).toBe(fallInterval(1, true));
  });
});

/** Two leaves short of a group of five; the suns above them then join the others. */
const CHAIN_START = well('s.......', 'l.......', 'l.......', 'lssss...');

/** Replaces the falling piece, to test an exact landing. */
function give(instance: CascadeInstance, piece: Piece): void {
  (instance.state as { piece: Piece }).piece = piece;
}

describe('round', () => {
  it('plays a chain through clear and settle, then brings the next piece', () => {
    const instance = session(CHAIN_START);
    // An upright pair of leaves in the second column, resting on the suns.
    const upright = rotatePiece(emptyGrid(), { ...createPiece(PAIR, 'leaf'), y: 3 })!;
    give(instance, { ...upright, x: 0 });
    press(instance, 'primary');
    expect(instance.state.phase).toBe('clear');
    expect(instance.score.value).toBe(50);
    expect(instance.status.value).toBe('5 feuilles : +50 points.');
    advance(instance, 0.6);
    expect(instance.state.phase).toBe('settle');
    advance(instance, 0.4);
    expect(instance.state).toMatchObject({ phase: 'clear', chain: 2 });
    expect(instance.score.value).toBe(150);
    expect(instance.status.value).toBe('Chaîne ×2 : +100 points.');
    advance(instance, 0.6);
    expect(instance.state).toMatchObject({ phase: 'fall', bestChain: 2, clears: null });
    expect(instance.state.grid).toEqual(emptyGrid());
  });

  it('clears a row through play', () => {
    const instance = session(well('ldsold..'));
    give(instance, { ...createPiece(PAIR, 'sun', 'stone'), x: 6 });
    press(instance, 'primary');
    expect(instance.status.value).toBe('1 ligne : +80 points.');
  });

  it('goes up a level with the cleared cells, and never in calm mode', () => {
    for (const [pace, level] of [['progressive', 2], ['calm', 1]] as const) {
      const instance = session(well(...Array.from({ length: 5 }, (_, i) => (i % 2 ? 'dsoldso.' : 'ldsolds.'))), 1, { pace });
      const upright = rotatePiece(emptyGrid(), { ...createPiece(STICK, 'leaf'), y: 3 })!;
      give(instance, { ...upright, x: 6 });
      press(instance, 'primary');
      expect(instance.score.value).toBe(240);
      advance(instance, 1.2);
      give(instance, { ...rotatePiece(emptyGrid(), { ...createPiece(PAIR, 'leaf'), y: 3 })!, x: 6 });
      press(instance, 'primary');
      expect(instance.score.value).toBe(400);
      expect(instance.state.level).toBe(level);
      expect(instance.status.value).toBe(level === 2 ? 'Niveau 2 : +160 points.' : '2 lignes : +160 points.');
    }
  });

  it('replaces the status at the next landing', () => {
    const instance = session();
    expect(instance.status.value).toBe('Placez la première pièce.');
    press(instance, 'primary');
    expect(instance.status.value).toBe('Formez une ligne ou un groupe de 5.');

    const cleared = session(well('ldsold..'));
    give(cleared, { ...createPiece(PAIR, 'sun', 'stone'), x: 6 });
    press(cleared, 'primary');
    advance(cleared, 0.6);
    expect(cleared.state.phase).toBe('fall');
    expect(cleared.status.value).toBe('1 ligne : +80 points.');
    press(cleared, 'primary');
    expect(cleared.status.value).toBe('Formez une ligne ou un groupe de 5.');
  });

  it('keeps every status on one line at 360 px', () => {
    const cells = (count: number) => Array.from({ length: count }, (_, i) => i);
    const group = { kind: 'leaf', cells: cells(24) } as const;
    const large = { rows: [11, 12, 13], cells: cells(48) };
    const lines = Object.values(texts).flatMap((t) => [
      describeClears(t, { ...large, groups: [group] }, 1, 480, null),
      describeClears(t, { ...large, groups: [{ ...group, kind: 'drop' }] }, 1, 480, null),
      describeClears(t, { ...large, groups: [group, group] }, 1, 480, null),
      describeClears(t, { ...large, groups: [group] }, 1, 480, MAX_LEVEL),
      describeClears(t, { ...large, groups: [group] }, 12, 5760, null),
      describeClears(t, { ...large, groups: [group] }, 12, 5760, MAX_LEVEL),
    ]);
    for (const seed of [1, 2, 3, 4, 5]) {
      const instance = session(undefined, seed);
      for (let i = 0; i < 2000 && !instance.outcome.value; i++) {
        if (instance.state.phase === 'fall') {
          press(instance, i % 3 ? 'left' : 'right');
          press(instance, 'primary');
        }
        lines.push(instance.status.value);
        advance(instance, 0.1);
      }
    }
    for (const text of lines) expect(text.length, text).toBeLessThanOrEqual(38);
  });

  it('skips the wait for the fall with reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    try {
      const instance = session(CHAIN_START);
      give(instance, { ...rotatePiece(emptyGrid(), { ...createPiece(PAIR, 'leaf'), y: 3 })!, x: 0 });
      press(instance, 'primary');
      const seen = new Set<string>();
      for (let i = 0; i < 65; i++) {
        advance(instance, 1 / 60);
        seen.add(instance.state.phase);
      }
      expect([...seen]).toEqual(['clear', 'fall']);
      expect(instance.state).toMatchObject({ bestChain: 2, grid: emptyGrid() });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('falls alone, then locks after a delay that a move restarts', () => {
    const instance = session();
    const start = instance.state.piece!.y;
    advance(instance, 1);
    expect(instance.state.piece!.y).toBe(start + 1);
    give(instance, landPiece(emptyGrid(), instance.state.piece!));
    advance(instance, LOCK_DELAY - 0.1);
    press(instance, 'left');
    advance(instance, LOCK_DELAY - 0.1);
    expect(instance.state.grid).toEqual(emptyGrid());
    advance(instance, 0.2);
    expect(instance.state.grid).not.toEqual(emptyGrid());
  });

  it('cannot be delayed for ever by moving a landed piece', () => {
    const instance = session();
    give(instance, landPiece(emptyGrid(), instance.state.piece!));
    for (let i = 0; i < 40; i++) {
      press(instance, i % 2 ? 'left' : 'right');
      advance(instance, 0.3);
    }
    expect(instance.state.grid).not.toEqual(emptyGrid());
  });

  it('goes down faster while down is held, for the current piece only', () => {
    const instance = session();
    instance.input({ type: 'action', action: 'down', phase: 'down' });
    advance(instance, 0.4);
    expect(instance.state.piece!.y).toBeGreaterThan(6);
    advance(instance, 1.2);
    expect(instance.state.grid).not.toEqual(emptyGrid());
    expect(instance.state.piece!.y).toBeLessThan(2);
    instance.input({ type: 'action', action: 'down', phase: 'up' });
  });

  it('repeats a held direction up to the wall and stops on release', () => {
    const instance = session();
    instance.input({ type: 'action', action: 'left', phase: 'down' });
    advance(instance, 0.8);
    instance.input({ type: 'action', action: 'left', phase: 'up' });
    const left = () => Math.min(...placedCells(instance.state.piece!).map((cell) => cell.x));
    expect(left()).toBe(0);
    press(instance, 'right');
    advance(instance, 0.8);
    expect(left()).toBe(1);
  });
});

describe('keyboard and touch', () => {
  const button = (id: ButtonId) => {
    const { x, y, width, height } = BUTTONS.find((b) => b.id === id)!;
    return [x + width / 2, y + height / 2] as const;
  };
  const wellMiddle = [WELL.x + WELL.width / 2, WELL.y + WELL.height / 2] as const;

  it('buttons do the same as keys', () => {
    for (const [id, action] of [
      ['left', 'left'], ['right', 'right'], ['rotate', 'up'], ['down', 'down'], ['drop', 'primary'],
    ] as const) {
      const byTouch = session();
      const byKey = session();
      tap(byTouch, ...button(id));
      press(byKey, action);
      expect(byTouch.state).toEqual(byKey.state);
      expect(byTouch.state).not.toEqual(session().state);
    }
  });

  it('a held button repeats until the finger slides off', () => {
    const instance = session();
    const [x, y] = button('left');
    instance.input({ type: 'pointer', phase: 'down', x, y });
    expect(instance.isHeld('left')).toBe(true);
    instance.input({ type: 'pointer', phase: 'move', x, y: y - 100 });
    expect(instance.isHeld('left')).toBe(false);
    const before = instance.state.piece!.x;
    advance(instance, 0.6);
    expect(instance.state.piece!.x).toBe(before);
  });

  it('a tap on the well turns, secondary turns the other way', () => {
    const instance = session();
    const start = instance.state.piece!.cells;
    tap(instance, ...wellMiddle);
    expect(instance.state.piece!.cells).not.toEqual(start);
    press(instance, 'secondary');
    expect(instance.state.piece!.cells).toEqual(start);
  });

  it('a sideways drag moves cell by cell without turning', () => {
    const instance = session();
    const [x, y] = wellMiddle;
    const { cells, x: start } = instance.state.piece!;
    instance.input({ type: 'pointer', phase: 'down', x, y });
    instance.input({ type: 'pointer', phase: 'move', x: x + 60, y: y + 5 });
    instance.input({ type: 'pointer', phase: 'up', x: x + 60, y: y + 5 });
    instance.input({ type: 'swipe', direction: 'right' });
    expect(instance.state.piece).toMatchObject({ cells, x: start + 2 });
  });

  it('a slanted start does not decide the direction of a drag, and is not a tap', () => {
    const instance = session();
    const [x, y] = wellMiddle;
    give(instance, { ...createPiece(PAIR, 'leaf'), y: 5 });
    const { cells, x: start, y: row } = instance.state.piece!;
    instance.input({ type: 'pointer', phase: 'down', x, y });
    instance.input({ type: 'pointer', phase: 'move', x: x + 10, y: y + 14 });
    instance.input({ type: 'pointer', phase: 'move', x: x + 60, y: y + 16 });
    instance.input({ type: 'pointer', phase: 'up', x: x + 60, y: y + 16 });
    expect(instance.state.piece).toMatchObject({ cells, x: start + 2, y: row });
    instance.input({ type: 'pointer', phase: 'down', x, y });
    instance.input({ type: 'pointer', phase: 'up', x: x + 15, y: y + 15 });
    expect(instance.state.piece).toMatchObject({ cells, x: start + 2, y: row });
  });

  it('a drag past the wall leaves no dead zone on the way back', () => {
    const instance = session();
    const [x, y] = wellMiddle;
    give(instance, { ...createPiece(PAIR, 'leaf'), y: 5 });
    instance.input({ type: 'pointer', phase: 'down', x, y });
    // Ten steps of 26 units, only three of which are possible.
    instance.input({ type: 'pointer', phase: 'move', x: x + 260, y });
    expect(instance.state.piece!.x).toBe(COLUMNS - 2);
    instance.input({ type: 'pointer', phase: 'move', x: x + 234, y });
    expect(instance.state.piece!.x).toBe(COLUMNS - 3);
  });

  it('a quick flick down drops, a slow drag only lowers, a cancelled one never drops', () => {
    const drag = (seconds: number, end: 'up' | 'cancel') => {
      const instance = session();
      const [x, y] = wellMiddle;
      instance.input({ type: 'pointer', phase: 'down', x, y });
      advance(instance, seconds);
      instance.input({ type: 'pointer', phase: 'move', x, y: y + 80 });
      instance.input({ type: 'pointer', phase: end, x, y: y + 80 });
      return instance.state;
    };
    expect(drag(0.1, 'up').grid).not.toEqual(emptyGrid());
    expect(drag(0.5, 'up').grid).toEqual(emptyGrid());
    expect(drag(0.5, 'up').piece!.y).toBeGreaterThanOrEqual(3);
    expect(drag(0.1, 'cancel').grid).toEqual(emptyGrid());
  });

  it('a hovering mouse does nothing', () => {
    const instance = session();
    const before = structuredClone(instance.state);
    instance.input({ type: 'pointer', phase: 'move', x: 20, y: 20 });
    expect(instance.state).toEqual(before);
  });

  it('buttons are at least 44 CSS px at 360 px wide, inside the view, and leave no dead gap', () => {
    const scale = 328 / VIEW.width;
    for (const { x, y, width, height } of BUTTONS) {
      expect(Math.min(width, height) * scale).toBeGreaterThanOrEqual(44);
      expect(x >= 0 && x + width <= VIEW.width && y + height <= VIEW.height).toBe(true);
    }
    for (let x = 0; x <= VIEW.width; x++) {
      for (const y of [BUTTONS[0].y, VIEW.height]) expect(buttonAt(x, y)).not.toBeNull();
    }
    for (const { id, x, y, width, height } of BUTTONS) {
      expect([buttonAt(x, y), buttonAt(x + width - 1, y + height - 1)]).toEqual([id, id]);
    }
    expect([buttonAt(-1, 460), buttonAt(VIEW.width + 1, 460), buttonAt(100, VIEW.height + 1)]).toEqual([null, null, null]);
    expect(buttonAt(WELL.x + WELL.width / 2, WELL.y + WELL.height)).toBeNull();
  });
});

describe('contract', () => {
  it('drives a full round to its outcome, by key and by touch', () => {
    const drop = BUTTONS.find((b) => b.id === 'drop')!;
    for (const seed of [1, 2, 3, 4, 5]) {
      for (const play of [
        (instance: ReturnType<typeof game.create>) => press(instance, 'primary'),
        (instance: ReturnType<typeof game.create>) => tap(instance, drop.x + 10, drop.y + 10),
      ]) {
        const instance = game.create(createTestContext({ seed, meta: game.meta }));
        for (let i = 0; i < 2000 && !instance.outcome.value; i++) {
          play(instance);
          advance(instance, 0.1);
        }
        expect(instance.outcome.value).toMatchObject({ result: 'finished', score: instance.score.value });
        expect(instance.status.value).toBe('Le puits est plein.');
        instance.dispose();
      }
    }
  });

  it('sets the outcome only once the last animation is over', () => {
    const instance = session();
    for (let i = 0; i < 2000 && instance.state.phase !== 'over'; i++) {
      press(instance, 'primary');
      advance(instance, 1 / 60);
    }
    const frame = (reducedMotion: boolean) => {
      const r = createRecordingRenderer({ ...VIEW, reducedMotion });
      instance.render(r);
      return r.calls;
    };
    // Reduced motion draws the end state.
    expect(instance.outcome.value).toBeNull();
    expect(frame(false)).not.toEqual(frame(true));
    advance(instance, 2);
    expect(instance.outcome.value).not.toBeNull();
    expect(frame(false)).toEqual(frame(true));
  });

  it('ends without any input', () => {
    const instance = game.create(createTestContext({ seed: 9, meta: game.meta, options: { pace: 'calm' } }));
    advance(instance, 1200);
    expect(instance.outcome.value?.result).toBe('finished');
  });

  it('renders every phase inside the view without changing the state', () => {
    for (const reducedMotion of [false, true]) {
      const instance = session(CHAIN_START);
      const r = createRecordingRenderer({ ...VIEW, reducedMotion });
      const seen = new Set<string>();
      const draw = () => {
        const before = structuredClone(instance.state);
        r.reset();
        instance.render(r);
        expect(instance.state).toEqual(before);
        seen.add(instance.state.phase);
        for (const call of r.calls) {
          if (call.method === 'rect') {
            const [x, y, width, height] = call.args;
            expect(x >= 0 && y >= 0 && x + width <= VIEW.width && y + height <= VIEW.height).toBe(true);
          } else if (call.method === 'text') {
            const [value, x, , size, , options] = call.args;
            const half = r.measureText(value, size, options) / 2;
            expect(x - half >= 0 && x + half <= VIEW.width).toBe(true);
          }
        }
      };
      draw();
      expect(r.texts()).toEqual(expect.arrayContaining(['Suivante', 'Niveau', 'Tourner', 'Poser']));
      const upright = rotatePiece(emptyGrid(), { ...createPiece(PAIR, 'leaf'), y: 3 })!;
      give(instance, { ...upright, x: 0 });
      press(instance, 'primary');
      draw();
      expect(r.texts()).toContain('+50');
      for (let i = 0; i < 5000 && !instance.outcome.value; i++) {
        if (instance.state.phase === 'fall') press(instance, 'primary');
        advance(instance, 1 / 60);
        draw();
      }
      expect([...seen].sort()).toEqual(['clear', 'fall', 'over', 'settle']);
      expect(r.texts()).toContain('Puits plein');
    }
  });

  it('draws the landing shadow as an empty outline with readable symbols', () => {
    const luminance = (color: readonly number[]) => {
      const [red, green, blue] = color.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };
    for (const kind of KINDS) {
      const instance = session();
      give(instance, createPiece(PAIR, kind));
      const r = createRecordingRenderer(VIEW);
      instance.render(r);
      const start = r.calls.findIndex((call) => call.method === 'rect' && call.args[0] < WELL.x + WELL.width
        && call.args[1] > WELL.y + (ROWS - 1) * CELL && call.args[1] < WELL.y + WELL.height);
      const [box, symbol] = r.calls.slice(start);
      expect(box.method === 'rect' && box.args[5]?.stroke).toBeGreaterThan(0);
      const color = symbol.method === 'poly' ? symbol.args[1] : symbol.method === 'circle' ? symbol.args[3] : null;
      const surface = r.theme.surface;
      const seen = color!.slice(0, 3).map((c, i) => c * color![3] + surface[i] * (1 - color![3]));
      expect((luminance(surface) + 0.05) / (luminance(seen) + 0.05), kind).toBeGreaterThanOrEqual(3);
    }
  });

  it('shows the tiles to be cleared at first, with reduced motion too', () => {
    const instance = session(well('ldsold..'));
    give(instance, { ...createPiece(PAIR, 'sun', 'stone'), x: 6 });
    press(instance, 'primary');
    const polygons = () => {
      const r = createRecordingRenderer({ ...VIEW, reducedMotion: true });
      instance.render(r);
      return r.calls.filter((call) => call.method === 'poly' && call.args[0][1] < WELL.y + WELL.height && call.args[0][0] < WELL.x + WELL.width).length;
    };
    expect(polygons()).toBeGreaterThan(0);
    advance(instance, 0.3);
    expect(polygons()).toBe(0);
  });

  it('draws each symbol with its own shape', () => {
    const outlines = KINDS.map((kind) => {
      const instance = session();
      give(instance, createPiece(FORK, kind));
      const r = createRecordingRenderer(VIEW);
      instance.render(r);
      // Drawing calls of the falling piece: the shapes, whatever the colours.
      return JSON.stringify(r.calls.map((call) => [call.method, call.method === 'poly' ? call.args[0].length : 0]));
    });
    expect(new Set(outlines).size).toBe(KINDS.length);
  });
});
