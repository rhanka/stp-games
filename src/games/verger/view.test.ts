import { describe, expect, it } from 'vitest';
import { createRecordingRenderer, testTheme } from '../../core/testing';
import { createPalette, drawFruit2D } from './view';
import type { SpecialKind } from './rules';
import { en, fr } from './texts';
import verger from './index';

const palette = createPalette(testTheme);

function polyPoints(special: SpecialKind): number[][] {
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
