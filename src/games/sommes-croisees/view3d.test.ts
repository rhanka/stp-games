import { describe, expect, it } from 'vitest';
import type { GameShape, Rect } from '../../core/contract';
import { createRecordingRenderer, createTestContext, testTheme } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import module from './index';
import { type ControlId, makeLayout, VIEW, WIDE_HEIGHT } from './layout';
import { decodeSave, encodeSave, generateStage, TUTORIAL_F0 } from './rules';
import { createSceneView3D } from './view3d';

describe('Sommes croisées 3D view', () => {
  it('renders cleanly within draw-call and triangle budgets in day and evening themes', () => {
    for (const dark of [false, true]) {
      const theme = { ...testTheme, dark };
      const game = module.create(createTestContext({ meta: module.meta, options: { vue: '3d', niveau: 'facile' } }));
      const r3 = createRecordingRenderer3D({ ...module.meta.view, theme });
      r3.record(game);
      const stats = r3.stats();
      expect(stats.drawCalls).toBeLessThanOrEqual(40);
      expect(stats.triangles).toBeLessThanOrEqual(52_000);
      const r2 = createRecordingRenderer(module.meta.view);
      game.render({ ...r2, theme });
      expect(r2.texts().length).toBeGreaterThan(0);
      game.dispose();
    }
  });

  it('respects reducedMotion and renders cleanly on wide screens', () => {
    const game = module.create(createTestContext({ meta: module.meta, options: { vue: '3d', niveau: 'moyen' } }));
    game.fit!({ width: 909, height: 504, wide: true, over: { left: 120, right: 80 } });
    const r3 = createRecordingRenderer3D({ width: 909, height: 504, reducedMotion: true });
    r3.record(game);
    expect(r3.stats().drawCalls).toBeLessThanOrEqual(40);
    game.dispose();
  });

  it('uses a top-down orthographic camera matching 2D board bounds on small screens so every row is >= 44 CSS px', () => {
    const flatScale568 = 296 / WIDE_HEIGHT;
    const flatScale236 = 236 / WIDE_HEIGHT;
    const flatScale276 = 276 / WIDE_HEIGHT;
    const screens = [
      { label: '336x260', shape: { width: 336, height: 260, wide: false, over: { left: 0, right: 0 } }, scale: 1 },
      { label: '360x500', shape: { width: 360, height: 500, wide: false, over: { left: 0, right: 0 } }, scale: 1 },
      { label: '568x236', shape: { width: 568, height: 236, wide: true, over: { left: 0, right: 0 } }, scale: 1 },
      { label: '568x236-overlay', shape: { width: 568 / flatScale236, height: WIDE_HEIGHT, wide: true, over: { left: 174 / flatScale236, right: 56 / flatScale236 } }, scale: flatScale236 },
      { label: '740x276', shape: { width: 740, height: 276, wide: true, over: { left: 0, right: 0 } }, scale: 1 },
      { label: '740x276-overlay', shape: { width: 740 / flatScale276, height: WIDE_HEIGHT, wide: true, over: { left: 174 / flatScale276, right: 56 / flatScale276 } }, scale: flatScale276 },
      { label: '336x344', shape: { width: 336, height: 344, wide: false, over: { left: 0, right: 0 } }, scale: 1 },
      { label: '360x640', shape: { width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } }, scale: Math.min(336 / VIEW.width, 504 / VIEW.height) },
      { label: '568x320', shape: { width: 544 / flatScale568, height: WIDE_HEIGHT, wide: true, over: { left: 174 / flatScale568, right: 56 / flatScale568 } }, scale: flatScale568 },
    ] as const;

    for (const { label, shape, scale } of screens) {
      for (const size of [4, 5] as const) {
        const layout = makeLayout(shape, size);
        const view = createSceneView3D();
        view.fit(layout);
        const proj = view.camera.views[0].projection;
        // Orthographic projection keeps far-row and near-row targets the exact same size.
        expect(proj[11], `${label} ${size}x${size}`).toBe(0);
        expect(proj[15], `${label} ${size}x${size}`).toBe(1);

        const out = new Float32Array(layout.size * layout.size * 4);
        view.projectCells(layout.size, out);
        for (let i = 0; i < layout.size * layout.size; i++) {
          const cx = out[i * 4];
          const cy = out[i * 4 + 1];
          const unit = out[i * 4 + 2];
          const rect = layout.cellRects[i];
          expect(out[i * 4 + 3], `${label} cell ${i}`).toBe(1);
          expect(Math.abs(cx - (rect.x + rect.width / 2)), `${label} cx ${i}`).toBeLessThan(0.5);
          expect(Math.abs(cy - (rect.y + rect.height / 2)), `${label} cy ${i}`).toBeLessThan(0.5);
          expect(unit * scale, `${label} ${layout.size}x${layout.size} cell ${i}`).toBeGreaterThanOrEqual(44);
          expect(view.pick(layout.size, cx, cy), `${label} ${layout.size}x${layout.size} pick ${i}`).toBe(i);
        }
      }
    }
  });
});

