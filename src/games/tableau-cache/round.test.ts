// The round that every grid of the family shares, played on this one.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameContext, GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import module, { game as spec, PATH, read } from './index';
import { en, fr } from './texts';
import { boardFor } from './view';
import { setClock } from '../../grids/game';
import { cellRect, CLOSE, layoutFor, stoneRect, UPRIGHT, VIEW } from '../../grids/layout';
import { followHints, middleOf, openGrid } from '../../grids/testing';
import { texts } from '../../grids/texts';

const board = boardFor({ columns: 5, rows: 5 });
const at = (cell: number) => middleOf(cellRect(board, cell));
const sheetOf = (round: GameInstance) => (round as unknown as { sheet: { values: Int8Array; without: Uint16Array; hint: unknown; gifts: number; cursor: number } }).sheet;
const written = (round: GameInstance) => [...sheetOf(round).values].map((value) => (value < 0 ? '.' : value)).join('');
const pointer = (round: GameInstance, phase: 'down' | 'move' | 'up' | 'cancel', cell: number) => {
  const [x, y] = at(cell);
  round.input({ type: 'pointer', phase, x, y });
};

describe('the finger', () => {
  it('writes with a tap, notes the other mark with a second one, and clears the cell with a third one', () => {
    const round = openGrid(module);
    tap(round, ...at(7));
    expect(written(round)).toBe('.......1.................');
    tap(round, ...at(7));
    expect(written(round)).toBe('.......0.................');
    tap(round, ...at(7));
    expect(written(round)).toBe('.'.repeat(25));
    // With the other brush, in the other order.
    tap(round, ...middleOf(UPRIGHT.brushes(2)[1]));
    for (const sign of ['0', '1', '.']) {
      tap(round, ...at(7));
      expect(written(round)[7]).toBe(sign);
    }
  });

  it('paints a line, however it shakes, and unpaints what it leaves', () => {
    const round = openGrid(module);
    pointer(round, 'down', 5);
    for (const cell of [6, 12, 8, 14]) pointer(round, 'move', cell);
    expect(written(round)).toBe('.....11111...............');
    pointer(round, 'move', 7);
    pointer(round, 'up', 7);
    expect(written(round)).toBe('.....111.................');
    tap(round, ...middleOf(UPRIGHT.buttons[0]));
    expect(written(round)).toBe('.'.repeat(25));
  });

  it('changes only the cells that were like the first one', () => {
    const round = openGrid(module);
    tap(round, ...middleOf(UPRIGHT.brushes(2)[1]));
    tap(round, ...at(6));
    tap(round, ...middleOf(UPRIGHT.brushes(2)[0]));
    pointer(round, 'down', 5);
    pointer(round, 'move', 8);
    pointer(round, 'up', 8);
    expect(written(round)).toBe('.....1011................');
  });

  it('writes the other mark when it stays, once', () => {
    const round = openGrid(module);
    pointer(round, 'down', 3);
    advance(round, 0.6);
    pointer(round, 'up', 3);
    expect(written(round)).toBe('...0.....................');
  });

  it('leaves nothing of a gesture that was given up', () => {
    const round = openGrid(module);
    pointer(round, 'down', 5);
    pointer(round, 'move', 8);
    pointer(round, 'cancel', 8);
    expect(written(round)).toBe('.'.repeat(25));
    pointer(round, 'up', 8);
    expect(written(round)).toBe('.'.repeat(25));
  });
});

