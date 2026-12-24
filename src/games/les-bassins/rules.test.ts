import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, press, tap } from '../../core/testing';
import { testFamily } from '../../grids/family';
import type { Sheet } from '../../grids/game';
import { cellRect, clearOf, layoutFor, UPRIGHT, VIEW } from '../../grids/layout';
import { LEVELS, masksOf } from '../../grids/logic';
import { createSolidView } from '../../grids/solid';
import { middleOf, openGrid } from '../../grids/testing';
import { placeWide } from '../../shell/placeBoard';
import module, { game } from './index';
import { DAYS, PATH } from './ponds';
import { DRY, faultIn, isRight, type Ponds, readPonds, RULES, WATER } from './rules';
import { en, fr } from './texts';
import { boardFor, drawFlat, drawNumber, type Told, toldOf } from './view';
import { solid } from './view3d';

/** On the left a basin of three layers, then one of two, and so on: see the lesson in index.ts. */
const LESSON = 'abbbcabbccadddceeddceeeee:32121';
const lesson = readPonds(LESSON);
const written = (text: string) => [...text].map((sign) => (sign === '.' ? -1 : Number(sign)));
const EMPTY = '.'.repeat(25);

describe('a garden', () => {
  it('fills its basins from the bottom, by whole layers', () => {
    expect(lesson.solution.join('')).toBe('1111011100111100011111111');
    expect(lesson.clues).toEqual([4, 3, 4, 3, 5, 4, 4, 5, 4, 2]);
    expect(lesson.layer[1]).toEqual([1, 2, 3]);
    expect(lesson.under[7]).toEqual([6, 7]);
    expect(lesson.above[7]).toEqual([1, 2, 3, 6, 7]);
  });

  it('is the same one seen in a mirror', () => {
    const [plain, mirrored] = [readPonds(PATH.moyen[0]), readPonds(PATH.moyen[0], true)];
    const { rows } = plain;
    expect(mirrored.clues.slice(0, rows)).toEqual(plain.clues.slice(0, rows));
    expect(mirrored.clues.slice(rows)).toEqual(plain.clues.slice(rows).reverse());
  });

  it('has level water in every basin, and one basin never stands on two feet', () => {
    for (const level of LEVELS) for (const text of [...PATH[level], ...DAYS[level]]) {
      const ponds = readPonds(text);
      ponds.solution.forEach((value, at) => {
        if (value === WATER) expect(ponds.under[at].every((one) => ponds.solution[one] === WATER), text).toBe(true);
        // Water in a layer has a way to all that is under it.
        const reached = new Set([at]);
        for (const one of reached) for (const next of [one - 1, one + 1, one - ponds.columns, one + ponds.columns]) {
          const beside = Math.abs((next % ponds.columns) - (one % ponds.columns)) <= 1;
          if (beside && ponds.under[at].includes(next)) reached.add(next);
        }
        expect(reached.size, text).toBe(ponds.under[at].length);
      });
      ponds.clues.forEach((_, part) => expect(isRight(ponds, ponds.solution, part)).toBe(true));
    }
  });

  it('says what cannot stay so: too much water, or too many dry cells', () => {
    expect(faultIn(lesson, written(EMPTY))).toBeNull();
    expect(faultIn(lesson, written(`11111${'.'.repeat(20)}`))).toEqual({ parts: [0], text: fr.bad.row });
    expect(faultIn(lesson, written(`00...${'.'.repeat(20)}`))).toEqual({ parts: [0], cells: [0, 1], text: fr.bad.dryRow });
    expect(faultIn(lesson, written('....0....0....0..........'))).toBeNull();
    expect(faultIn(lesson, written('....0....0....0....0.....'))).toEqual({ parts: [9], cells: [4, 9, 14, 19], text: fr.bad.dryColumn });
  });

  it('marks every line that is over its number, with the words of the first one, and no line that is only not full yet', () => {
    // The first garden of the easy path, with its first three rows full: 3, 3 and 3 are asked there, then 0 and 1 in the first two columns.
    const first = readPonds(PATH.facile[0]);
    expect(first.clues).toEqual([3, 3, 3, 3, 2, 0, 1, 5, 4, 4]);
    const three = written('1'.repeat(15) + '.'.repeat(10));
    expect(faultIn(first, three)).toEqual({ parts: [0, 1, 2, 5, 6], text: fr.bad.row });
    const sheet = { right: new Float32Array(10).fill(-1), wrong: faultIn(first, three), hint: null } as unknown as Sheet<Ponds>;
    expect(first.clues.map((_, part) => toldOf(sheet, part) === 'wrong')).toEqual([true, true, true, false, false, true, true, false, false, false]);
    // Water in a row, then dry cells in another one, that a full column crosses: the marks of all three.
    expect(faultIn(lesson, written(`11111${'.'.repeat(5)}0${'0'.repeat(4)}${'.'.repeat(10)}`))).toMatchObject({ parts: [0, 2, 7], cells: [10, 11, 12, 13, 14], text: fr.bad.row });
    for (const level of LEVELS) for (const text of [...PATH[level], ...DAYS[level]]) {
      const ponds = readPonds(text);
      expect(faultIn(ponds, ponds.solution), text).toBeNull();
      // On the way there: some cells are known, the others are empty.
      for (const step of [2, 3, 5]) expect(faultIn(ponds, ponds.solution.map((value, at) => (at % step === 0 ? value : -1))), text).toBeNull();
    }
  });
});

