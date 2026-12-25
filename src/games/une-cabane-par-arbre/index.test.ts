import { expect, it } from 'vitest';
import { advance, createRecordingRenderer, press, tap } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { testFamily } from '../../grids/family';
import type { Sheet } from '../../grids/game';
import { cellRect, UPRIGHT, VIEW } from '../../grids/layout';
import { middleOf, openGrid } from '../../grids/testing';
import module, { game } from './index';
import { PATH } from './levels';
import { type Glade, read } from './rules';
import { en, fr } from './texts';

testFamily(game, module, { hints: [fr.mistake, en.mistake, ...fr.left, ...en.left, ...Object.values(fr.why), ...Object.values(en.why)] });

it('leaves trees fixed and lets a child undo a mistake', () => {
  const round = openGrid(module);
  const { sheet } = round as unknown as { sheet: Sheet<Glade> };
  const touch = (i: number) => tap(round, ...middleOf(cellRect(sheet.board, i)));
  touch(3);
  expect(sheet.values[3]).toBe(0);
  touch(4);
  touch(9);
  expect(sheet.wrong?.cells).toEqual([4, 9]);
  expect(sheet.values[9]).toBe(1);
  tap(round, ...middleOf(UPRIGHT.buttons[1]));
  expect(sheet.hint?.text).toBe(fr.mistake);
  expect(sheet.hint?.cells.map(cell => cell.at)).toEqual([9]);
  tap(round, ...middleOf(UPRIGHT.panelButtons[0]));
  tap(round, ...middleOf(UPRIGHT.buttons[0]));
  expect(sheet.wrong).toBeNull();
  expect(sheet.values[9]).toBe(-1);
  tap(round, ...middleOf(UPRIGHT.buttons[1]));
  expect(sheet.hint?.why).toEqual([4]);
  press(round, 'primary');
  expect(sheet.values[4]).toBe(1);
  expect(sheet.values[9]).toBe(-1);
});

it('tells the keyboard where a tree stands and what both lines need', () => {
  const round = openGrid(module);
  for (let i = 0; i < 3; i++) press(round, 'right');
  expect(round.status.value).toBe(fr.cell(true, 0, 1, 0, 1, 4, 0, 0));
});

it('ends by the same moves in both views, with all smoke in place at once under reduced motion', () => {
  const text = PATH.difficile[0];
  const p = read(text);
  const rounds = ['2d', '3d'].map(vue => openGrid(module, { vue, niveau: 'difficile' }, { prepared: text }));
  const scene = createRecordingRenderer3D({ ...VIEW, reducedMotion: true });
  scene.record(rounds[1]);
  const board = game.board(p);
  p.solution.forEach((value, i) => {
    if (!value) return;
    const cell = cellRect(board, i);
    for (const round of rounds) tap(round, ...middleOf(round.target3d?.(cell) ?? cell));
    expect(rounds[0].status.value).toBe(rounds[1].status.value);
  });
  scene.record(rounds[1]);
  expect(scene.shapes('sphere')).toHaveLength(p.trees.length * 3);
  expect(scene.stats().triangles).toBeLessThan(60_000);
  const overlay = createRecordingRenderer({ ...VIEW, reducedMotion: true });
  rounds[1].render(overlay);
  expect(overlay.calls.some(call => call.method === 'clear')).toBe(false);
  for (const round of rounds) {
    advance(round, 4);
    expect(round.outcome.value?.result).toBe('won');
  }
});

function slidingRound() {
  const actions: string[] = [];
  const round = openGrid(module, {}, { did: action => actions.push(action) });
  const { sheet } = round as unknown as { sheet: Sheet<Glade> };
  const center = (at: number) => middleOf(cellRect(sheet.board, at));
  function slide(from: number, to: number) {
    for (const phase of ['down', 'move', 'up'] as const) {
      const [x, y] = center(phase === 'down' ? from : to);
      round.input({ type: 'pointer', phase, x, y });
    }
  }
  return { round, sheet, center, slide, actions };
}

