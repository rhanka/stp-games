import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PARIS_POINTS } from '../places/parisPoints';
import { auditRoute, kartLine, kartLonLat, lambertLonLat, type RouteAudit } from './kart';

describe('published kart line over IGN', () => {
  it('inverts Lambert-93 and keeps every published point', () => {
    const paris = lambertLonLat(651082.40003916, 6863392.10463728);
    expect(paris[0]).toBeCloseTo(2.3331464, 6);
    expect(paris[1]).toBeCloseTo(48.8686981, 6);
    const [lon, lat] = kartLonLat(0, 0);
    expect(lon).toBeCloseTo(2.331, 2);
    expect(lat).toBeCloseTo(48.870, 2);
    expect(kartLine).toHaveLength(PARIS_POINTS.length);
  });

  it('measures past the outer edge of the road and closes runs over the lap seam', () => {
    const audit = auditRoute([[0, 5], [2, 2.8], [4, 0], [6, 2.9], [8, 5]], [
      { points: [[-10, 0], [10, 0]], width: 4, name: 'Street' },
    ]);
    expect(audit.flags).toBe('21012');
    expect(audit.deviations).toHaveLength(1);
    expect(audit.deviations[0]).toMatchObject({ from: 4, to: 0, max: 3, nearest: 'Street' });
  });

  it('ships an audit for the full released lap', () => {
    const checked = JSON.parse(readFileSync(new URL('../../../debug/city-data/route-audit.json', import.meta.url), 'utf8')) as RouteAudit;
    expect(checked.samples).toBe(kartLine.length);
    expect(checked.flags).toHaveLength(kartLine.length);
    expect(checked.deviations).toHaveLength(12);
    expect(checked.deviations.every((run) => run.max > 1)).toBe(true);
  });
});