describe('the deductions', () => {
  /** Two basins, one above the other or side by side, in a garden of 3 x 3. */
  const find = (name: string, text: string, values = '.........') => {
    const ponds = readPonds(text);
    return RULES.find((rule) => rule.name === name)!.find(ponds, masksOf(ponds, 2, written(values)));
  };
  it('leave dry what a line does not ask, and say it in other words for a zero', () => {
    expect(find('full', 'aabaabccc:001')).toMatchObject({ parts: [1], text: fr.why.none.row });
    expect(find('full', 'aabaabccc:011', '...1.....')?.text).not.toBe(fr.why.none.row);
  });
  it('fill a line that needs all its cells, with what is under them', () => {
    expect(find('rest', 'aabaabccc:221')).toMatchObject({ text: fr.why.rest.column });
  });
  it('see a layer that is too large for its row', () => {
    expect(find('big', 'aabaabccc:021')).toMatchObject({ parts: [1], text: fr.why.big(2, 1), cells: [0, 1, 3, 4].map((at) => ({ at, mask: 1 })) });
  });
  it('see a layer without which the row stays short', () => {
    expect(find('needed', 'aabaabccc:201')).toMatchObject({ text: fr.why.needed });
  });
});

const sheetOf = (round: GameInstance) => (round as unknown as { sheet: { values: Int8Array; finish: number } }).sheet;
const shown = (round: GameInstance) => [...sheetOf(round).values].map((value) => (value < 0 ? '.' : value)).join('');
const board = boardFor(lesson);
const at = (cell: number) => middleOf(cellRect(board, cell));
const pointer = (round: GameInstance, phase: 'down' | 'move' | 'up' | 'cancel', cell: number, down = 0) => {
  const [x, y] = at(cell);
  round.input({ type: 'pointer', phase, x, y: y + down });
};
const open = (values = '') => openGrid(module, {}, { prepared: values ? `${LESSON}|${values}` : LESSON });

describe('the finger', () => {
  it('brings the water up to a cell, and takes it away from there', () => {
    const round = open();
    tap(round, ...at(5));
    expect(shown(round)).toBe('.....1....1..............');
    tap(round, ...at(10));
    expect(shown(round)).toBe(EMPTY);
  });

  it('is followed by the water, up and down, in the basin where it began', () => {
    const round = open();
    pointer(round, 'down', 10);
    pointer(round, 'move', 0);
    expect(shown(round)).toBe('1....1....1..............');
    // Over another basin, at the same height.
    pointer(round, 'move', 7);
    pointer(round, 'up', 7);
    expect(shown(round)).toBe('.....1....1..............');
    tap(round, ...middleOf(UPRIGHT.buttons[0]));
    expect(shown(round)).toBe(EMPTY);
  });

  it('empties a basin on the last row when it slides out below it', () => {
    const round = open('....................11111');
    pointer(round, 'down', 22);
    pointer(round, 'move', 22, board.pitch * 0.8);
    pointer(round, 'up', 22, board.pitch * 0.8);
    expect(shown(round)).toBe(EMPTY);
  });

  it('notes dry layers from the top, with a long press or with the other brush', () => {
    const round = open();
    pointer(round, 'down', 5);
    advance(round, 0.6);
    pointer(round, 'up', 5);
    expect(shown(round)).toBe('0....0...................');
    tap(round, ...middleOf(UPRIGHT.brushes(2)[1]));
    tap(round, ...at(7));
    expect(shown(round)).toBe('00000000.................'.replace('00000000', '0000.000'));
    // Water comes over a note, and only as high as it is asked.
    tap(round, ...middleOf(UPRIGHT.brushes(2)[0]));
    tap(round, ...at(5));
    expect(shown(round)).toBe('0000.100..1..............');
  });

  it('leaves nothing of a slide that was given up', () => {
    const round = open();
    pointer(round, 'down', 10);
    pointer(round, 'move', 0);
    pointer(round, 'cancel', 0);
    expect(shown(round)).toBe(EMPTY);
  });
});

