import { describe, expect, it } from 'vitest';
import audit from '../../../debug/city-data/paris-grand-loop.json';
import { loopPosition, positionOn, sectionWidths, selectRadius, type Alignment } from './grandLoop';

describe('Paris Grand Loop', () => {
  it('joins tangent to arc and wraps stations in either direction', () => {
    const turn = 5 * Math.PI;
    const route: Alignment = {
      id: 'stadium', length: 20 + 2 * turn,
      alignment: [
        { from: 0, length: 10, a: [0, 0], b: [10, 0] },
        { from: 10, length: turn, a: [10, 0], b: [10, 10], arc: { centre: [10, 5], radius: 5, sweep: Math.PI } },
        { from: 10 + turn, length: 10, a: [10, 10], b: [0, 10] },
        { from: 20 + turn, length: turn, a: [0, 10], b: [0, 0], arc: { centre: [0, 5], radius: 5, sweep: Math.PI } },
      ],
    };
    const [before, arc] = route.alignment;
    const end = positionOn(before, arc.from);
    const start = loopPosition(route, arc.from);
    expect(start.point[0]).toBeCloseTo(end.point[0], 7);
    expect(start.point[1]).toBeCloseTo(end.point[1], 7);
    expect(start.way[0]).toBeCloseTo(end.way[0], 7);
    expect(start.way[1]).toBeCloseTo(end.way[1], 7);
    expect(loopPosition(route, -5)).toEqual(loopPosition(route, route.length - 5));
  });

  it('distinguishes the full section from the corridor available on both sides', () => {
    expect(sectionWidths([-3, 11])).toEqual({ fullStreetWidth: 14, symmetricCorridorWidth: 6 });
    expect(sectionWidths(undefined)).toEqual({ fullStreetWidth: 0, symmetricCorridorWidth: 0 });
  });

  it('checks rounder radii when the target cuts the kerb', () => {
    expect(selectRadius(22, 17, 37, (radius) => radius < 26 ? 1 : 0)).toBe(26);
    expect(selectRadius(22, 17, 37, (radius) => radius > 19 ? 1 : 0)).toBe(19);
    expect(() => selectRadius(22, 17, 16.5, () => 0)).toThrow();
  });

  it('keeps the kart on the lap and the swept width within the Richelieu–Drouot exit', () => {
    const route = audit.routes.find(({ id }) => id === audit.recommended)!;
    expect(route.minRadius).toBeGreaterThanOrEqual(17);
    expect(route.misses.pavement).toEqual([]);
    expect(route.misses.neutralKart).toEqual([]);
    expect(route.misses.sweptKart.every(({ streets }) => !streets.includes('Boulevard des Italiens'))).toBe(true);
    expect(route.samples.every((row) => row.fullStreetWidth >= row.symmetricCorridorWidth)).toBe(true);
  });
});