describe('the keys', () => {
  it('go around the grid, then down to the brushes and the buttons, and back', () => {
    const round = openGrid(module);
    press(round, 'right');
    press(round, 'primary');
    press(round, 'down');
    press(round, 'secondary');
    expect(written(round)).toBe('.1....0..................');
    for (let i = 0; i < 6; i++) press(round, 'down');
    press(round, 'right');
    press(round, 'primary');
    expect(sheetOf(round).hint).not.toBeNull();
    press(round, 'secondary');
    expect(sheetOf(round).hint).toBeNull();
    press(round, 'primary');
    expect(written(round)[21]).toBe('1');
  });

  it('are told where they go, what is there and what its lines ask', () => {
    const round = openGrid(module, {}, { prepared: 's1' });
    press(round, 'right');
    expect(round.status.value).toBe(fr.cell(-1, 1, [1], 2, [4]));
    expect(round.status.value).toBe('Case à trouver. Rangée 1 : 1. Colonne 2 : 4.');
    // The scene shows it already.
    expect(round.written!.value).toBe(true);
    press(round, 'primary');
    press(round, 'down');
    expect(round.status.value).toContain('Rangée 2 : 3. Colonne 2 : 4.');
    tap(round, ...at(7));
    expect(round.written!.value).toBe(false);
    // A tile, then a cross beside it where the row asks for five: what is wrong stays in sight while the keys go on.
    const other = openGrid(module, {}, { prepared: 's1|..........10.............' });
    press(other, 'right');
    expect(other.status.value).toBe(fr.cell(-1, 1, [1], 2, [4]));
    expect(other.hint!.value).toBe(fr.badCross);
    press(other, 'primary');
    expect(other.hint!.value).toBe('');
  });
});

it('tells the keys which brush is chosen, and the buttons', () => {
  const round = openGrid(module, {}, { prepared: 's1' });
  for (let i = 0; i < 5; i++) press(round, 'down');
  expect(round.status.value).toBe('Choisi : Carreau.');
  press(round, 'right');
  expect(round.status.value).toBe('Vide.');
  press(round, 'primary');
  expect(round.status.value).toBe('Choisi : Vide.');
  press(round, 'up');
  expect(round.status.value).toContain('Rangée 5');
});

describe('the hint', () => {
  it('shows a mistake before anything else, and takes it off', () => {
    const round = openGrid(module);
    tap(round, ...at(0));
    tap(round, ...middleOf(UPRIGHT.buttons[1]));
    expect(round.status.value).toBe(texts.mistake);
    expect(round.written!.value).toBe(true);
    tap(round, ...middleOf(UPRIGHT.panelButtons[0]));
    expect(written(round)).toBe('.'.repeat(25));
    expect(round.written!.value).toBe(false);
  });

  it('goes away as soon as the player plays', () => {
    const round = openGrid(module);
    tap(round, ...middleOf(UPRIGHT.buttons[1]));
    tap(round, ...at(12));
    expect(sheetOf(round).hint).toBeNull();
    expect(written(round)[12]).toBe('1');
  });
});