it('is played with the keys alone, which are told the basin, the layer and what the lines ask', () => {
  const round = open('.111.111..1111...11111111');
  press(round, 'down');
  expect(round.status.value).toBe('Eau. Bassin 1, étage de 1 case. Rangée 2 : 3 sur 3. Colonne 1 : 3 sur 4.');
  expect(round.written!.value).toBe(true);
  press(round, 'right');
  expect(round.status.value).toBe('Eau. Bassin 2, étage de 2 cases. Rangée 2 : 3 sur 3. Colonne 2 : 4 sur 4.');
  press(round, 'left');
  press(round, 'up');
  expect(round.status.value).toBe('Vide. Bassin 1, étage de 1 case. Rangée 1 : 3 sur 4. Colonne 1 : 3 sur 4.');
  press(round, 'primary');
  expect(sheetOf(round).finish).toBeGreaterThanOrEqual(0);
  advance(round, 4);
  expect(round.outcome.value).toMatchObject({ result: 'won', message: fr.won() });
});

it('gets through its tutorial with the keys alone', () => {
  const did: string[] = [];
  const round = openGrid(module, {}, { prepared: LESSON, did: (action) => void did.push(action) });
  press(round, 'primary');
  expect(did).toEqual(['paint', 'place']);
  press(round, 'right');
  press(round, 'primary');
  expect(did.at(-1)).toBe('place');
  // The water that the lesson asks for is right each time.
  expect(shown(round)).toBe('1111.111..1..............');
  expect(faultIn(lesson, sheetOf(round).values)).toBeNull();
});

it('agrees with what it counts', () => {
  expect(fr.why.big(2, 1)).toBe('Cet étage prend 2 cases, et la rangée n’en veut plus qu’une seule : il est à sec.');
  expect(fr.why.most(1)).toBe('Cette colonne ne veut plus qu’une seule case : ce bassin ne monte pas plus haut.');
  expect(fr.why.most(2)).toBe('Cette colonne ne veut plus que 2 cases : ce bassin ne monte pas plus haut.');
  expect(en.why.most(1)).toBe('This column wants only 1 more cell: this pond goes no higher.');
  expect(en.why.most(3)).toBe('This column wants only 3 more cells: this pond goes no higher.');
  expect(en.cell(1, 2, 1, [1, 3], [0, 2], [1, 4])).toBe('Water. Pond 2, layer of 1 cell. Row 1: 1 of 3. Column 4: 0 of 2.');
  expect(fr.cell(DRY, 1, 3, [0, 0], [2, 2], [5, 1])).toBe('Noté à sec. Bassin 1, étage de 3 cases. Rangée 5 : 0 sur 0. Colonne 1 : 2 sur 2.');
});

it('tells a number that is right or wrong by a mark too, not by its colour alone', () => {
  const strokes = (told: Told) => {
    const r = createRecordingRenderer(VIEW);
    drawNumber(r, told, 2, 50, 50, 14);
    return r.calls.filter(({ method }) => method === 'line').map(({ args }) => args.slice(0, 4).join());
  };
  expect([strokes(null), strokes('right'), strokes('wrong')].map(({ length }) => length)).toEqual([0, 2, 2]);
  expect(strokes('wrong')).not.toEqual(strokes('right'));
});

