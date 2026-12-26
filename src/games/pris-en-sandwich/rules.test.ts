import { describe, expect, it } from 'vitest';
import { NODES_PER_STEP, replay } from '../../boards/game';
import { createBoardGame as makeGame } from '../../boards/module';
import { Thinker } from '../../boards/search';
import { faultsOf } from '../../boards/testing';
import { texts as common } from '../../boards/texts';
import type { LevelName } from '../../boards/types';
import { createRandom, randomInt } from '../../core/random';
import { checkTutorial, createRecordingRenderer, createTestContext, frenchFaults, freshObjects } from '../../core/testing';
import { DAY, shade, toLinear } from '../../gl3d/moods';
import type { Color } from '../../gl/types';
import { board } from './index';
import { isCentre, QUIET_LIMIT, QUIET_MARGIN, Sandwich, SIZE } from './rules';
import { en, fr, texts } from './texts';
import { ALABASTER, OBSIDIAN, SLATE, SLATE_ALT, TRAVERTINE, TRAVERTINE_ALT, drawFlat, drawFlatPiece } from './view';
import { EVENING_YARD, courtyardGround } from './view3d';

function custom(obsidian: readonly number[], alabaster: readonly number[], turn: 0 | 1 = 0): Sandwich {
  const position = new Sandwich();
  position.board.fill(0);
  for (const cell of obsidian) position.board[cell] = 1;
  for (const cell of alabaster) position.board[cell] = 2;
  position.count[0] = obsidian.length;
  position.count[1] = alabaster.length;
  position.turn = turn;
  return position;
}

