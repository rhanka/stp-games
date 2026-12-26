import { describe, expect, it } from 'vitest';
import type { GameShape, Rect } from '../../core/contract';
import { createRandom } from '../../core/random';
import {
  advance,
  checkTutorial,
  createRecordingRenderer,
  createTestContext,
  frenchFaults,
  tap,
} from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { placeBoard, placeWide } from '../../shell/placeBoard';
import gameModule from './index';
import { CONTROL_IDS, makeLayout, MIN_HIT, WIDE_HEIGHT } from './layout';
import {
  CELL_COUNT,
  cellIdx,
  decodeProgress,
  decodeSave,
  encodeProgress,
  encodeSave,
  GRID,
  hWallBit,
  isWallBetween,
  MAX_CHALKS,
  MAX_FLINTS,
  sentryAt,
  solveVault,
  starsForVault,
  TUTORIAL_EMPTY,
  VAULTS,
  vaultsOfLevel,
  WALL_COUNT,
} from './rules';
import { texts } from './texts';

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function centerOf(r: Rect): { x: number; y: number } {
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

function verifyPath(vaultIdx: number, path: readonly number[]): void {
  const vault = VAULTS[vaultIdx];
  let pos = vault.start;
  let nextSwitch = 0;
  let phase: 0 | 1 = 0;
  for (let i = 0; i < path.length; i++) {
    const next = path[i];
    const nextP = (1 - phase) as 0 | 1;
    if (next !== pos) {
      expect(isWallBetween(vault, pos, next), `vault ${vaultIdx} step ${i}: wall ${pos}->${next}`).toBe(false);
    }
    expect(sentryAt(vault, next, nextP), `vault ${vaultIdx} step ${i}: beam at ${next} phase ${nextP}`).toBe(-1);
    pos = next;
    phase = nextP;
    if (nextSwitch < vault.switches.length && vault.switches[nextSwitch] === pos) {
      nextSwitch++;
    }
  }
  expect(nextSwitch, `vault ${vaultIdx} switches`).toBe(vault.switches.length);
  expect(pos, `vault ${vaultIdx} exit`).toBe(vault.exit);
}

describe('le-labyrinthe-de-memoire rules', () => {
  it('proves every 4x4 vault is solvable with a verified step sequence', () => {
    for (const vault of VAULTS) {
      expect(vault.vWalls.length).toBe(GRID);
      expect(vault.hWalls.length).toBe(GRID - 1);
      for (const row of vault.vWalls) expect(row.length).toBe(GRID - 1);
      for (const row of vault.hWalls) expect(row.length).toBe(GRID);

      const sol = solveVault(vault);
      expect(sol, `vault ${vault.index} (${vault.level})`).not.toBeNull();
      expect(sol!.length).toBeGreaterThan(0);
      verifyPath(vault.index, sol!.path);
    }
  });

  it('has 4 distinct 4x4 vaults per level', () => {
    expect(vaultsOfLevel('facile').length).toBe(4);
    expect(vaultsOfLevel('moyen').length).toBe(4);
    expect(vaultsOfLevel('difficile').length).toBe(4);
    const names = new Set(VAULTS.map((v) => v.nameIndex));
    expect(names.size).toBe(VAULTS.length);
  });

  it('awards star bonus for unused flints', () => {
    expect(starsForVault(0)).toBe(3);
    expect(starsForVault(1)).toBe(2);
    expect(starsForVault(2)).toBe(1);
    expect(MAX_FLINTS).toBe(2);
    expect(MAX_CHALKS).toBe(2);
  });

  it('roundtrips saves cleanly and rejects damaged, out-of-range or prototype-polluted payloads', () => {
    const sample = {
      level: 'moyen' as const,
      roundVaults: [4, 5, 6] as const,
      stagePos: 1,
      pos: cellIdx(2, 2),
      nextSwitch: 1,
      sentryPhase: 1 as const,
      flintsLeft: 1,
      chalksLeft: 2,
      steps: 7,
      totalSteps: 19,
      totalStars: 3,
      phase: 'walk' as const,
      flashLeft: 0,
      knownWallsLo: 0x15,
      knownWallsHi: 0x20,
      knownSentries: 1,
      chalksMask: 1 << cellIdx(2, 2),
      visitedMask: (1 << cellIdx(2, 2)) | (1 << cellIdx(1, 2)),
      undo: [{ pos: cellIdx(1, 2), nextSwitch: 0, sentryPhase: 0 as const, steps: 6 }],
    };
    const encoded = encodeSave(sample);
    expect(decodeSave(encoded)).toEqual(sample);
    expect(decodeSave(TUTORIAL_EMPTY)).not.toBeNull();
    expect(decodeSave('m1/__proto__/0,1,2/0/0/0/0/2/2/0/0/0/w/0/0/0/0/0/1/')).toBeNull();
    expect(decodeSave('m1/constructor/0,1,2/0/0/0/0/2/2/0/0/0/w/0/0/0/0/0/1/')).toBeNull();
    expect(decodeSave('m1/facile/0,0,1/0/0/0/0/2/2/0/0/0/w/0/0/0/0/0/1/')).toBeNull();
    expect(decodeSave('m1/facile/0,1,12/0/0/0/0/2/2/0/0/0/w/0/0/0/0/0/1/')).toBeNull();
    expect(decodeSave('m1/facile/0,1,2/0/16/0/0/2/2/0/0/0/w/0/0/0/0/0/1/')).toBeNull();
    expect(decodeSave('m1/facile/0,1,2/0/0/0/0/2/2/0/0/0/w/0/1000/0/0/0/1/')).toBeNull();
    expect(decodeSave('bad')).toBeNull();
  });

  it('roundtrips progress cleanly', () => {
    const prog = { bestFacile: 9, bestMoyen: 6, bestDifficile: 3 };
    expect(decodeProgress(encodeProgress(prog))).toEqual(prog);
    expect(decodeProgress('invalid')).toEqual({ bestFacile: 0, bestMoyen: 0, bestDifficile: 0 });
  });

  it('passes the tutorial check by touch and skip', () => {
    expect(checkTutorial(gameModule)).toEqual([]);
  });

  it('creates a reproducible seeded round regardless of resize', () => {
    const rnd1 = createRandom(42);
    const rnd2 = createRandom(42);
    const g1 = gameModule.create({ random: rnd1, options: { niveau: 'facile', vue: '2d' } });
    const g2 = gameModule.create({ random: rnd2, options: { niveau: 'facile', vue: '2d' } });
    g1.fit!({ width: 866, height: 480, wide: true, over: { left: 0, right: 0 } });
    g1.fit!({ width: 336, height: 260, wide: false, over: { left: 0, right: 0 } });
    expect(g1.chapter!.value).toEqual(g2.chapter!.value);
    expect(decodeSave(g1.saves!.value)!.roundVaults).toEqual(decodeSave(g2.saves!.value)!.roundVaults);
    g1.dispose();
    g2.dispose();
  });

  it('keeps the status toast and buttons outside the playable grid with >= 44 CSS px targets on all small stages', () => {
    const cases: { name: string; shape: GameShape; scale: number; toast: Rect; help: Rect | null }[] = [
      {
        name: '336x260',
        shape: { width: 336, height: 260, wide: false, over: { left: 0, right: 0 } },
        scale: 1,
        toast: { x: 0, y: 0, width: 336, height: 50 },
        help: null,
      },
      {
        name: '360x500',
        shape: { width: 360, height: 500, wide: false, over: { left: 0, right: 0 } },
        scale: 1,
        toast: { x: 0, y: 0, width: 360, height: 50 },
        help: null,
      },
      ...([[568, 236], [740, 276]] as const).map(([width, height]) => {
        const placed = placeWide({ width, height }, WIDE_HEIGHT, null, true);
        return {
          name: `${width}x${height} (placeWide)`,
          shape: placed.shape,
          scale: placed.scale,
          toast: { x: 0, y: 0, width: 240 / placed.scale, height: placed.shape.over.left },
          help: { x: (width - 48) / placed.scale, y: 0, width: 48 / placed.scale, height: 56 / placed.scale },
        };
      }),
      {
        name: '568x236 (direct)',
        shape: { width: 568, height: 236, wide: true, over: { left: 0, right: 0 } },
        scale: 1,
        toast: { x: 0, y: 0, width: 240, height: 174 },
        help: { x: 520, y: 0, width: 48, height: 56 },
      },
      {
        name: '740x276 (direct)',
        shape: { width: 740, height: 276, wide: true, over: { left: 0, right: 0 } },
        scale: 1,
        toast: { x: 0, y: 0, width: 240, height: 174 },
        help: { x: 692, y: 0, width: 48, height: 56 },
      },
    ];

    for (const c of cases) {
      const layout = makeLayout(c.shape);
      expect(overlaps(layout.boardRect, c.toast), `${c.name}: toast overlaps board`).toBe(false);
      if (c.help) expect(overlaps(layout.boardRect, c.help), `${c.name}: help overlaps board`).toBe(false);
      expect(layout.cellSize * c.scale, `${c.name}: cell CSS px`).toBeGreaterThanOrEqual(MIN_HIT);

      for (const rect of layout.cellRects) {
        expect(rect.x, `${c.name}: cell x`).toBeGreaterThanOrEqual(-0.01);
        expect(rect.y, `${c.name}: cell y`).toBeGreaterThanOrEqual(-0.01);
        expect(rect.x + rect.width, `${c.name}: cell right`).toBeLessThanOrEqual(c.shape.width + 0.01);
        expect(rect.y + rect.height, `${c.name}: cell bottom`).toBeLessThanOrEqual(c.shape.height + 0.01);
      }

      for (const id of CONTROL_IDS) {
        const btn = layout.buttons[id];
        expect(btn.width * c.scale, `${c.name}: ${id} width`).toBeGreaterThanOrEqual(MIN_HIT);
        expect(btn.height * c.scale, `${c.name}: ${id} height`).toBeGreaterThanOrEqual(MIN_HIT);
        expect(btn.x, `${c.name}: ${id} x`).toBeGreaterThanOrEqual(-0.01);
        expect(btn.y, `${c.name}: ${id} y`).toBeGreaterThanOrEqual(-0.01);
        expect(btn.x + btn.width, `${c.name}: ${id} right`).toBeLessThanOrEqual(c.shape.width + 0.01);
        expect(btn.y + btn.height, `${c.name}: ${id} bottom`).toBeLessThanOrEqual(c.shape.height + 0.01);
        expect(overlaps(btn, layout.boardRect), `${c.name}: ${id} overlaps board`).toBe(false);
        expect(overlaps(btn, c.toast), `${c.name}: ${id} overlaps toast`).toBe(false);
        if (c.help) expect(overlaps(btn, c.help), `${c.name}: ${id} overlaps help`).toBe(false);
      }
    }
  });

  it('fits default 3D with a top-down camera to the playable rect and keeps Undo off the bottom-right cell at 336x260', () => {
    const shape: GameShape = { width: 336, height: 260, wide: false, over: { left: 0, right: 0 } };
    const layout = makeLayout(shape);
    const did: string[] = [];
    const game = gameModule.create(
      createTestContext({
        seed: 1,
        meta: gameModule.meta,
        options: { niveau: 'facile', vue: '3d' },
        prepared: TUTORIAL_EMPTY,
        did: (a) => did.push(a),
      }),
    );
    game.fit!(shape);
    const r3 = createRecordingRenderer3D({ width: shape.width, height: shape.height });
    r3.record(game);
    const area = r3.camera!.views[0].area;
    expect(area.x).toBeCloseTo(layout.gridRect.x, 4);
    expect(area.y).toBeCloseTo(layout.gridRect.y, 4);
    expect(area.width).toBeCloseTo(layout.gridRect.width, 4);
    expect(area.height).toBeCloseTo(layout.gridRect.height, 4);

    // Move once so Undo is enabled, then tap the bottom-right cell; Undo must not fire.
    const stepPt = centerOf(layout.cellRects[1]);
    tap(game, stepPt.x, stepPt.y);
    expect(did).toEqual(['step']);
    const br = centerOf(layout.cellRects[layout.cellRects.length - 1]);
    tap(game, br.x, br.y);
    expect(did).not.toContain('undo');
    game.dispose();
  });

  it('draws numbered switch plates in default 3D during the flash', () => {
    const shape: GameShape = { width: 336, height: 260, wide: false, over: { left: 0, right: 0 } };
    const game = gameModule.create(
      createTestContext({ seed: 1, meta: gameModule.meta, options: { niveau: 'facile', vue: '3d' } }),
    );
    game.fit!(shape);
    const r3 = createRecordingRenderer3D({ width: shape.width, height: shape.height });
    r3.record(game);
    const r = createRecordingRenderer({ width: shape.width, height: shape.height });
    game.render(r);
    expect(r.texts()).toContain('1');
    game.dispose();
  });

  it('resolves tutorial highlights against the current layout and 3D camera', () => {
    const shapes: GameShape[] = [
      { width: 336, height: 260, wide: false, over: { left: 0, right: 0 } },
      { width: 360, height: 500, wide: false, over: { left: 0, right: 0 } },
      placeWide({ width: 568, height: 236 }, WIDE_HEIGHT, null, true).shape,
      placeWide({ width: 740, height: 276 }, WIDE_HEIGHT, null, true).shape,
    ];
    for (const vue of ['2d', '3d'] as const) {
      for (const shape of shapes) {
        const game = gameModule.create(
          createTestContext({
            seed: 1,
            meta: gameModule.meta,
            options: { niveau: 'facile', vue },
            prepared: TUTORIAL_EMPTY,
          }),
        );
        game.fit!(shape);
        const layout = makeLayout(shape);
        const steps = gameModule.meta.tutorial!;
        const rCell = game.target3d!(steps[0].target!)!;
        const rFlint = game.target3d!(steps[1].target!)!;
        const rChalk = game.target3d!(steps[2].target!)!;
        const rUndo = game.target3d!(steps[3].target!)!;
        expect(rCell.x).toBeCloseTo(layout.cellRects[1].x, 2);
        expect(rCell.y).toBeCloseTo(layout.cellRects[1].y, 2);
        expect(rCell.width).toBeCloseTo(layout.cellRects[1].width, 2);
        expect(rCell.height).toBeCloseTo(layout.cellRects[1].height, 2);
        expect(rFlint).toEqual(layout.buttons.flint);
        expect(rChalk).toEqual(layout.buttons.chalk);
        expect(rUndo).toEqual(layout.buttons.undo);
        game.dispose();
      }
    }
  });

  it('checkpoints remaining flash time while counting down and on dispose', () => {
    const game = gameModule.create(
      createTestContext({ seed: 1, meta: gameModule.meta, options: { niveau: 'facile', vue: '2d' } }),
    );
    const start = decodeSave(game.saves!.value)!;
    expect(start.phase).toBe('flash');
    advance(game, 1.2);
    const mid = decodeSave(game.saves!.value)!;
    expect(mid.phase).toBe('flash');
    expect(mid.flashLeft).toBeGreaterThan(0);
    expect(mid.flashLeft).toBeLessThan(start.flashLeft - 1.0);
    game.dispose();
    const afterDispose = decodeSave(game.saves!.value)!;
    expect(afterDispose.flashLeft).toBeLessThanOrEqual(mid.flashLeft);
  });

  it('renders discovered horizontal walls in the dark in both 2D and 3D', () => {
    // Vault 0 has hWalls[0][2] === '#' between (2, 0)=2 and (2, 1)=6.
    const saved = 'm1/facile/0,1,2/0/2/0/0/2/2/0/0/0/w/0/0/0/0/0/4/';
    const shape: GameShape = { width: 360, height: 500, wide: false, over: { left: 0, right: 0 } };
    const layout = makeLayout(shape);
    const targetPt = centerOf(layout.cellRects[cellIdx(2, 1)]);

    // 2D check
    const g2 = gameModule.create(
      createTestContext({ seed: 1, meta: gameModule.meta, options: { niveau: 'facile', vue: '2d' }, prepared: saved }),
    );
    g2.fit!(shape);
    const r = createRecordingRenderer({ width: shape.width, height: shape.height });
    g2.render(r);
    const rectsBefore = r.calls.filter((c) => c.method === 'rect').length;
    tap(g2, targetPt.x, targetPt.y);
    advance(g2, 0.5);
    const s2 = decodeSave(g2.saves!.value)!;
    expect((s2.knownWallsHi & (1 << (hWallBit(2, 0) - WALL_COUNT))) !== 0).toBe(true);
    r.reset();
    g2.render(r);
    expect(r.calls.filter((c) => c.method === 'rect').length).toBeGreaterThanOrEqual(rectsBefore + 2);
    g2.dispose();

    // 3D check
    const g3 = gameModule.create(
      createTestContext({ seed: 1, meta: gameModule.meta, options: { niveau: 'facile', vue: '3d' }, prepared: saved }),
    );
    g3.fit!(shape);
    const r3 = createRecordingRenderer3D({ width: shape.width, height: shape.height });
    const boxesBefore = r3.record(g3).shapes('roundedBox').length;
    tap(g3, targetPt.x, targetPt.y);
    advance(g3, 0.5);
    expect(r3.record(g3).shapes('roundedBox').length).toBeGreaterThanOrEqual(boxesBefore + 2);
    g3.dispose();
  });

  it('displays remembered sentry beams for the upcoming beat in both 2D and 3D', () => {
    // Vault 1 has sentry { cells: [8, 9], phase: 1 }. From pos=12 (phase=0), stepping to 8 hits phase 1.
    const saved = 'm1/facile/1,0,2/0/12/0/0/2/2/0/0/0/w/0/0/0/0/0/1000/';
    const shape: GameShape = { width: 360, height: 500, wide: false, over: { left: 0, right: 0 } };
    const layout = makeLayout(shape);
    const beamPt = centerOf(layout.cellRects[8]);
    const waitPt = centerOf(layout.cellRects[12]);

    // 2D check
    const g2 = gameModule.create(
      createTestContext({ seed: 1, meta: gameModule.meta, options: { niveau: 'facile', vue: '2d' }, prepared: saved }),
    );
    g2.fit!(shape);
    const r = createRecordingRenderer({ width: shape.width, height: shape.height });
    g2.render(r);
    expect(r.texts()).not.toContain('II');
    tap(g2, beamPt.x, beamPt.y);
    advance(g2, 0.5);
    r.reset();
    g2.render(r);
    expect(r.texts()).toContain('II');
    // Wait one beat: upcoming beat flips to 0, so phase II warning hides.
    tap(g2, waitPt.x, waitPt.y);
    r.reset();
    g2.render(r);
    expect(r.texts()).not.toContain('II');
    g2.dispose();

    // 3D check
    const g3 = gameModule.create(
      createTestContext({ seed: 1, meta: gameModule.meta, options: { niveau: 'facile', vue: '3d' }, prepared: saved }),
    );
    g3.fit!(shape);
    const r3 = createRecordingRenderer3D({ width: shape.width, height: shape.height });
    const baseBoxes = r3.record(g3).shapes('roundedBox').length;
    tap(g3, beamPt.x, beamPt.y);
    advance(g3, 0.5);
    expect(r3.record(g3).shapes('roundedBox').length).toBeGreaterThan(baseBoxes);
    r.reset();
    g3.render(r);
    expect(r.texts()).toContain('II');
    tap(g3, waitPt.x, waitPt.y);
    expect(r3.record(g3).shapes('roundedBox').length).toBe(baseBoxes);
    r.reset();
    g3.render(r);
    expect(r.texts()).not.toContain('II');
    g3.dispose();
  });

  it('uses gender-neutral French completion text for every vault name', () => {
    for (const name of texts.stageNames) {
      const msg = texts.status.stageClear(name, 3);
      expect(msg).not.toContain('franchie');
      expect(msg).toContain('Passage réussi');
    }
    expect(frenchFaults(texts)).toEqual([]);
  });

  it('uses 4x4 vaults on every screen size, never changes the round on resize, and keeps cells >= 44 CSS px at 320x500', () => {
    const flatPhone = placeWide({ width: 568, height: 236 }, WIDE_HEIGHT, null, true).shape;
    const wideDesktop: GameShape = { width: 866, height: 480, wide: true, over: { left: 0, right: 0 } };
    const upright: GameShape = { width: 320, height: 500, wide: false, over: { left: 0, right: 0 } };
    const defaultView: GameShape = { width: 336, height: 260, wide: false, over: { left: 0, right: 0 } };
    const placedUpright = placeBoard({ width: 320, height: 500 }, { width: 336, height: 260 });
    const stepTarget = gameModule.meta.tutorial![0].target!;

    for (const niveau of ['facile', 'moyen', 'difficile'] as const) {
      const game = gameModule.create(
        createTestContext({ seed: 7, meta: gameModule.meta, options: { niveau, vue: '2d' } }),
      );
      const initial = decodeSave(game.saves!.value)!;
      expect(VAULTS[initial.roundVaults[0]].vWalls.length, `${niveau}: 4x4 grid`).toBe(GRID);

      game.fit!(flatPhone);
      expect(decodeSave(game.saves!.value)!.roundVaults).toEqual(initial.roundVaults);
      game.fit!(wideDesktop);
      expect(decodeSave(game.saves!.value)!.roundVaults).toEqual(initial.roundVaults);

      game.fit!(upright);
      expect(decodeSave(game.saves!.value)!.roundVaults).toEqual(initial.roundVaults);
      const uprightCell = game.target3d!(stepTarget)!;
      expect(uprightCell.width, `${niveau}: 320x500 cell width`).toBeGreaterThanOrEqual(MIN_HIT);
      expect(uprightCell.height, `${niveau}: 320x500 cell height`).toBeGreaterThanOrEqual(MIN_HIT);
      expect(makeLayout(upright).cellSize, `${niveau}: 320x500 layout cell`).toBeGreaterThanOrEqual(MIN_HIT);

      game.fit!(defaultView);
      const viewCell = game.target3d!(stepTarget)!;
      expect(viewCell.width * placedUpright.scale, `${niveau}: 336x260@320x500 cell width`).toBeGreaterThanOrEqual(MIN_HIT);
      expect(viewCell.height * placedUpright.scale, `${niveau}: 336x260@320x500 cell height`).toBeGreaterThanOrEqual(MIN_HIT);
      game.dispose();
    }

    const old5x5Pos = 'm1/facile/0,1,2/0/24/0/0/2/2/0/0/0/w/0/0/0/0/0/1/';
    expect(decodeSave(old5x5Pos)).toBeNull();
    const gOld = gameModule.create(
      createTestContext({ seed: 7, meta: gameModule.meta, options: { niveau: 'facile', vue: '2d' }, prepared: old5x5Pos }),
    );
    expect(VAULTS[decodeSave(gOld.saves!.value)!.roundVaults[0]].vWalls.length).toBe(GRID);
    gOld.dispose();
  });

  it('keeps cells and buttons >= 44 CSS px and non-overlapping across swept stage sizes', () => {
    for (let w = 320; w <= 1280; w += 40) {
      // From 240 up: no stage of a phone laid flat is lower (568 x 320 gives 236, tried by name above).
      for (let h = 240; h <= 900; h += 40) {
        const wide = w / h >= 1.2;
        // A flat stage narrower than 544 does not exist: the smallest phone laid flat is 568 wide.
        if (wide && h < 260 && w < 544) continue;
        const placed = wide ? placeWide({ width: w, height: h }, WIDE_HEIGHT, null, true) : null;
        const shape: GameShape = placed ? placed.shape : { width: w, height: h, wide: false, over: { left: 0, right: 0 } };
        const scale = placed ? placed.scale : 1;
        const toastCssW = wide ? Math.min(296, Math.max(240, w * 0.24)) : w;
        const minBoard = 4 * MIN_HIT + 4;
        if (wide && w - toastCssW < minBoard && (h < 56 + minBoard || w - toastCssW - 48 < minBoard)) {
          continue;
        }
        const label = `${w}x${h} (${wide ? 'wide' : 'upright'})`;
        const toast: Rect = wide
          ? { x: 0, y: 0, width: toastCssW / scale, height: shape.over.left }
          : { x: 0, y: 0, width: w, height: 50 };
        const help: Rect | null = wide
          ? { x: (w - 48) / scale, y: 0, width: 48 / scale, height: 56 / scale }
          : null;

        const layout = makeLayout(shape);
        expect(layout.cellSize * scale, `${label}: cell size`).toBeGreaterThanOrEqual(MIN_HIT - 0.01);
        expect(overlaps(layout.boardRect, toast), `${label}: board overlaps toast`).toBe(false);
        if (help) expect(overlaps(layout.boardRect, help), `${label}: board overlaps help`).toBe(false);

        for (let i = 0; i < layout.cellRects.length; i++) {
          const cell = layout.cellRects[i];
          expect(cell.width * scale, `${label}: cell ${i} width`).toBeGreaterThanOrEqual(MIN_HIT - 0.01);
          expect(cell.height * scale, `${label}: cell ${i} height`).toBeGreaterThanOrEqual(MIN_HIT - 0.01);
          expect(cell.x, `${label}: cell ${i} left`).toBeGreaterThanOrEqual(-0.01);
          expect(cell.y, `${label}: cell ${i} top`).toBeGreaterThanOrEqual(-0.01);
          expect(cell.x + cell.width, `${label}: cell ${i} right`).toBeLessThanOrEqual(shape.width + 0.01);
          expect(cell.y + cell.height, `${label}: cell ${i} bottom`).toBeLessThanOrEqual(shape.height + 0.01);
          expect(overlaps(cell, toast), `${label}: cell ${i} overlaps toast`).toBe(false);
          if (help) expect(overlaps(cell, help), `${label}: cell ${i} overlaps help`).toBe(false);
        }

        for (let i = 0; i < CONTROL_IDS.length; i++) {
          const id = CONTROL_IDS[i];
          const btn = layout.buttons[id];
          expect(btn.width * scale, `${label}: ${id} width`).toBeGreaterThanOrEqual(MIN_HIT - 0.01);
          expect(btn.height * scale, `${label}: ${id} height`).toBeGreaterThanOrEqual(MIN_HIT - 0.01);
          expect(btn.x, `${label}: ${id} left`).toBeGreaterThanOrEqual(-0.01);
          expect(btn.y, `${label}: ${id} top`).toBeGreaterThanOrEqual(-0.01);
          expect(btn.x + btn.width, `${label}: ${id} right`).toBeLessThanOrEqual(shape.width + 0.01);
          expect(btn.y + btn.height, `${label}: ${id} bottom`).toBeLessThanOrEqual(shape.height + 0.01);
          expect(overlaps(btn, layout.boardRect), `${label}: ${id} overlaps board`).toBe(false);
          expect(overlaps(btn, toast), `${label}: ${id} overlaps toast`).toBe(false);
          if (help) expect(overlaps(btn, help), `${label}: ${id} overlaps help`).toBe(false);
          for (let j = i + 1; j < CONTROL_IDS.length; j++) {
            expect(overlaps(btn, layout.buttons[CONTROL_IDS[j]]), `${label}: ${id} overlaps ${CONTROL_IDS[j]}`).toBe(false);
          }
        }
      }
    }

    const p544 = placeWide({ width: 544, height: 236 }, WIDE_HEIGHT, null, true);
    const l544 = makeLayout(p544.shape);
    expect(l544.cellRects.length).toBe(CELL_COUNT);
    expect(l544.cellSize * p544.scale).toBeGreaterThanOrEqual(MIN_HIT - 0.01);

    const p1024 = placeWide({ width: 1024, height: 768 }, WIDE_HEIGHT, null, true);
    const l1024 = makeLayout(p1024.shape);
    const toast1024: Rect = { x: 0, y: 0, width: Math.min(296, Math.max(240, 1024 * 0.24)) / p1024.scale, height: p1024.shape.over.left };
    expect(overlaps(l1024.boardRect, toast1024)).toBe(false);

    const p800 = placeWide({ width: 800, height: 480 }, WIDE_HEIGHT, null, true);
    const l800 = makeLayout(p800.shape);
    const g3 = gameModule.create(createTestContext({ seed: 1, meta: gameModule.meta, options: { niveau: 'facile', vue: '3d' } }));
    g3.fit!(p800.shape);
    const r3 = createRecordingRenderer3D({ width: p800.shape.width, height: p800.shape.height });
    r3.record(g3);
    const area800 = r3.camera!.views[0].area;
    const isFullStage =
      Math.abs(area800.x) < 1e-4 &&
      Math.abs(area800.y) < 1e-4 &&
      Math.abs(area800.width - p800.shape.width) < 1e-4 &&
      Math.abs(area800.height - p800.shape.height) < 1e-4;
    const isGridRect =
      Math.abs(area800.x - l800.gridRect.x) < 1e-4 &&
      Math.abs(area800.y - l800.gridRect.y) < 1e-4 &&
      Math.abs(area800.width - l800.gridRect.width) < 1e-4 &&
      Math.abs(area800.height - l800.gridRect.height) < 1e-4;
    expect(isFullStage || isGridRect).toBe(true);
    const cell800 = g3.target3d!(gameModule.meta.tutorial![0].target!)!;
    expect(cell800.width * p800.scale).toBeGreaterThanOrEqual(MIN_HIT - 0.01);
    expect(cell800.height * p800.scale).toBeGreaterThanOrEqual(MIN_HIT - 0.01);
    expect(cell800.x).toBeGreaterThanOrEqual(l800.gridRect.x - 1);
    expect(cell800.y).toBeGreaterThanOrEqual(l800.gridRect.y - 1);
    expect(cell800.x + cell800.width).toBeLessThanOrEqual(l800.gridRect.x + l800.gridRect.width + 1);
    expect(cell800.y + cell800.height).toBeLessThanOrEqual(l800.gridRect.y + l800.gridRect.height + 1);
    g3.dispose();
  });
});