it('writes its numbers at 12 px, clear of the squares of the edge, of each other and of the screen', () => {
  const upright = [336, 296].map((across) => ({ layout: UPRIGHT, scale: across / VIEW.width, shape: null, said: 0, name: `${across} px` }));
  const flat = [[568, 320], [740, 360], [844, 390], [1280, 800]].map(([width, height]) => {
    const { shape, scale } = placeWide({ width: width - 24, height: height - 24 }, VIEW.height, { width: 100, height: 228 }, true);
    return { layout: layoutFor(shape, fr.brushes, 2), shape, said: Math.max(240, Math.min(296, (width - 24) * 0.24)), scale, name: `${width} x ${height}` };
  });
  for (const level of LEVELS) {
    const ponds = readPonds(PATH[level][0]);
    const { columns, rows } = ponds;
    const own = boardFor(ponds);
    const cells = columns * rows;
    const sheet = {
      board: own, puzzle: ponds, values: new Int8Array(cells).fill(-1), before: new Int8Array(cells).fill(-1), without: new Uint16Array(cells), since: new Float32Array(cells).fill(9),
      right: new Float32Array(2 * columns).fill(-1), finish: -1, time: 0, wrong: null, hint: null, cursor: -1,
    } as unknown as Sheet<Ponds>;
    for (const { layout: plain, shape, said, scale, name } of [...upright, ...flat]) for (const side of ['front', '2d']) {
      const layout = shape ? clearOf(plain, shape, own) : plain;
      const view = createSolidView(solid, own);
      view.fit(layout);
      if (side === '2d') view.camera.show('2d', true);
      for (let i = 0; i < 100; i++) view.camera.update(0.05, false);
      const r = createRecordingRenderer({ width: layout.width, height: layout.height });
      if (side === '2d') drawFlat(r, sheet);
      else view.drawOver(r, sheet);
      const zoom = side === '2d' ? layout.sheet.zoom : 1;
      const [left, top] = side === '2d' ? [layout.sheet.left, layout.sheet.top] : [0, 0];
      const label = `${level}, ${name}, ${side}`;
      const texts = r.calls.flatMap(({ method, args }) => (method === 'text' ? [args.slice(0, 4) as [string, number, number, number]] : []));
      expect(texts, label).toHaveLength(rows + columns);
      // The dark rim of each plate: the first of its circles.
      const plates = r.calls.flatMap(({ method, args }, i) => (method === 'text' ? [r.calls.slice(0, i).findLast((call) => call.method === 'circle' && Math.abs((call.args[0] as number) - (args[1] as number)) < 0.01)!] : []))
        .map(({ args: [x, y] }, i) => {
          const reach = Math.max(...r.calls.filter(({ method, args }) => method === 'circle' && args[0] === x && args[1] === y).map(({ args }) => args[2] as number));
          return { x: left + (x as number) * zoom, y: top + (y as number) * zoom, reach: reach * zoom, size: texts[i][3] * zoom };
        });
      for (const { x, y, reach, size } of plates) {
        expect(size * scale, label).toBeGreaterThanOrEqual(11.99);
        expect(x - reach, label).toBeGreaterThanOrEqual(0);
        // The message of the page, 50 px high, is beside the first rows on a screen held flat, from 740 px wide on.
        if (said > 0 && shape!.width * scale > 700 && y * scale < 170 && y * scale + reach * scale > 116) expect((x - reach) * scale, label).toBeGreaterThan(said);
        if (!layout.wide) expect(y - reach, label).toBeGreaterThanOrEqual(-6);
      }
      plates.forEach((a, i) => plates.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y), label).toBeGreaterThan(a.reach + b.reach)));
      // Two pixels of ground between a plate and the first square of its line.
      for (let part = 0; part < rows + columns; part++) {
        const rect = view.seenRect(cellRect(own, part < rows ? part * columns : part - rows));
        const { x, y, reach } = plates[part];
        const free = part < rows ? rect.x - (x + reach) : rect.y - (y + reach);
        expect(free * scale, `${label}, number ${part}`).toBeGreaterThan(2);
      }
    }
  }
});

testFamily(game, module, {
  hints: [fr, en].flatMap(({ why }) => [
    ...[why.none, why.full, why.rest, why.flood, why.drought].flatMap(({ row, column }) => [row, column]),
    why.big(2, 1), why.big(5, 4), why.needed, why.least, why.most(1), why.most(4), why.sums(4),
  ]),
});