function tapRect(game: ReturnType<typeof module.create>, rect: Rect): void {
  const x = rect.x + rect.width / 2;
  const y = rect.y + rect.height / 2;
  game.input({ type: 'pointer', phase: 'down', x, y });
  game.input({ type: 'pointer', phase: 'up', x, y });
}

describe('Sommes croisées grid stability on resize and resume', () => {
  const compact: GameShape = { width: 336, height: 260, wide: false, over: { left: 0, right: 0 } };
  const wide: GameShape = { width: 909, height: 504, wide: true, over: { left: 120, right: 80 } };

  it('chooses the initial grid on first fit only', () => {
    const onWide = module.create(createTestContext({ meta: module.meta, options: { vue: '2d', niveau: 'moyen' } }));
    onWide.fit!(wide);
    const wideSave = decodeSave(onWide.saves!.value)!;
    expect(wideSave.level).toBe('moyen');
    expect(wideSave.values.length).toBe(25);
    onWide.dispose();

    const onCompact = module.create(createTestContext({ meta: module.meta, options: { vue: '2d', niveau: 'moyen' } }));
    onCompact.fit!(compact);
    const compactSave = decodeSave(onCompact.saves!.value)!;
    expect(compactSave.level).toBe('facile');
    expect(compactSave.values.length).toBe(16);
    onCompact.dispose();
  });

  it('keeps the visible grid and save when rotating before the first move', () => {
    const fromWide = module.create(createTestContext({ meta: module.meta, options: { vue: '2d', niveau: 'moyen' } }));
    fromWide.fit!(wide);
    const savedWide = fromWide.saves!.value;
    fromWide.fit!(compact);
    expect(fromWide.saves!.value).toBe(savedWide);
    expect(() => fromWide.render(createRecordingRenderer(compact))).not.toThrow();
    fromWide.dispose();

    const fromCompact = module.create(createTestContext({ meta: module.meta, options: { vue: '2d', niveau: 'moyen' } }));
    fromCompact.fit!(compact);
    const savedCompact = fromCompact.saves!.value;
    fromCompact.fit!(wide);
    expect(fromCompact.saves!.value).toBe(savedCompact);
    expect(() => fromCompact.render(createRecordingRenderer(wide))).not.toThrow();
    fromCompact.dispose();
  });

  it('keeps a 5x5 layout and frames 2D and 3D after rotating upright following a move', () => {
    const wideLayout = makeLayout(wide, 5, false);
    const compactLayout = makeLayout(compact, 5, false);

    const g2d = module.create(createTestContext({ meta: module.meta, options: { vue: '2d', niveau: 'moyen' } }));
    g2d.fit!(wide);
    tapRect(g2d, wideLayout.buttons.d1);
    const moved = decodeSave(g2d.saves!.value)!;
    expect(moved.level).toBe('moyen');
    expect(moved.values.length).toBe(25);
    expect(moved.values[moved.puzzle.whiteCells[0]]).toBe(0);

    g2d.fit!(compact);
    expect(decodeSave(g2d.saves!.value)!.values.length).toBe(25);
    const r2d = createRecordingRenderer(compact);
    expect(() => g2d.render(r2d)).not.toThrow();
    g2d.dispose();

    const g3d = module.create(createTestContext({ meta: module.meta, options: { vue: '3d', niveau: 'moyen' } }));
    g3d.fit!(wide);
    tapRect(g3d, wideLayout.buttons.d1);
    g3d.fit!(compact);
    const r3d = createRecordingRenderer3D(compact);
    r3d.record(g3d);
    const overlay = createRecordingRenderer(compact);
    g3d.render(overlay);
    const cellRect = compactLayout.cellRects[decodeSave(g3d.saves!.value)!.puzzle.whiteCells[0]];
    const placed = overlay.calls.find(
      (call) =>
        call.method === 'text' &&
        call.args[0] === '1' &&
        call.args[1] < compactLayout.boardRect.x + compactLayout.boardRect.width,
    );
    expect(placed).toBeDefined();
    if (placed && placed.method === 'text') {
      expect(Math.abs(placed.args[1] - (cellRect.x + cellRect.width / 2))).toBeLessThan(1);
      expect(Math.abs(placed.args[2] - (cellRect.y + cellRect.height / 2))).toBeLessThan(1);
    }
    g3d.dispose();
  });

  it('keeps a resumed compact grid on rotate and uses the selected difficulty for the next stage', () => {
    const seed = 12345;
    const stage0 = generateStage('facile', seed, 0);
    const values = stage0.solution.slice();
    const lastCell = stage0.whiteCells[0];
    const lastDigit = stage0.solution[lastCell];
    values[lastCell] = -1;
    const prepared = encodeSave({
      level: 'facile',
      seed,
      stagePos: 0,
      values,
      without: new Array<number>(stage0.size * stage0.size).fill(0),
      hints: 0,
      helped: false,
      actions: 0,
      totalActions: 0,
      totalStars: 0,
      undo: [],
      hintPending: false,
    });

    const game = module.create(createTestContext({ meta: module.meta, options: { vue: '2d', niveau: 'moyen' }, prepared }));
    game.fit!(compact);
    expect(decodeSave(game.saves!.value)!.level).toBe('facile');
    expect(decodeSave(game.saves!.value)!.values.length).toBe(16);

    game.fit!(wide);
    const afterRotate = decodeSave(game.saves!.value)!;
    expect(afterRotate.level).toBe('facile');
    expect(afterRotate.values.length).toBe(16);
    expect(afterRotate.values).toEqual(values);
    expect(() => game.render(createRecordingRenderer(wide))).not.toThrow();

    const btnId = `d${lastDigit + 1}` as ControlId;
    tapRect(game, makeLayout(wide, 4, false).buttons[btnId]);
    const nextSaved = decodeSave(game.saves!.value)!;
    expect(nextSaved.stagePos).toBe(1);
    expect(nextSaved.level).toBe('moyen');
    expect(nextSaved.values.length).toBe(25);

    game.update(0.4);
    expect(() => game.render(createRecordingRenderer(wide))).not.toThrow();
    expect(decodeSave(game.saves!.value)!.level).toBe('moyen');
    game.dispose();
  });

  it('completes step 1 and focuses the digit keypad when pressing Enter on a white cell', () => {
    const did: string[] = [];
    const ctx = {
      ...createTestContext({ meta: module.meta, options: { vue: '2d', niveau: 'facile' }, prepared: TUTORIAL_F0 }),
      did: (action: string) => {
        did.push(action);
      },
    };
    const game = module.create(ctx);
    game.input({ type: 'action', action: 'primary', phase: 'down' });
    expect(did).toEqual(['select']);
    game.input({ type: 'action', action: 'primary', phase: 'down' });
    expect(did).toEqual(['select', 'place']);
    game.dispose();
  });
});
