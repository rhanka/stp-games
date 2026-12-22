import { describe, expect, it } from 'vitest';
import { createRecordingRenderer, testTheme } from '../../core/testing';
import { createRandom } from '../../core/random';
import type { Color } from '../../gl/types';
import { boardGeom } from './layout';
import { levelById } from './levels';
import { createRun, colOf, isRipe, RIPE_AGE, rowOf, type SpecialKind } from './rules';
import { createPalette, drawBoard, drawFruit2D, type DisplayFruit } from './view';
import { en, fr } from './texts';
import verger from './index';

const palette = createPalette(testTheme);

function polyPoints(special: SpecialKind): number[][][] {
  const r = createRecordingRenderer({ width: 400, height: 400 });
  drawFruit2D(r, palette, 0, special, 200, 200, 100, 1, 1);
  return r.calls.flatMap((call) =>
    call.method === 'poly'
      ? [Array.from({ length: call.args[0].length / 2 }, (_, i) => [call.args[0][i * 2], call.args[0][i * 2 + 1]])]
      : [],
  );
}

describe('arrow fruit', () => {
  it('is named for the arrow it draws, in French and in English', () => {
    expect(fr.msgSpecialLine).toContain('fléché');
    expect(fr.msgSpecialColumn).toContain('fléché');
    expect(fr.msgSpecialLine).not.toContain('rayé');
    expect(fr.msgSpecialColumn).not.toContain('rayé');
    expect(en.msgSpecialLine).toContain('Arrow');
    expect(en.msgSpecialColumn).not.toContain('Striped');
    expect(verger.meta.rules.join('\n')).toContain('fruit fléché');
  });

  it('draws arrowheads sticking out of the fruit, left and right for a row', () => {
    // s = 100 * 0.34 = 34; tips must reach past 1.3 * s on each side.
    const points = polyPoints('row').flat();
    expect(Math.max(...points.map(([x]) => x))).toBeGreaterThan(200 + 1.3 * 34);
    expect(Math.min(...points.map(([x]) => x))).toBeLessThan(200 - 1.3 * 34);
    const colPoints = polyPoints('col').flat();
    expect(Math.max(...colPoints.map(([, y]) => y))).toBeGreaterThan(200 + 1.3 * 34);
    expect(Math.min(...colPoints.map(([, y]) => y))).toBeLessThan(200 - 1.3 * 34);
  });
});

const sameColor = (a: Color, b: Color) => a.length === b.length && a.every((v, i) => v === b[i]);

function fruitCalls(type: number) {
  const r = createRecordingRenderer({ width: 400, height: 400 });
  drawFruit2D(r, palette, type, 'none', 200, 200, 100, 1, 1);
  return r;
}

describe('fruit drawings', () => {
  it('gives every fruit kind a different silhouette', () => {
    const signatures = new Set<string>();
    for (let type = 0; type < 6; type++) {
      const r = fruitCalls(type);
      const num = (n: unknown) => Number(n).toFixed(1);
      const signature = r.calls
        .map((call) => {
          // Geometry only: colours must not make identical silhouettes look distinct.
          if (call.method === 'poly') return `poly:${call.args[0].map(num).join(',')}`;
          if (call.method === 'rect') return `rect:${call.args.slice(0, 4).map(num).join(',')}`;
          if (call.method === 'circle') return `circle:${call.args.slice(0, 3).map(num).join(',')}`;
          if (call.method === 'line') return `line:${call.args.slice(0, 5).map(num).join(',')}`;
          return call.method;
        })
        .join('|');
      expect(signatures.has(signature), `type ${type} duplicates another silhouette`).toBe(false);
      signatures.add(signature);
    }
    expect(signatures.size).toBe(6);
  });

  it('draws the strawberry calyx convex and symmetric', () => {
    const r = fruitCalls(3);
    const calyx = r.calls.find((call) => call.method === 'poly' && sameColor(call.args[1], palette.leaf));
    expect(calyx).toBeDefined();
    const flat = calyx?.method === 'poly' ? calyx.args[0] : [];
    const pts = Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2], flat[i * 2 + 1]]);
    const crosses = pts.map((p, i) => {
      const q = pts[(i + 1) % pts.length];
      const s = pts[(i + 2) % pts.length];
      return (q[0] - p[0]) * (s[1] - q[1]) - (q[1] - p[1]) * (s[0] - q[0]);
    });
    expect(crosses.every((c) => c >= -1e-9) || crosses.every((c) => c <= 1e-9)).toBe(true);
    for (const [x, y] of pts) {
      expect(pts.some(([mx, my]) => Math.abs(mx - (400 - x)) < 0.01 && Math.abs(my - y) < 0.01)).toBe(true);
    }
  });

  it('keeps the gold ripe mark inside its fruit cell', () => {
    const state = createRun(levelById(4), createRandom(5));
    state.fruit.forEach((f, cell) => {
      if (f && cell % 2 === 0) f.born = -RIPE_AGE - 1;
    });
    const display: DisplayFruit[] = state.fruit.flatMap((f, cell) =>
      f
        ? [{ id: f.id, type: f.type, special: f.special, x: colOf(state, cell) + 0.5, y: rowOf(state, cell) + 0.5, scale: 1, alpha: 1, ripe: isRipe(state, f) }]
        : [],
    );
    const carriers = new Set(display.filter((f) => f.ripe).map((f) => f.id));
    expect(carriers.size).toBeGreaterThan(0);
    const r = createRecordingRenderer({ width: 360, height: 540 });
    const geom = boardGeom(state.cols, state.rows);
    drawBoard(r, palette, state, display, geom, {
      selected: new Set(),
      cursor: -1,
      hint: new Set(),
      hintPulse: 0,
      pressedCell: -1,
    });
    const leafPolys = r.calls.filter((call) => call.method === 'poly' && sameColor(call.args[1], palette.gold));
    expect(leafPolys).toHaveLength(carriers.size);
    const cellOfId = new Map(state.fruit.flatMap((f, cell) => (f ? [[f.id, cell]] : [])));
    const covered = new Set<number>();
    for (const call of leafPolys) {
      const flat = (call as Extract<typeof call, { method: 'poly' }>).args[0];
      const pts = Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2], flat[i * 2 + 1]]);
      const containing = state.fruit.flatMap((f, cell) => {
        if (!f) return [];
        const x0 = geom.originX + colOf(state, cell) * geom.cell;
        const y0 = geom.originY + rowOf(state, cell) * geom.cell;
        return pts.every(([x, y]) => x >= x0 && x <= x0 + geom.cell && y >= y0 && y <= y0 + geom.cell) ? [cell] : [];
      });
      expect(containing).toHaveLength(1);
      covered.add(state.fruit[containing[0]]?.id as number);
    }
    expect(covered).toEqual(carriers);
    expect([...cellOfId.values()].length).toBeGreaterThan(0);
  });
});