describe('what stays on the device', () => {
  let time = 0;
  const kept = new Map<string, string>();
  const real: Partial<GameContext> = { sound: () => {} };
  beforeEach(() => {
    kept.clear();
    time = new Date(2026, 11, 23, 14).getTime();
    setClock(() => new Date(time));
    vi.stubGlobal('window', { localStorage: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) } });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    setClock(() => new Date());
  });
  const open = (options: Record<string, string> = {}) => openGrid(module, options, real);

  it('opens the grid left in the middle as it was, and the same one empty when it is started again', () => {
    const round = open();
    tap(round, ...at(7));
    round.dispose();
    time += 60_000;
    const back = open();
    expect(written(back)).toBe('.......1.................');
    back.dispose();
    // "Recommencer": the next round comes in the same moment.
    expect(written(open())).toBe('.'.repeat(25));
  });

  it('plays three small pictures in a round, goes to the next grid once one is done, and counts the surprises', () => {
    const count = (grid: number) => `${grid}/${PATH.facile.length}`;
    let done = 0;
    for (let i = 0; i < 2; i++) {
      const round = open();
      for (let picture = 0; picture < 3; picture++) {
        expect(round.outcome.value).toBeNull();
        expect(round.chapter!.value.count).toBe(count(++done));
        expect(written(round)).toBe('.'.repeat(25));
        followHints(round);
      }
      expect(round.outcome.value?.result).toBe('won');
      // The fifth picture brings the first one: the end of the round tells it, one picture later.
      expect(round.outcome.value!.message.includes(spec.texts.gifts[0])).toBe(i === 1);
      round.dispose();
    }
    const next = open();
    expect(sheetOf(next).gifts).toBe(1);
    expect(next.chapter!.value.count).toBe(count(7));
    expect(JSON.parse(kept.get('stp-games.tableau-cache')!)).toMatchObject({ version: 1, path: { facile: '111111' } });
  });

  /** Taps a stone of the path, or of the days. */
  const choose = (round: GameInstance, index: number) => {
    tap(round, ...middleOf(UPRIGHT.buttons[2]));
    tap(round, ...middleOf(stoneRect(index)));
  };

  it('has three small pictures from the stone that is chosen on the way', () => {
    const round = open();
    followHints(round);
    expect(round.chapter!.value.count).toBe(`2/${PATH.facile.length}`);
    choose(round, 2);
    for (const grid of [3, 4, 5]) {
      expect(round.outcome.value).toBeNull();
      expect(round.chapter!.value.count).toBe(`${grid}/${PATH.facile.length}`);
      followHints(round);
    }
    expect(round.outcome.value?.result).toBe('won');
  });

  it('ends with the picture of another day, when one is chosen', () => {
    const round = open({ partie: 'jour' });
    choose(round, 1);
    followHints(round);
    expect(round.outcome.value?.result).toBe('won');
  });

  it('has one large picture, or that of the day, in a round', () => {
    for (const [option, value] of [['niveau', 'moyen'], ['partie', 'jour']]) {
      const round = open({ [option]: value });
      followHints(round);
      expect(round.outcome.value?.result).toBe('won');
      round.dispose();
    }
  });

  it('gives the keys a cell to begin with in each picture of the round', () => {
    const round = open();
    // The house, but for the top of its roof.
    const all = read(PATH.facile[0], 0).solution;
    (round as unknown as { write(values: readonly number[]): void }).write(all.map((value, cell) => (value && cell !== 2 ? 1 : -1)));
    press(round, 'right');
    press(round, 'right');
    press(round, 'primary');
    advance(round, 5);
    expect(round.chapter!.value.count).toBe(`2/${PATH.facile.length}`);
    press(round, 'primary');
    expect(sheetOf(round).cursor).toBe(0);
    expect(written(round)[0]).toBe('1');
  });

  it('tells the keys which stone they are on', () => {
    const round = open();
    followHints(round);
    const said = (...actions: Parameters<typeof press>[1][]) => {
      for (const action of actions) press(round, action);
      return round.status.value;
    };
    for (let i = 0; i < 6; i++) press(round, 'down');
    expect(said('right', 'right')).toBe('Chemin');
    expect(said('primary')).toBe('Chemin facile. Encore 4 grilles avant la prochaine surprise. Grille 2, à faire, sur la table.');
    expect(said('left')).toBe('Grille 1, finie.');
    expect(said('right', 'right', 'right', 'right')).toBe('Grille 5, fermée.');
    for (let i = 0; i < 9; i++) press(round, 'down');
    expect(round.status.value).toBe('Fermer');
  });

  it('opens three grids ahead on the path, and no more', () => {
    const round = open();
    const stone = (index: number) => {
      tap(round, ...middleOf(UPRIGHT.buttons[2]));
      tap(round, ...middleOf(stoneRect(index)));
    };
    stone(2);
    expect(round.chapter!.value.count).toBe(`3/${PATH.facile.length}`);
    stone(3);
    expect(round.status.value).toBe(texts.closed);
    tap(round, ...middleOf(CLOSE));
    expect(round.chapter!.value.count).toBe(`3/${PATH.facile.length}`);
  });

  it('has a grid for each day, the same all day long, and those of the week before', () => {
    const gridOf = (round: GameInstance) => (round as unknown as { puzzle: { solution: number[] } }).puzzle.solution.join('');
    const today = gridOf(open({ partie: 'jour' }));
    expect(gridOf(open({ partie: 'jour' }))).toBe(today);
    const days = new Set<string>();
    for (let day = 0; day < spec.days!.facile.length; day++) {
      days.add(gridOf(open({ partie: 'jour' })));
      time += 86_400_000;
    }
    expect(days.size).toBe(spec.days!.facile.length);
    const round = open({ partie: 'jour' });
    tap(round, ...middleOf(UPRIGHT.buttons[2]));
    const r = createRecordingRenderer(VIEW);
    round.render(r);
    expect(r.texts()).toContain(texts.daysName);
    expect(r.texts().filter((text) => /^\d\d\/\d\d$/.test(text))).toHaveLength(7);
  });

  it('writes nothing for a tutorial, for a picture and for a damaged storage', () => {
    module.create({ ...createTestContext({ meta: module.meta }), ...real, did: () => {}, prepared: undefined });
    openGrid(module);
    expect(kept.size).toBe(0);
    kept.set('stp-games.tableau-cache', '{"version":1,"path":{"facile":"1x2"},"left":3}');
    expect(open().chapter!.value.count).toBe(`2/${PATH.facile.length}`);
    kept.set('stp-games.tableau-cache', 'broken');
    expect(open().chapter!.value.count).toBe(`1/${PATH.facile.length}`);
    vi.stubGlobal('window', { get localStorage() { throw new Error('No storage'); } });
    followHints(open());
  });
});