it('keeps the last real move on top of undo after an unchanged slide', () => {
  const { round, sheet, center, slide, actions } = slidingRound();
  tap(round, ...center(4));
  slide(4, 3); // A hut and a tree leave no open square to mark.
  expect(actions).not.toContain('paint');
  tap(round, ...middleOf(UPRIGHT.buttons[0]));
  expect(sheet.values[4]).toBe(-1);
});

it('can cross a tree while marking but cannot start erasing from it', () => {
  const { sheet, slide, actions } = slidingRound();
  slide(2, 4);
  expect([...sheet.values.slice(2, 5)]).toEqual([0, 0, 0]);
  slide(3, 2);
  expect(sheet.values[2]).toBe(0);
  expect(actions.filter(action => action === 'paint')).toHaveLength(1);
});

it('commits no undo step when a slide paints and returns to its start', () => {
  const { round, sheet, center, actions } = slidingRound();
  tap(round, ...center(4));
  const [x4, y4] = center(4);
  const [x9, y9] = center(9);
  round.input({ type: 'pointer', phase: 'down', x: x4, y: y4 });
  round.input({ type: 'pointer', phase: 'move', x: x9, y: y9 });
  expect(sheet.values[9]).toBe(0);
  round.input({ type: 'pointer', phase: 'move', x: x4, y: y4 });
  round.input({ type: 'pointer', phase: 'up', x: x4, y: y4 });
  expect(sheet.values[4]).toBe(1);
  expect(sheet.values[9]).toBe(-1);
  expect(actions).not.toContain('paint');
  tap(round, ...middleOf(UPRIGHT.buttons[0]));
  expect(sheet.values[4]).toBe(-1);
});

it('records a slide after undo and clears it on the next undo', () => {
  const { round, sheet, center, slide, actions } = slidingRound();
  tap(round, ...center(4));
  tap(round, ...middleOf(UPRIGHT.buttons[0]));
  expect(sheet.values[4]).toBe(-1);
  slide(2, 4);
  expect([...sheet.values.slice(2, 5)]).toEqual([0, 0, 0]);
  expect(actions).toContain('paint');
  tap(round, ...middleOf(UPRIGHT.buttons[0]));
  expect([...sheet.values.slice(2, 5)]).toEqual([-1, 0, -1]);
});

it('completes the paint tutorial slide across row 3', () => {
  const { sheet, slide, actions } = slidingRound();
  slide(15, 19);
  expect([...sheet.values.slice(15, 20)]).toEqual([0, 0, 0, 0, 0]);
  expect(actions).toContain('paint');
});

it('frames one square and names the move when no deduction applies', () => {
  for (const [text, expected, value] of [
    ['h../t.t/..h:101:101', fr.left[1], 1],
    ['..h/t.t/h..:101:101', fr.left[0], 0],
  ] as const) {
    const round = openGrid(module, {}, { prepared: `${text}|.0.000.0.` });
    const { sheet } = round as unknown as { sheet: Sheet<Glade> };
    tap(round, ...middleOf(UPRIGHT.buttons[1]));
    expect(sheet.hint).toEqual({ rule: 'left', cells: [{ at: 0, mask: 1 << value }], text: expected });
    expect(round.status.value).toBe(expected);
  }
});

it('draws every position as a finite number in 2D with the engine sheet', () => {
  const round = openGrid(module);
  const r = createRecordingRenderer(VIEW);
  round.render(r);
  expect(r.calls.length).toBeGreaterThan(0);
  for (const call of r.calls) {
    for (const arg of call.args as readonly unknown[]) {
      if (typeof arg === 'number') expect(Number.isFinite(arg), call.method).toBe(true);
      else if (Array.isArray(arg)) {
        for (const item of arg) if (typeof item === 'number') expect(Number.isFinite(item), call.method).toBe(true);
      }
    }
  }
});
