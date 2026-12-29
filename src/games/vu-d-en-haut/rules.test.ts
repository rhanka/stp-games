import { describe, expect, it } from 'vitest';
import { createRecordingRenderer, createTestContext, tap } from '../../core/testing';
import gameModule from './index';
import { makeLayout, VIEW } from './layout';
import {
  createProjections,
  decodeProgress,
  decodeSave,
  encodeProgress,
  encodeSave,
  findMinBlocks,
  floatingMask,
  hasBlock,
  hintFor,
  hullOfProjections,
  isConnected,
  isDone,
  isGrounded,
  MAX_HINTS,
  popCount,
  projectMask,
  solveFrom,
  STAGES,
  stagesOfLevel,
  TUTORIAL_EMPTY,
  vBit,
} from './rules';
import { placeUpright, uprightFor } from '../../shell/placeBoard';
import { en, fr } from './texts';
import { drawView2D, PALETTE } from './view2d';

describe('vu-d-en-haut rules and generator proofs', () => {
  it('generates 36 distinct stages (12 per tier) all solvable by the exact solver', () => {
    expect(STAGES.length).toBe(36);
    expect(stagesOfLevel('facile').length).toBe(12);
    expect(stagesOfLevel('moyen').length).toBe(12);
    expect(stagesOfLevel('difficile').length).toBe(12);

    for (const stage of STAGES) {
      expect(isDone(stage, stage.witnessMask), `witness valid for stage ${stage.index}`).toBe(true);
      const solved = solveFrom(stage, 0);
      expect(solved.solved, `solver finds solution for stage ${stage.index}`).toBe(true);
      expect(isDone(stage, solved.mask), `solver solution passes isDone for stage ${stage.index}`).toBe(true);
    }
  });

  it('keeps facile and moyen grounded, moyen minimal-volume, and difficile cantilevered', () => {
    for (const stage of stagesOfLevel('facile')) {
      expect(stage.overhangs).toBe(false);
      expect(isGrounded(stage.witnessMask)).toBe(true);
    }
    for (const stage of stagesOfLevel('moyen')) {
      expect(stage.overhangs).toBe(false);
      expect(isGrounded(stage.witnessMask)).toBe(true);
      expect(findMinBlocks(stage), `stage ${stage.index} is exact min-volume`).toBe(stage.budget);
    }
    for (const stage of stagesOfLevel('difficile')) {
      expect(stage.overhangs).toBe(true);
      expect(isConnected(stage.witnessMask)).toBe(true);
      expect(isGrounded(stage.witnessMask), `stage ${stage.index} requires an overhang`).toBe(false);
    }
  });

  it('defeats the naive maximal intersection hull strategy on every stage', () => {
    let naiveWins = 0;
    for (const stage of STAGES) {
      const hull = hullOfProjections(stage.top, stage.front, stage.right);
      expect(popCount(hull), `hull exceeds budget on stage ${stage.index}`).toBeGreaterThan(stage.budget);
      if (isDone(stage, hull)) naiveWins++;
    }
    expect(naiveWins).toBe(0);
    expect(naiveWins / STAGES.length).toBeLessThanOrEqual(1 / 3);
  });

  it('accepts alternative valid solutions matching projections, budget, and connectivity', () => {
    // Stage 0 (facile): [[2,1,0],[1,2,0],[0,0,0]] rotated — swap the two height-2 towers onto the opposite diagonal.
    const stage = STAGES[0];
    const proj = projectMask(stage.witnessMask);
    // Construct alternate mask by finding coordinates of the 2x2 footprint cells and swapping tall columns.
    const alt = solveFrom(stage, 0);
    expect(alt.solved).toBe(true);
    expect(projectMask(alt.mask).top).toBe(proj.top);
    expect(projectMask(alt.mask).front).toBe(proj.front);
    expect(projectMask(alt.mask).right).toBe(proj.right);
    expect(isDone(stage, alt.mask)).toBe(true);

    // Explicit symmetric check on canonical unrotated twin-tower grid
    const s0 = {
      ...stage,
      top: 0b000_011_011,
      front: 0b000_011_011,
      right: 0b000_011_011,
      topCounts: [-1, -1, -1, -1, -1, -1, -1, -1, -1],
      frontCounts: [-1, -1, -1, -1, -1, -1, -1, -1, -1],
      rightCounts: [-1, -1, -1, -1, -1, -1, -1, -1, -1],
      budget: 6,
      overhangs: false,
    };
    const diagA = vBit(0, 0, 0) | vBit(0, 1, 0) | vBit(1, 0, 0) | vBit(0, 0, 1) | vBit(1, 0, 1) | vBit(1, 1, 1);
    const diagB = vBit(0, 0, 0) | vBit(1, 0, 0) | vBit(1, 1, 0) | vBit(0, 0, 1) | vBit(0, 1, 1) | vBit(1, 0, 1);
    expect(diagA).not.toBe(diagB);
    expect(isDone(s0, diagA)).toBe(true);
    expect(isDone(s0, diagB)).toBe(true);
  });

  it('computes floating blocks accurately and guides players via hintFor', () => {
    const island = vBit(0, 0, 0) | vBit(2, 2, 2);
    expect(isConnected(island)).toBe(false);
    expect(floatingMask(island)).toBe(vBit(2, 2, 2));

    const stage = STAGES[0];
    let cur = 0;
    for (let step = 0; step < 20 && !isDone(stage, cur); step++) {
      const h = hintFor(stage, cur);
      expect(h.kind).not.toBe('none');
      if (h.kind === 'add') cur |= vBit(h.x, h.y, h.z);
      else if (h.kind === 'remove') cur &= ~vBit(h.x, h.y, h.z);
    }
    expect(isDone(stage, cur)).toBe(true);

    // Hint flags an offending block outside the silhouette for removal.
    const bad = vBit(2, 0, 2);
    const badStage = stagesOfLevel('facile').find((s) => (s.hull & bad) === 0)!;
    const hBad = hintFor(badStage, bad);
    expect(hBad.kind).toBe('remove');
    if (hBad.kind === 'remove') expect(hasBlock(bad, hBad.x, hBad.y, hBad.z)).toBe(true);
  });

  it('round-trips valid saves and rejects malformed or injected payloads', () => {
    const sample = {
      level: 'difficile' as const,
      roundStages: [24, 28, 32],
      stagePos: 1,
      mask: STAGES[28].witnessMask,
      tool: 'remove' as const,
      layer: 2,
      actions: 11,
      hints: 1,
      helped: true,
      totalActions: 22,
      totalStars: 5,
      undo: [0, vBit(0, 0, 0)],
      hintPending: true,
    };
    const encoded = encodeSave(sample);
    expect(decodeSave(encoded)).toEqual(sample);
    expect(decodeSave('1|f|0,4,8|0|0|p|0|0|0|0|0|0|-')?.hintPending).toBe(false);

    for (const bad of [
      '',
      '1|__proto__|0,4,8|0|0|p|0|0|0|0|0|0|-',
      '1|constructor|0,4,8|0|0|p|0|0|0|0|0|0|-',
      '1|f|0,4,8|0|0|p|0|0|0|0|0|0|nothex',
      '1|f|0,0,4|0|0|p|0|0|0|0|0|0|-',
      '1|f|0,4,24|0|0|p|0|0|0|0|0|0|-',
      `1|f|0,4,8|0|${vBit(0, 1, 0).toString(16)}|p|0|0|0|0|0|0|-`, // ungrounded in facile
      '9|f|0,4,8|0|0|p|0|0|0|0|0|0|-',
      '1|f|0,4,8|0|0|p|0|0|1|1|0|0|-|2',
      '1|f|0,4,8|0|0|p|0|0|0|0|0|0|-|1',
      '1|f|0,4,8|0|0|p|0|0|1|0|0|0|-|1',
      '1|f|0,4,8|0|0|p|0|0|0|0|0|0|-|0|0',
    ]) {
      expect(decodeSave(bad), `reject ${bad}`).toBeNull();
    }

    expect(MAX_HINTS).toBeGreaterThan(0);
    expect(MAX_HINTS).toBeLessThanOrEqual(3);
    expect(decodeSave(`1|f|0,4,8|0|0|p|0|0|${MAX_HINTS + 1}|0|0|0|-`)).toBeNull();

    const prog = { stars: Array.from({ length: STAGES.length }, (_, i) => i % 4) };
    expect(decodeProgress(encodeProgress(prog))).toEqual(prog);
    expect(decodeProgress('1|__proto__').stars.every((v) => v === 0)).toBe(true);
  });

  it('caps solver hints per round and persists the count in the save', () => {
    const layout = makeLayout();
    const hx = layout.buttons.hint.x + layout.buttons.hint.width / 2;
    const hy = layout.buttons.hint.y + layout.buttons.hint.height / 2;
    const game = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '2d' }, prepared: TUTORIAL_EMPTY }));
    for (let i = 0; i < MAX_HINTS * 2; i++) {
      tap(game, hx, hy);
    }
    expect(game.outcome.value).toBeNull();
    const savedRaw = game.saves?.value ?? '';
    expect(decodeSave(savedRaw)?.hints).toBe(MAX_HINTS);

    tap(game, hx, hy);
    expect(game.status.value).toBe(fr.status.hintsSpent);
    expect(decodeSave(game.saves?.value ?? '')?.hints).toBe(MAX_HINTS);
    expect(game.outcome.value).toBeNull();
    game.dispose();

    const resumed = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '2d' }, prepared: savedRaw }));
    tap(resumed, hx, hy);
    expect(resumed.status.value).toBe(fr.status.hintsSpent);
    expect(resumed.outcome.value).toBeNull();
    resumed.dispose();
  });

  it('persists the initial board for fresh, resumed, and damaged starts', () => {
    const fresh2d = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '2d' }, seed: 7 }));
    const freshRaw = fresh2d.saves?.value ?? '';
    const freshDecoded = decodeSave(freshRaw);
    expect(freshDecoded).not.toBeNull();
    expect(freshDecoded?.stagePos).toBe(0);
    expect(freshDecoded?.mask).toBe(0);
    expect(freshDecoded?.hintPending).toBe(false);
    const switched3d = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '3d' }, prepared: freshRaw }));
    expect(switched3d.saves?.value).toBe(freshRaw);
    expect(decodeSave(switched3d.saves?.value ?? '')?.roundStages).toEqual(freshDecoded?.roundStages);
    switched3d.dispose();
    fresh2d.dispose();

    const prepared = encodeSave({
      level: 'facile',
      roundStages: [0, 4, 8],
      stagePos: 0,
      mask: vBit(0, 0, 0),
      tool: 'place',
      layer: 0,
      actions: 1,
      hints: 1,
      helped: true,
      totalActions: 0,
      totalStars: 0,
      undo: [0],
      hintPending: false,
    });
    const game3d = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '3d' }, prepared }));
    expect(game3d.saves?.value).toBe(prepared);
    game3d.dispose();

    const damaged = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '3d' }, prepared: 'bad-save' }));
    const damagedDecoded = decodeSave(damaged.saves?.value ?? '');
    expect(damagedDecoded).not.toBeNull();
    expect(damagedDecoded?.stagePos).toBe(0);
    expect(damagedDecoded?.mask).toBe(0);
    damaged.dispose();
  });

  it('persists a pending final hint across resume and applies its second-tap fix', () => {
    const layout = makeLayout();
    const hx = layout.buttons.hint.x + layout.buttons.hint.width / 2;
    const hy = layout.buttons.hint.y + layout.buttons.hint.height / 2;
    const hasHintRect = (rec: ReturnType<typeof createRecordingRenderer>) =>
      rec.calls.some((call) => {
        if (call.method !== 'rect') return false;
        const color = call.args[4];
        return color === PALETTE.cyan || color === PALETTE.amber;
      });

    const game = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '2d' }, prepared: TUTORIAL_EMPTY }));
    for (let i = 0; i < MAX_HINTS * 2 - 1; i++) {
      tap(game, hx, hy);
    }
    const pendingRaw = game.saves?.value ?? '';
    const pending = decodeSave(pendingRaw);
    expect(pending?.hints).toBe(MAX_HINTS);
    expect(pending?.helped).toBe(true);
    expect(pending?.hintPending).toBe(true);
    game.dispose();

    const resumed = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '2d' }, prepared: pendingRaw }));
    const rBefore = createRecordingRenderer(VIEW);
    resumed.render(rBefore);
    expect(hasHintRect(rBefore)).toBe(true);

    tap(resumed, hx, hy);
    expect(resumed.status.value).toBe(fr.status.hintApplied);
    const applied = decodeSave(resumed.saves?.value ?? '');
    expect(applied?.hints).toBe(MAX_HINTS);
    expect(applied?.hintPending).toBe(false);
    expect(applied?.mask).not.toBe(pending?.mask);

    const rAfter = createRecordingRenderer(VIEW);
    resumed.render(rAfter);
    expect(hasHintRect(rAfter)).toBe(false);

    tap(resumed, hx, hy);
    expect(resumed.status.value).toBe(fr.status.hintsSpent);
    expect(decodeSave(resumed.saves?.value ?? '')?.mask).toBe(applied?.mask);
    resumed.dispose();

    const hardHint = hintFor(STAGES[24], 0);
    expect(hardHint.kind).not.toBe('none');
    if (hardHint.kind !== 'none') {
      const hardSaved = encodeSave({
        level: 'difficile',
        roundStages: [24, 28, 32],
        stagePos: 0,
        mask: 0,
        tool: 'place',
        layer: (hardHint.y + 1) % 3,
        actions: 0,
        hints: MAX_HINTS,
        helped: true,
        totalActions: 0,
        totalStars: 0,
        undo: [],
        hintPending: true,
      });
      const resumedHard = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '2d' }, prepared: hardSaved }));
      expect(decodeSave(resumedHard.saves?.value ?? '')?.layer).toBe(hardHint.y);
      const rHard = createRecordingRenderer(VIEW);
      resumedHard.render(rHard);
      expect(hasHintRect(rHard)).toBe(true);
      resumedHard.dispose();
    }
  });

  it('shows and enables layer controls during keyboard play in 3D Hard', () => {
    const layout = makeLayout();
    const prepared = encodeSave({
      level: 'difficile',
      roundStages: [24, 28, 32],
      stagePos: 0,
      mask: 0,
      tool: 'place',
      layer: 0,
      actions: 0,
      hints: 0,
      helped: false,
      totalActions: 0,
      totalStars: 0,
      undo: [],
      hintPending: false,
    });
    const game3d = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '3d' }, prepared }));
    const rHidden = createRecordingRenderer(VIEW);
    game3d.render(rHidden);
    expect(rHidden.texts()).not.toContain(fr.layerLabel(0));

    game3d.input({ type: 'action', action: 'down', phase: 'down' });
    game3d.input({ type: 'action', action: 'down', phase: 'down' });
    game3d.input({ type: 'action', action: 'down', phase: 'down' });
    game3d.input({ type: 'action', action: 'left', phase: 'down' });
    game3d.input({ type: 'action', action: 'left', phase: 'down' });

    const rShown = createRecordingRenderer(VIEW);
    game3d.render(rShown);
    const shownTexts = rShown.texts();
    expect(shownTexts).toContain(fr.layerLabel(0));
    expect(shownTexts).toContain(fr.layerLabel(1));
    expect(shownTexts).toContain(fr.layerLabel(2));

    game3d.input({ type: 'action', action: 'primary', phase: 'down' });
    expect(decodeSave(game3d.saves?.value ?? '')?.layer).toBe(1);
    expect(game3d.status.value).toBe(fr.status.layerChanged(1));

    const layer2 = layout.buttons.layer2;
    tap(game3d, layer2.x + layer2.width / 2, layer2.y + layer2.height / 2);
    expect(decodeSave(game3d.saves?.value ?? '')?.layer).toBe(2);
    game3d.dispose();
  });

  it('hides layer buttons when rendering Hard mode in 3D', () => {
    const prepared = encodeSave({
      level: 'difficile',
      roundStages: [24, 28, 32],
      stagePos: 0,
      mask: 0,
      tool: 'place',
      layer: 0,
      actions: 0,
      hints: 0,
      helped: false,
      totalActions: 0,
      totalStars: 0,
      undo: [],
    });
    const game3d = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '3d' }, prepared }));
    const r3d = createRecordingRenderer(VIEW);
    game3d.render(r3d);
    const texts3d = r3d.texts();
    expect(texts3d).not.toContain(fr.layerLabel(0));
    expect(texts3d).not.toContain(fr.layerLabel(1));
    expect(texts3d).not.toContain(fr.layerLabel(2));
    game3d.dispose();

    const game2d = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '2d' }, prepared }));
    const r2d = createRecordingRenderer(VIEW);
    game2d.render(r2d);
    const texts2d = r2d.texts();
    expect(texts2d).toContain(fr.layerLabel(0));
    expect(texts2d).toContain(fr.layerLabel(1));
    expect(texts2d).toContain(fr.layerLabel(2));
    game2d.dispose();
  });

  it('restricts Hard 2D place and remove tools to the selected layer', () => {
    const layout = makeLayout();
    const cell0 = layout.cellRects[0];
    const cx = cell0.x + cell0.width / 2;
    const cy = cell0.y + cell0.height / 2;
    const btnCenter = (id: keyof typeof layout.buttons) => {
      const b = layout.buttons[id];
      return [b.x + b.width / 2, b.y + b.height / 2] as const;
    };
    const prepared = encodeSave({
      level: 'difficile',
      roundStages: [24, 28, 32],
      stagePos: 0,
      mask: vBit(0, 0, 0),
      tool: 'remove',
      layer: 1,
      actions: 1,
      hints: 0,
      helped: false,
      totalActions: 0,
      totalStars: 0,
      undo: [0],
    });
    const game = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '2d' }, prepared }));
    tap(game, cx, cy);
    expect(decodeSave(game.saves?.value ?? '')?.mask).toBe(vBit(0, 0, 0));

    tap(game, ...btnCenter('place'));
    tap(game, ...btnCenter('layer2'));
    tap(game, cx, cy);
    expect(decodeSave(game.saves?.value ?? '')?.mask).toBe(vBit(0, 0, 0));
    expect(game.status.value).toBe(fr.status.needSupport);

    tap(game, ...btnCenter('layer1'));
    tap(game, cx, cy);
    expect(decodeSave(game.saves?.value ?? '')?.mask).toBe(vBit(0, 0, 0) | vBit(0, 1, 0));

    tap(game, ...btnCenter('remove'));
    tap(game, cx, cy);
    expect(decodeSave(game.saves?.value ?? '')?.mask).toBe(vBit(0, 0, 0));
    game.dispose();
  });

  it('fits all three blueprints within a 256 px tall landscape phone area', () => {
    const layout = makeLayout({
      width: Math.round(540 * (568 / 256)),
      height: 540,
      wide: true,
      over: { left: 390, right: 0 },
    });
    expect(layout.blueprints.top.y).toBeGreaterThanOrEqual(390);
    expect(layout.blueprints.side.height).toBeGreaterThan(0);
    expect(layout.blueprints.side.y + layout.blueprints.side.height).toBeLessThanOrEqual(layout.height);
    expect(layout.blueprintGrids.side.height).toBeGreaterThan(0);
    expect(layout.blueprintGrids.side.y + layout.blueprintGrids.side.height)
      .toBeLessThanOrEqual(layout.blueprints.side.y + layout.blueprints.side.height);
  });

  it('places blueprints in a row without clipping on a 200 px tall landscape game area', () => {
    for (const overLeft of [480, 500]) {
      const layout = makeLayout({
        width: Math.round(540 * (568 / 200)),
        height: 540,
        wide: true,
        over: { left: overLeft, right: 0 },
      });
      const { top, front, side } = layout.blueprints;
      expect(top.y).toBeGreaterThanOrEqual(overLeft);
      expect(front.y).toBe(top.y);
      expect(side.y).toBe(top.y);
      expect(top.x + top.width).toBeLessThanOrEqual(front.x);
      expect(front.x + front.width).toBeLessThanOrEqual(side.x);
      expect(side.x + side.width).toBeLessThanOrEqual(layout.stageRect.x);
      expect(side.height).toBeGreaterThan(0);
      expect(side.y + side.height).toBeLessThanOrEqual(layout.height);
      expect(layout.blueprintGrids.side.height).toBeGreaterThan(0);
      expect(layout.blueprintGrids.side.y).toBeGreaterThanOrEqual(side.y);
      expect(layout.blueprintGrids.side.y + layout.blueprintGrids.side.height)
        .toBeLessThanOrEqual(side.y + side.height);
    }
  });

  it('displays Side blueprint columns from z = 2 (left) to z = 0 (right) to match 3D', () => {
    const layout = makeLayout();
    const stage = {
      ...STAGES[0],
      topCounts: [-1, -1, -1, -1, -1, -1, -1, -1, -1],
      frontCounts: [-1, -1, -1, -1, -1, -1, -1, -1, -1],
      rightCounts: [1, -1, 3, -1, -1, -1, -1, -1, -1],
    };
    const r = createRecordingRenderer(VIEW);
    drawView2D(r, {
      layout,
      stage,
      mask: 0,
      proj: createProjections(),
      tool: 'place',
      layer: 0,
      canUndo: false,
      canHint: true,
      hint: null,
      focusedBtn: null,
      focusedCell: null,
      pressed: null,
      budgetText: '0 / 6',
      screenOk: { top: false, front: false, side: false },
      winSweep: 0,
      time: 0,
    }, false);
    const grid = layout.blueprintGrids.side;
    const stamps = r.calls.filter((call) => {
      if (call.method !== 'text') return false;
      const [text, x, y] = call.args as unknown as [string, number, number];
      return (text === '1' || text === '3') && x >= grid.x && x <= grid.x + grid.width && y >= grid.y && y <= grid.y + grid.height;
    });
    const x1 = (stamps.find((c) => c.args[0] === '1')?.args[1] ?? -1) as number;
    const x3 = (stamps.find((c) => c.args[0] === '3')?.args[1] ?? -1) as number;
    expect(x3).toBeGreaterThanOrEqual(grid.x);
    expect(x1).toBeGreaterThan(x3);
    expect(x3).toBeLessThan(grid.x + grid.width / 3);
    expect(x1).toBeGreaterThan(grid.x + (grid.width * 2) / 3);
  });

  it('explains Remove tool selection for touch and keyboard players on the tutorial step', () => {
    expect(fr.tutorial[1].text).toContain('Retirer');
    expect(fr.tutorial[1].text).toMatch(/sélectionner/i);
    expect(fr.tutorial[1].text).toMatch(/outil/i);
    expect(en.tutorial[1].text).toContain('Remove');
    expect(en.tutorial[1].text).toMatch(/select/i);
    expect(en.tutorial[1].text).toMatch(/tool/i);
    expect(fr.tutorial[1].keys).not.toMatch(/\bX\b/);
    expect(fr.tutorial[1].keys).toContain('Retirer');
    expect(fr.tutorial[1].keys).toMatch(/flèches/i);
    expect(fr.tutorial[1].keys).toContain('Entrée');
    expect(en.tutorial[1].keys).not.toMatch(/\bX\b/);
    expect(en.tutorial[1].keys).toContain('Remove');
    expect(en.tutorial[1].keys).toMatch(/arrows/i);
    expect(en.tutorial[1].keys).toContain('Enter');
  });

  it('keeps every button and layer button >= 44x44 CSS px without overlaps on 568x320, 740x360, and 336x344', () => {
    type Box = { x: number; y: number; width: number; height: number };
    const overlaps = (a: Box, b: Box): boolean =>
      a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
    const controlIds = ['place', 'remove', 'undo', 'hint', 'clear', 'layer0', 'layer1', 'layer2'] as const;
    const screens = [
      {
        label: '568x320',
        scale: 296 / VIEW.height,
        shape: { width: Math.round(VIEW.height * (568 / 296)), height: VIEW.height, wide: true, over: { left: 320, right: 0 } },
      },
      {
        label: '740x360',
        scale: 336 / VIEW.height,
        shape: { width: Math.round(VIEW.height * (740 / 336)), height: VIEW.height, wide: true, over: { left: 320, right: 0 } },
      },
      {
        label: '336x344',
        scale: 260 / VIEW.height,
        shape: { width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } },
      },
    ];

    for (const screen of screens) {
      const layout = makeLayout(screen.shape);
      const rects: { name: string; box: Box }[] = [
        { name: 'stage', box: layout.stageRect },
        { name: 'budget', box: layout.budgetRect },
        ...controlIds.map((id) => ({ name: id, box: layout.buttons[id] })),
      ];
      for (const id of controlIds) {
        const b = layout.buttons[id];
        expect(b.width * screen.scale, `${screen.label} ${id} width CSS px`).toBeGreaterThanOrEqual(44);
        expect(b.height * screen.scale, `${screen.label} ${id} height CSS px`).toBeGreaterThanOrEqual(44);
        expect(b.x, `${screen.label} ${id} x`).toBeGreaterThanOrEqual(0);
        expect(b.y, `${screen.label} ${id} y`).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width, `${screen.label} ${id} right`).toBeLessThanOrEqual(layout.width);
        expect(b.y + b.height, `${screen.label} ${id} bottom`).toBeLessThanOrEqual(layout.height);
      }
      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
          expect(
            overlaps(rects[i].box, rects[j].box),
            `${screen.label} ${rects[i].name} overlaps ${rects[j].name}`,
          ).toBe(false);
        }
      }
      for (const bpId of ['top', 'front', 'side'] as const) {
        const bp = layout.blueprints[bpId];
        const grid = layout.blueprintGrids[bpId];
        expect(bp.x, `${screen.label} bp ${bpId} x`).toBeGreaterThanOrEqual(0);
        expect(bp.y, `${screen.label} bp ${bpId} y`).toBeGreaterThanOrEqual(0);
        expect(bp.x + bp.width, `${screen.label} bp ${bpId} right`).toBeLessThanOrEqual(layout.width);
        expect(bp.y + bp.height, `${screen.label} bp ${bpId} bottom`).toBeLessThanOrEqual(layout.height);
        expect(overlaps(bp, layout.stageRect), `${screen.label} bp ${bpId} overlaps stage`).toBe(false);
        expect(grid.height, `${screen.label} bp grid ${bpId} height`).toBeGreaterThan(0);
        expect(grid.y, `${screen.label} bp grid ${bpId} y`).toBeGreaterThanOrEqual(bp.y);
        expect(grid.y + grid.height, `${screen.label} bp grid ${bpId} bottom`).toBeLessThanOrEqual(bp.y + bp.height);
      }
    }
  });

  /**
   * The shape the shell gives on a phone of this size: the stage below the bar, message band kept, through
   * `uprightFor` — the least height of `meta.upright` applies, so a tablet of 768 x 1024 (about 427 units with
   * no row) takes the upright stage at its 360 least height instead of falling back to `meta.view` with its
   * old big buttons. `placeUpright` alone remains only under that least height, where the layout itself is
   * still held to the old box (the stage of 336 x 344 below).
   */
  const uprightAt = (w: number, h: number) => {
    const stage = { width: w - 24, height: h - 84 };
    return uprightFor(stage, gameModule.meta, null, true) ?? placeUpright(stage, VIEW.width, null, true);
  };
  const overlapsBox = (a: { x: number; y: number; width: number; height: number }, b: typeof a): boolean =>
    a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

  it('takes the upright stage: the field first, small buttons at the foot, no empty band, at every size', () => {
    for (const [w, h] of [[360, 740], [412, 892], [320, 568], [768, 1024], [336, 344]] as const) {
      const placed = uprightAt(w, h);
      const layout = makeLayout(placed.shape);
      const px = layout.pixels;
      const stageH = h - 84;
      const about = `${w} x ${h}`;
      expect(layout.upright, about).toBe(true);
      if (w === 768) {
        // Through `uprightFor`, not `placeUpright`: under the old least height of 440 this size fell back to
        // `meta.view` (427 units) and its 92-unit buttons came out at about 164 px, not 52 px.
        expect(uprightFor({ width: w - 24, height: h - 84 }, gameModule.meta, null, true), `${about} under the least height`).not.toBeNull();
      }
      const inside = [layout.stageRect, layout.budgetRect, layout.blueprints.top, layout.blueprints.front, layout.blueprints.side, ...Object.values(layout.buttons)];
      for (const box of inside) {
        expect(box.x, about).toBeGreaterThanOrEqual(0);
        expect(box.y, about).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, about).toBeLessThanOrEqual(layout.width);
        expect(box.y + box.height, about).toBeLessThanOrEqual(layout.height);
      }
      for (let i = 0; i < inside.length; i++) {
        for (let j = i + 1; j < inside.length; j++) expect(overlapsBox(inside[i], inside[j]), `${about}: pieces ${i} and ${j}`).toBe(false);
      }
      for (const id of ['place', 'remove', 'undo', 'hint', 'clear', 'layer0', 'layer1', 'layer2'] as const) {
        expect(layout.buttons[id].height * px, `${about} ${id} height CSS px`).toBeGreaterThanOrEqual(44);
      }
      for (const id of ['undo', 'hint', 'clear'] as const) {
        expect(layout.buttons[id].width * px, `${about} ${id} width CSS px`).toBeGreaterThanOrEqual(44);
      }
      // Each half of the switch on its own, not only the whole switch.
      for (const id of ['place', 'remove'] as const) {
        expect(layout.buttons[id].width * px, `${about} ${id} half width CSS px`).toBeGreaterThanOrEqual(44);
      }
      const switchW = layout.buttons.remove.x + layout.buttons.remove.width - layout.buttons.place.x;
      expect(switchW * px, `${about} switch width CSS px`).toBeGreaterThanOrEqual(80);
      if (w >= 360 && h >= 740) {
        for (const id of ['place', 'remove', 'undo', 'hint', 'clear', 'layer0'] as const) {
          const css = layout.buttons[id].height * px;
          expect(css, `${about} ${id}`).toBeGreaterThanOrEqual(48);
          expect(css, `${about} ${id}`).toBeLessThanOrEqual(56);
        }
        // The real outline in 2D — the board with its frame, not the stage rectangle: either the full width
        // less 8 px a side, or 60 % of the stage height.
        let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
        for (let i = 0; i < layout.field.length; i += 2) {
          minX = Math.min(minX, layout.field[i]); maxX = Math.max(maxX, layout.field[i]);
          minY = Math.min(minY, layout.field[i + 1]); maxY = Math.max(maxY, layout.field[i + 1]);
        }
        const outlineW = (maxX - minX) * px;
        const outlineHShare = ((maxY - minY) * px) / stageH;
        expect(outlineW >= w - 24 - 16 - 0.02 * (w - 24) || outlineHShare >= 0.6, `${about} outline ${Math.round(outlineW)} px wide, ${Math.round(outlineHShare * 100)} % high`).toBe(true);
        const buttonsCss = (layout.buttons.place.height + 8 + layout.buttons.layer0.height) * px;
        expect(buttonsCss / stageH, `${about} buttons share`).toBeLessThanOrEqual(0.2);
        const gaps = [
          layout.blueprints.top.y,
          layout.stageRect.y - (layout.blueprints.top.y + layout.blueprints.top.height),
          layout.buttons.layer0.y - (layout.stageRect.y + layout.stageRect.height),
          layout.buttons.place.y - (layout.buttons.layer0.y + layout.buttons.layer0.height),
          layout.height - (layout.buttons.place.y + layout.buttons.place.height),
        ];
        for (const gap of gaps) expect((gap * px) / stageH, `${about} empty band`).toBeLessThanOrEqual(0.1);
      }
      for (const id of ['top', 'front', 'side'] as const) {
        const grid = layout.blueprintGrids[id];
        expect(grid.height, `${about} ${id} grid`).toBeGreaterThan(0);
        expect(grid.y + grid.height, `${about} ${id} grid`).toBeLessThanOrEqual(layout.blueprints[id].y + layout.blueprints[id].height);
      }
    }
  });

  it('gives the layer row to the field without layer buttons, and keeps one line and a whole Annuler', () => {
    for (const [w, h] of [[320, 568], [360, 740], [412, 892]] as const) {
      const placed = uprightAt(w, h);
      const facile = makeLayout(placed.shape, false);
      const hard = makeLayout(placed.shape, true);
      const stageH = h - 84;
      const gap = (facile.buttons.place.y - (facile.stageRect.y + facile.stageRect.height)) * facile.pixels;
      expect(gap / stageH, `${w} x ${h} band under the field`).toBeLessThanOrEqual(0.1);
      expect(facile.stageRect.height, `${w} x ${h} field with the row`).toBeGreaterThan(hard.stageRect.height);
      expect(facile.buttons.undo.width * facile.pixels, `${w} x ${h} Annuler width CSS px`).toBeGreaterThanOrEqual(w === 320 ? 70 : 80);
    }
    const game = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '2d' } }));
    game.fit!(uprightAt(412, 892).shape);
    const layout = makeLayout(uprightAt(412, 892).shape, false);
    const r = createRecordingRenderer(VIEW);
    game.render(r);
    const faces = (box: { x: number; y: number }) =>
      r.calls.some((call) => call.method === 'rect' && call.args[0] === box.x && call.args[1] === box.y);
    expect(faces(layout.buttons.place), 'the switch face starts on the line').toBe(true);
    expect(faces(layout.buttons.undo), 'Annuler face starts on the line').toBe(true);
    expect(faces(layout.buttons.hint), 'Indice face starts on the line').toBe(true);
    expect(faces(layout.buttons.clear), 'Vider face starts on the line').toBe(true);
    const word = r.calls.find((call) => call.method === 'text' && call.args[0] === 'Annuler');
    expect(word, 'Annuler is written').toBeDefined();
    const size = word!.args[3] as number;
    const need = (12 / 14) * size + (7 / 14) * size + r.measureText('Annuler', size, { weight: 'bold' });
    expect(need, 'word and arrow inside the button, with room').toBeLessThanOrEqual(layout.buttons.undo.width - 12);
    game.dispose();
  });

  it('plays in 2D on the upright stage, with its layer buttons, and keeps the round when the phone turns', () => {
    const center = (b: { x: number; y: number; width: number; height: number }) => [b.x + b.width / 2, b.y + b.height / 2] as const;
    const game = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '2d' } }));
    game.fit!(uprightAt(360, 740).shape);
    const layout = makeLayout(uprightAt(360, 740).shape, false);
    for (const cell of layout.cellRects) tap(game, ...center(cell));
    expect(popCount(decodeSave(game.saves?.value ?? '')?.mask ?? 0)).toBe(9);
    tap(game, ...center(layout.buttons.clear));
    expect(popCount(decodeSave(game.saves?.value ?? '')?.mask ?? 0)).toBe(0);
    tap(game, ...center(layout.buttons.undo));
    expect(popCount(decodeSave(game.saves?.value ?? '')?.mask ?? 0)).toBe(9);
    tap(game, ...center(layout.buttons.remove));
    tap(game, ...center(layout.cellRects[0]));
    expect(popCount(decodeSave(game.saves?.value ?? '')?.mask ?? 0)).toBe(8);
    tap(game, ...center(layout.buttons.place));
    const kept = game.saves?.value ?? '';
    game.fit!({ width: 1000, height: VIEW.height, wide: true, over: { left: 0, right: 0 } });
    expect(game.saves?.value).toBe(kept);
    game.fit!(uprightAt(412, 892).shape);
    expect(game.saves?.value).toBe(kept);
    const taller = makeLayout(uprightAt(412, 892).shape, false);
    tap(game, ...center(taller.cellRects[0]));
    expect(popCount(decodeSave(game.saves?.value ?? '')?.mask ?? 0)).toBe(9);
    game.dispose();

    const prepared = encodeSave({
      level: 'difficile', roundStages: [24, 28, 32], stagePos: 0, mask: vBit(0, 0, 0),
      tool: 'remove', layer: 1, actions: 1, hints: 0, helped: false, totalActions: 0, totalStars: 0, undo: [0],
    });
    const hard = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '2d' }, prepared }));
    hard.fit!(uprightAt(360, 740).shape);
    const hardLayout = makeLayout(uprightAt(360, 740).shape, true);
    tap(hard, ...center(hardLayout.buttons.place));
    tap(hard, ...center(hardLayout.cellRects[0]));
    expect(decodeSave(hard.saves?.value ?? '')?.mask).toBe(vBit(0, 0, 0) | vBit(0, 1, 0));
    tap(hard, ...center(hardLayout.buttons.remove));
    tap(hard, ...center(hardLayout.cellRects[0]));
    expect(decodeSave(hard.saves?.value ?? '')?.mask).toBe(vBit(0, 0, 0));
    hard.dispose();
  });

  it('points the tutorial at the same things in the box of its view, upright and wide', () => {
    const shapes = [undefined, uprightAt(360, 740).shape, { width: 1000, height: VIEW.height, wide: true, over: { left: 0, right: 0 } }] as const;
    for (const shape of shapes) {
      const game = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '2d' } }));
      if (shape) game.fit!(shape);
      const layout = makeLayout(shape, false);
      const steps = gameModule.meta.tutorial!;
      expect(game.target3d!(steps[0].target!), JSON.stringify(shape)).toEqual(layout.cellRects[0]);
      expect(game.target3d!(steps[1].target!)).toEqual(layout.buttons.remove);
      expect(game.target3d!(steps[2].target!)).toEqual(layout.buttons.hint);
      expect(game.target3d!(steps[3].target!)).toEqual(layout.buttons.undo);
      game.dispose();
    }
  });

  it('keeps each half of Place / Remove at least 44 px wide with its word at 12 px, and no text under 12 px at 360', () => {
    const sized = (r: ReturnType<typeof createRecordingRenderer>, word: string) =>
      r.calls.filter((call) => call.method === 'text' && call.args[0] === word).map((call) => call.args[3] as number);
    // 320 x 568: each half on its own is at least 44 px wide, and its label is 12 px or more.
    const small = makeLayout(uprightAt(320, 568).shape, false);
    for (const id of ['place', 'remove'] as const) {
      expect(small.buttons[id].width * small.pixels, `${id} half at 320 x 568`).toBeGreaterThanOrEqual(44);
    }
    const gameSmall = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '2d' } }));
    gameSmall.fit!(uprightAt(320, 568).shape);
    const rSmall = createRecordingRenderer(VIEW);
    gameSmall.render(rSmall);
    for (const word of [fr.buttons.place, fr.buttons.remove]) {
      for (const size of sized(rSmall, word)) expect(size * small.pixels, `${word} at 320 x 568`).toBeGreaterThanOrEqual(12);
    }
    expect(sized(rSmall, fr.buttons.place).length, 'Poser is written').toBeGreaterThan(0);
    expect(sized(rSmall, fr.buttons.remove).length, 'Retirer is written').toBeGreaterThan(0);
    // At least 4 CSS px between the word and the edge of its pill, on each side (the pill inset is 1 unit in all).
    const pillClearance = (lay: typeof small, r: ReturnType<typeof createRecordingRenderer>, word: string, halfW: number) => {
      const size = sized(r, word)[0];
      const wordCss = r.measureText(word, size, { weight: 'bold' }) * lay.pixels;
      return ((halfW - 1) * lay.pixels - wordCss) / 2;
    };
    expect(pillClearance(small, rSmall, fr.buttons.place, small.buttons.place.width), 'Poser beside its pill at 320 x 568').toBeGreaterThanOrEqual(4);
    expect(pillClearance(small, rSmall, fr.buttons.remove, small.buttons.remove.width), 'Retirer beside its pill at 320 x 568').toBeGreaterThanOrEqual(4);
    gameSmall.dispose();
    // 360 x 740, Hard mode in 2D: every button word and every layer label is 12 px or more.
    const prepared = encodeSave({
      level: 'difficile', roundStages: [24, 28, 32], stagePos: 0, mask: 0,
      tool: 'place', layer: 0, actions: 0, hints: 0, helped: false, totalActions: 0, totalStars: 0, undo: [],
    });
    const game = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '2d' }, prepared }));
    game.fit!(uprightAt(360, 740).shape);
    const layout = makeLayout(uprightAt(360, 740).shape, true);
    const r = createRecordingRenderer(VIEW);
    game.render(r);
    const words = [fr.buttons.place, fr.buttons.remove, fr.buttons.undo, fr.buttons.hint, fr.buttons.clear, fr.layerLabel(0), fr.layerLabel(1), fr.layerLabel(2)];
    for (const word of words) {
      const found = sized(r, word);
      expect(found.length, `${word} is written`).toBeGreaterThan(0);
      for (const size of found) expect(size * layout.pixels, `${word} at 360 x 740`).toBeGreaterThanOrEqual(12);
    }
    expect(pillClearance(layout, r, fr.buttons.place, layout.buttons.place.width), 'Poser beside its pill at 360 x 740').toBeGreaterThanOrEqual(4);
    // The titles of the three plans and their counts are 12 px or more at 360 too.
    for (const word of [fr.screens.top, fr.screens.front, fr.screens.side]) {
      const found = sized(r, word);
      expect(found.length, `${word} is written`).toBeGreaterThan(0);
      for (const size of found) expect(size * layout.pixels, `${word} at 360 x 740`).toBeGreaterThanOrEqual(12);
    }
    const counts = r.calls.filter((call) => call.method === 'text' && ['1', '2', '3'].includes(call.args[0] as string));
    expect(counts.length, 'counts are stamped in the plans').toBeGreaterThan(0);
    for (const call of counts) expect((call.args[3] as number) * layout.pixels, `count ${call.args[0]} at 360 x 740`).toBeGreaterThanOrEqual(12);
    game.dispose();
  });

  it('never makes a 2D cell smaller than on the old box, on a stage of 336 x 344 and in a split screen', () => {
    // Asserted on the stage (the usable stage, CSS pixels), not on the page size around it.
    for (const stage of [{ width: 336, height: 344 }, { width: 336, height: 296 }] as const) {
      const shape = placeUpright(stage, VIEW.width, null, true).shape;
      const oldScale = Math.min(stage.width / VIEW.width, (stage.height - 52) / VIEW.height);
      const oldCell = 56 * oldScale;
      for (const layers of [false, true] as const) {
        const layout = makeLayout(shape, layers);
        expect(layout.cellSize * layout.pixels, `${stage.width} x ${stage.height} stage, layers ${layers}`).toBeGreaterThanOrEqual(oldCell - 1e-9);
        // The board and its frame take the width of the field, less their frame: centred in what is left.
        expect(layout.boardRect.width + 16, `${stage.width} x ${stage.height} board with frame`).toBeLessThanOrEqual(layout.stageRect.width + 1e-9);
        expect(layout.boardRect.x - 8, `${stage.width} x ${stage.height} board left`).toBeGreaterThanOrEqual(layout.stageRect.x - 1e-9);
      }
      // The layer row is reserved only when shown: without layer buttons there is no row to reserve.
      expect(makeLayout(shape, false).buttons.layer0.height, `${stage.height} layer row hidden`).toBe(0);
      expect(makeLayout(shape, true).buttons.layer0.height, `${stage.height} layer row shown`).toBeGreaterThan(0);
    }
  });
});