describe('a screen held flat', () => {
  it('puts the brushes at the left, the buttons at the right, and a finger finds the same cell', () => {
    const over = { left: 100, right: 180 };
    for (const width of [618, 744, 830]) {
      const shape = { width, height: VIEW.height, wide: true, over };
      const layout = layoutFor(shape);
      const round = openGrid(module);
      round.fit!(shape);
      const outline = round.field!();
      const [left, right] = [outline[0], outline[2]];
      for (const count of [2, 5, 7]) for (const box of layout.brushes(count)) {
        expect(box.x + box.width).toBeLessThan(left);
        expect(box.y).toBeGreaterThan(over.left);
      }
      for (const box of layout.buttons) {
        expect(box.x).toBeGreaterThan(right);
        expect(box.y).toBeGreaterThan(over.right);
      }
      const { x, y, width: side } = cellRect(board, 7);
      const { left: sheetLeft, top, zoom } = layout.sheet;
      tap(round, sheetLeft + (x + side / 2) * zoom, top + (y + side / 2) * zoom);
      expect(written(round)).toBe('.......1.................');
      expect(followHints(round, layout)).toBeLessThan(100);
      expect(round.outcome.value?.result).toBe('won');
    }
  });
});

it('reads the same picture from both sides', () => {
  const [one, other] = [read('l0', 0), read('l0', 1)];
  expect(other.solution).not.toEqual(one.solution);
  expect(other.clues[0]).toEqual([...one.clues[0]].reverse());
});