const linearLum = (c: Color): number => 0.2126 * toLinear(c[0]) + 0.7152 * toLinear(c[1]) + 0.0722 * toLinear(c[2]);
const contrast = (a: Color, b: Color): number => {
  const la = linearLum(a);
  const lb = linearLum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

describe('rules', () => {
  it('starts with 10 stones per side on rows 0 and 7 with sentries', () => {
    const position = new Sandwich();
    expect(position.count).toEqual([10, 10]);
    expect(position.board[42]).toBe(1);
    expect(position.board[45]).toBe(1);
    expect(position.board[18]).toBe(2);
    expect(position.board[21]).toBe(2);
    expect(position.end()).toBeNull();
  });

  it('allows only unobstructed orthogonal rook slides', () => {
    const position = custom([27], [19, 28, 36]);
    const targets = position.moves().map((m) => m & 63).sort((a, b) => a - b);
    // North stopped before 19; east stopped before 28; west (24..26) and south (35..59) are open.
    expect(targets).toEqual([24, 25, 26, 35, 43, 51, 59]);
  });

  it('executes the hand-verified 2-axis 4-stone simultaneous sandwich capture', () => {
    const position = custom([24, 29, 3, 43], [25, 26, 11, 19, 60, 61, 62, 63]);
    const move = (43 << 6) | 27;
    expect(position.captureCount(move)).toBe(4);
    position.play(move);
    expect(position.count).toEqual([4, 4]);
    expect(position.board[25]).toBe(0);
    expect(position.board[26]).toBe(0);
    expect(position.board[11]).toBe(0);
    expect(position.board[19]).toBe(0);
    position.undo();
    expect(position.count).toEqual([4, 8]);
    expect(position.board[25]).toBe(2);
    expect(position.board[19]).toBe(2);
  });

  it('captures along the three directions open to a move from below, never through the square just left', () => {
    const position = custom([3, 24, 30, 59, 43], [11, 19, 25, 26, 28, 29, 35, 51]);
    const move = (43 << 6) | 27;
    expect(position.captureCount(move)).toBe(6);
  });

  it('clamps enemy stones in all four corners from either adjacent square', () => {
    const cases: [corner: number, anchor: number, from: number, to: number][] = [
      [0, 8, 9, 1],
      [0, 1, 16, 8],
      [7, 15, 14, 6],
      [7, 6, 23, 15],
      [56, 48, 49, 57],
      [56, 57, 40, 48],
      [63, 55, 54, 62],
      [63, 62, 47, 55],
    ];
    for (const [corner, anchor, from, to] of cases) {
      const position = custom([anchor, from], [corner, 27, 28, 35, 36]);
      const move = (from << 6) | to;
      expect(position.isCornerCapture(move)).toBe(true);
      position.play(move);
      expect(position.board[corner]).toBe(0);
      expect(position.count[1]).toBe(4);
    }
  });

  it('keeps self-inserted stones safe between two enemies and in flanked corners', () => {
    const line = custom([26, 50, 51, 52], [17, 19, 60, 61]);
    const intoLine = (26 << 6) | 18;
    expect(line.isSelfInserted(intoLine)).toBe(true);
    line.play(intoLine);
    expect(line.board[18]).toBe(1);
    expect(line.count).toEqual([4, 4]);

    const corner = custom([16, 50, 51, 52], [1, 8, 60, 61]);
    const intoCorner = (16 << 6) | 0;
    expect(corner.isSelfInserted(intoCorner)).toBe(true);
    corner.play(intoCorner);
    expect(corner.board[0]).toBe(1);
    expect(corner.count).toEqual([4, 4]);
  });

  it('detects captured, blocked, threefold repetition and quiet-ply endings', () => {
    const captured = custom([24, 26, 50, 51], [25, 0, 7, 63]);
    captured.play((26 << 6) | 27);
    expect(captured.end()).toBeNull();
    captured.undo();
    const winPos = custom([24, 34, 50, 51], [25, 0, 7, 63]);
    winPos.play((34 << 6) | 26);
    expect(winPos.end()).toEqual({ winner: 0, reason: 'captured' });

    const blocked = custom([1, 8, 9, 50], [0, 56, 57, 48]);
    blocked.board[0] = 2;
    blocked.board[1] = 1;
    blocked.board[8] = 1;
    blocked.board[9] = 1;
    blocked.board[56] = 1;
    blocked.board[57] = 1;
    blocked.board[48] = 1;
    blocked.board[50] = 0;
    blocked.count[0] = 6;
    blocked.count[1] = 1;
    // Construct a 4-vs-4 position where side 1 has 0 legal moves (all trapped in corners).
    const trapped = custom([1, 8, 6, 15, 48, 57, 55, 62], [0, 7, 56, 63], 1);
    expect(trapped.end()).toEqual({ winner: 0, reason: 'blocked' });

    const rep = new Sandwich();
    for (let i = 0; i < 2; i++) {
      rep.play((42 << 6) | 34);
      rep.play((18 << 6) | 26);
      rep.play((34 << 6) | 42);
      rep.play((26 << 6) | 18);
    }
    expect(rep.end()).toEqual({ winner: null, reason: 'repetition' });

    const quietDraw = new Sandwich();
    for (let i = 0; i < 40; i++) {
      const m = i % 2 === 0 ? ((i >> 1) % 2 === 0 ? (42 << 6) | 34 : (34 << 6) | 42) : ((i >> 1) % 2 === 0 ? (18 << 6) | 10 : (10 << 6) | 18);
      quietDraw.play(m);
      if (quietDraw.end()) break;
    }
    expect(quietDraw.end()).not.toBeNull();
  });

  it('replays tutorial and e2e sequences and passes faultsOf', () => {
    expect(faultsOf(() => new Sandwich(), 20)).toEqual([]);

    const step3 = new Sandwich();
    replay(step3, '42-26 21-19 45-44 19-27 44-28');
    expect(step3.count).toEqual([10, 9]);

    const step4 = new Sandwich();
    replay(step4, '42-26 18-17 45-43 21-19 26-18');
    expect(step4.board[18]).toBe(1);
    expect(step4.count).toEqual([10, 10]);

    const step5 = new Sandwich();
    replay(step5, '56-16 1-9 57-17 9-10 16-8 10-11 17-1');
    expect(step5.board[0]).toBe(0);
    expect(step5.count).toEqual([10, 9]);

    const e2e = new Sandwich();
    replay(e2e, '56-24 0-8 63-31 8-9 24-0 7-15 57-17 15-14 31-7 18-20 0-1');
    expect(e2e.end()).toEqual({ winner: 0, reason: 'captured' });

    const module = makeGame(board);
    expect(checkTutorial(module)).toEqual([]);

    const create = (prepared: string) => module.create(createTestContext({ meta: module.meta, options: { mode: 'duo' }, prepared }));
    expect([create('999').saves!.value, create('999').status.value]).toEqual(['', common.damaged]);
    expect([create('42-26 42-34').saves!.value, create('42-26 42-34').status.value]).toEqual(['42-26', common.earlier]);
  });

  it('keeps >= 3:1 stone contrast against every square tone in 2D, day and evening', () => {
    const squares = [TRAVERTINE, TRAVERTINE_ALT, SLATE, SLATE_ALT];
    const pieces = [OBSIDIAN, ALABASTER];
    for (const sq of squares) {
      for (const pc of pieces) {
        expect(contrast(pc, sq), `2D ${pc} on ${sq}`).toBeGreaterThanOrEqual(3);
        const dayPc = shade(DAY, [0, 1, 0], pc, { material: 'stone' });
        const daySq = shade(DAY, [0, 1, 0], sq, { material: 'stone' });
        expect(contrast(dayPc, daySq), `day ${pc} on ${sq}`).toBeGreaterThanOrEqual(3);
        const evePc = shade(EVENING_YARD, [0, 1, 0], pc, { material: 'stone' });
        const eveSq = shade(EVENING_YARD, [0, 1, 0], sq, { material: 'stone' });
        expect(contrast(evePc, eveSq), `evening ${pc} on ${sq}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('documents threefold draw and forty-move quiet endings consistently in both languages', () => {
    expect(QUIET_LIMIT).toBe(40);
    expect(QUIET_MARGIN).toBe(3);
    const frRules = fr.rules.join(' ');
    const enRules = en.rules.join(' ');
    expect(frRules).toContain('troisième position identique');
    expect(frRules).toContain('quarante coups sans prise');
    expect(frRules).toContain('trois pierres');
    expect(fr.reasons.count).toContain('quarante coups sans prise');
    expect(fr.reasons.quiet).toBe('quarante coups sans prise');
    expect(fr.reasons.count).not.toMatch(/vingt|tour/i);
    expect(fr.reasons.quiet).not.toMatch(/vingt|tour/i);
    expect(enRules).toContain('third identical position');
    expect(enRules).toContain('forty moves without a capture');
    expect(enRules).toContain('three stones');
    expect(en.reasons.count).toContain('forty moves without a capture');
    expect(en.reasons.quiet).toBe('forty moves without a capture');
    expect(en.reasons.count).not.toMatch(/twenty|turn|plies/i);
    expect(en.reasons.quiet).not.toMatch(/twenty|turn|plies/i);
    expect(frenchFaults(fr)).toEqual([]);
  });

  it('says the stone controls the centre only when it arrives in the centre', () => {
    for (const cell of [27, 28, 35, 36]) expect(isCentre(cell)).toBe(true);
    for (const cell of [19, 20, 26, 37, 40, 47]) expect(isCentre(cell)).toBe(false);

    const col3 = custom([43, 56, 57, 58, 59], [0, 1, 2, 3, 4], 0);
    expect(board.why!(col3, (43 << 6) | 35)).toBe(texts.pushes);
    expect(board.why!(col3, (43 << 6) | 27)).toBe(texts.pushes);
    expect(board.why!(col3, (43 << 6) | 19)).toBe(texts.repositions);
    expect(board.why!(col3, (43 << 6) | 40)).toBe(texts.repositions);

    const col4 = custom([44, 56, 57, 58, 59], [0, 1, 2, 3, 4], 0);
    expect(board.why!(col4, (44 << 6) | 36)).toBe(texts.pushes);
    expect(board.why!(col4, (44 << 6) | 28)).toBe(texts.pushes);
    expect(board.why!(col4, (44 << 6) | 20)).toBe(texts.repositions);
    expect(board.why!(col4, (44 << 6) | 47)).toBe(texts.repositions);

    const sideLeft = custom([24, 56, 57, 58, 59], [0, 1, 2, 3, 4], 0);
    expect(board.why!(sideLeft, (24 << 6) | 26)).toBe(texts.repositions);
    const sideRight = custom([39, 56, 57, 58, 59], [0, 1, 2, 3, 4], 0);
    expect(board.why!(sideRight, (39 << 6) | 37)).toBe(texts.repositions);
  });

  it('allocates nothing in 2D draw callbacks', () => {
    const r = createRecordingRenderer({ width: 360, height: 460 });
    const layout = { x: 20, y: 70, cell: 40 };
    expect(freshObjects(r, (ren) => {
      courtyardGround.drawFlat(ren, layout, Infinity);
      drawFlat(ren, layout);
      drawFlatPiece(ren, 100, 100, 16, 1);
      drawFlatPiece(ren, 140, 100, 16, 2);
    })).toEqual([]);
    expect(SIZE.columns).toBe(8);
  });
});

function match(high: LevelName, low: LevelName, games: number): number {
  let points = 0;
  for (let i = 0; i < games; i++) {
    const position = new Sandwich();
    const random = createRandom(203 + i);
    const highSide = i % 2;
    while (!position.end()) {
      const level = position.turn === highSide ? high : low;
      const strength = board.levels[level] as { depth: number; nodes: number; spread: number; slip: number };
      const thinker = new Thinker(position, strength, random);
      while (!thinker.run(10_000));
      position.play(thinker.choice);
    }
    const winner = position.end()!.winner;
    points += winner === null ? 0.5 : winner === highSide ? 1 : 0;
  }
  return points;
}

describe('levels', () => {
  it('yields within the step budget at the hard level', () => {
    const random = createRandom(17);
    const position = new Sandwich();
    for (let i = 0; i < 12 && !position.end(); i++) {
      const legal = position.moves();
      position.play(legal[randomInt(random, legal.length)]);
    }
    const strength = board.levels.difficile as { depth: number; nodes: number; spread: number; slip: number };
    const search = new Thinker(position, { ...strength, nodes: 6000 }, random);
    for (let ends = false, before = 0; !ends; before = search.count) {
      ends = search.run(NODES_PER_STEP);
      expect(search.count - before).toBeLessThan(1.25 * NODES_PER_STEP);
    }
  });

  it('ranks levels in order (short proof)', () => {
    expect(match('moyen', 'facile', 10)).toBeGreaterThanOrEqual(6.5);
    expect(match('difficile', 'moyen', 10)).toBeGreaterThanOrEqual(6);
  }, 15_000);

  it.runIf(process.env.WHOLE)('ranks levels over 100 rounds each', () => {
    expect(match('moyen', 'facile', 100)).toBeGreaterThanOrEqual(70);
    expect(match('difficile', 'moyen', 100)).toBeGreaterThanOrEqual(65);
  }, 600_000);
});