describe('the gap between numbers', () => {
  const sum = (clue: readonly number[]) => clue.reduce((total, n) => total + n, 0);
  const clueAt = (pic: ReturnType<typeof read>, cell: number) => {
    const row = Math.floor(cell / pic.columns);
    const col = pic.rows + (cell % pic.columns);
    return pic.clues[row].length >= 2 ? pic.clues[row] : pic.clues[col];
  };
  const smallWithPair = () => {
    for (const name of PATH.facile) {
      const pic = read(name, 0);
      const part = pic.clues.findIndex((clue) => clue.length === 2);
      if (part < 0) continue;
      const cell = pic.lines[part].find((i) => sum(pic.clues[Math.floor(i / pic.columns)]) > 1 && sum(pic.clues[pic.rows + (i % pic.columns)]) > 1);
      if (cell !== undefined) return { name, pic, part, cell };
    }
    throw new Error('No 5x5 picture with a safe 2-number clue cell');
  };

  it('says the real numbers in French and English within 60 characters, and stays general for three or more', () => {
    expect(fr.gap([5, 1])).toBe('5, un vide au moins, puis 1.');
    expect(en.gap([5, 1])).toBe('5, at least one gap, then 1.');
    expect(fr.gap([2, 1, 2])).toBe(fr.gap([1, 1, 1]));
    expect(en.gap([2, 1, 2])).toBe(en.gap([1, 1, 1]));
    for (const clue of [[5, 1], [8, 1], [2, 1, 2], [3, 2, 1, 1]]) {
      expect(fr.gap(clue).length).toBeLessThanOrEqual(60);
      expect(en.gap(clue).length).toBeLessThanOrEqual(60);
    }
  });

  it('keeps the first message, explains once on touch, and does not repeat the same clue', () => {
    const { name, pic, cell } = smallWithPair();
    const round = openGrid(module, {}, { prepared: name });
    expect(round.status.value).toBe(fr.start[0]);
    const tip = fr.gap(clueAt(pic, cell));
    tap(round, ...at(cell));
    expect(round.status.value).toBe(tip);
    expect(round.written!.value).toBe(false);
    tap(round, ...at(cell));
    expect(round.status.value).not.toBe(tip);
  });

  it('does not explain a line that is already finished', () => {
    const { name, pic, part } = smallWithPair();
    const prefilled = pic.solution.map((v, i) => (pic.lines[part].includes(i) && v === 1 ? '1' : '.')).join('');
    const cell = pic.lines[part].find((i) => {
      const other = part < pic.rows ? pic.rows + (i % pic.columns) : Math.floor(i / pic.columns);
      return pic.clues[other].length < 2 && sum(pic.clues[other]) > 1;
    });
    if (cell === undefined) return;
    const round = openGrid(module, {}, { prepared: `${name}|${prefilled}` });
    tap(round, ...at(cell));
    expect(round.status.value).not.toBe(fr.gap(pic.clues[part]));
  });

  it('explains once on the board when the keys aim at an unfinished multi-number clue, without replacing status', () => {
    const { name, pic } = smallWithPair();
    const round = openGrid(module, {}, { prepared: name });
    const actions: Parameters<typeof press>[1][] = [
      'right', 'right', 'right', 'right',
      'down', 'left', 'left', 'left', 'left',
      'down', 'right', 'right', 'right', 'right',
      'down', 'left', 'left', 'left', 'left',
      'down', 'right', 'right', 'right', 'right',
    ];
    let firstCell = -1;
    let firstTip = '';
    for (const action of actions) {
      press(round, action);
      const cursor = sheetOf(round).cursor;
      const row = Math.floor(cursor / pic.columns);
      const col = pic.rows + (cursor % pic.columns);
      if (pic.clues[row].length < 2 && pic.clues[col].length < 2) continue;
      firstCell = cursor;
      firstTip = fr.gap(clueAt(pic, cursor));
      expect(round.written!.value).toBe(true);
      expect(round.status.value).toBe(fr.cell(-1, row + 1, pic.clues[row], col - pic.rows + 1, pic.clues[col]));
      expect(round.hint!.value).toBe(firstTip);
      break;
    }
    expect(firstCell).toBeGreaterThanOrEqual(0);
    // Moving back onto the same cell does not repeat the same clue.
    const row = Math.floor(firstCell / pic.columns);
    const col = firstCell % pic.columns;
    const away: Parameters<typeof press>[1] = col > 0 ? 'left' : 'right';
    const back: Parameters<typeof press>[1] = col > 0 ? 'right' : 'left';
    press(round, away);
    press(round, back);
    expect(round.hint!.value).not.toBe(firstTip);
    expect(row).toBeGreaterThanOrEqual(0);
  });

  it('never hides a mistake, an open hint, or the end of the picture', () => {
    const { name, pic, part, cell } = smallWithPair();
    // Mistake: filling a 2-number line with tiles always breaks it.
    const broken = pic.solution.map((_, i) => (pic.lines[part].includes(i) ? '1' : '.')).join('');
    const withFault = openGrid(module, {}, { prepared: `${name}|${broken}` });
    const faultText = part < pic.rows ? fr.badRow : fr.badColumn;
    pointer(withFault, 'down', cell);
    expect(withFault.status.value).not.toBe(fr.gap(clueAt(pic, cell)));
    expect(withFault.status.value === faultText || withFault.status.value === fr.start[0]).toBe(true);
    // Open hint panel.
    const withHint = openGrid(module, {}, { prepared: name });
    tap(withHint, ...middleOf(UPRIGHT.buttons[1]));
    const hintStatus = withHint.status.value;
    pointer(withHint, 'down', cell);
    expect(withHint.status.value).toBe(hintStatus);
    // Last cell of the picture (winning move).
    const last = pic.lines[part].find((i) => pic.solution[i] === 1)!;
    const nearly = pic.solution.map((v, i) => (v === 1 && i !== last ? '1' : '.')).join('');
    const winning = openGrid(module, {}, { prepared: `${name}|${nearly}` });
    tap(winning, ...at(last));
    expect(winning.status.value).toBe(fr.won(spec.name!(pic)));
  });
});
