import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import audit from '../../../debug/city-data/paris-grand-loop.json';
import { openGrandPack } from '../../../debug/grandPack';
import { Mason } from '../mason';
import { drawGrandMarkings } from './grandMarkings';
import { MACHINE_IDS } from '../../games/degringolade/kartMachines';
import { edgeAt } from '../../games/degringolade/track';
import { barrierPanels } from './grandBarriers';
import { assertAlignment, loopPosition, positionOn, sectionWidths, selectRadius, type Alignment } from './grandLoop';
import { advanceGrandRace, GRAND_PLAYER, GRAND_START, grandDrivers, grandKart, installGrandRace, newGrandRace } from './grandRace';
import { assertClosures, EDGE_SLOPE, resampleCentre, roadClosures, surveyedRoad, type GrandRoad, type RoadMetre } from './grandRoad';
import { distance, offset, toward } from './plan';
import { pilotAddresses } from './stream';
import { readTile, tileKey } from './tile';

describe('Paris Grand Loop', () => {
  it('gives the player the requested machine and keeps two of each on the grid', () => {
    installGrandRace(audit.driving.metres as unknown as readonly RoadMetre[]);
    for (const id of MACHINE_IDS) {
      const { karts } = newGrandRace(7, 'normal', grandKart(id));
      expect(karts[GRAND_PLAYER].kart).toBe(id);
      for (const machine of MACHINE_IDS) expect(karts.filter(({ kart }) => kart === machine)).toHaveLength(2);
    }
    expect(grandKart('constructor')).toBe('lame');
    expect(grandKart(null)).toBe('lame');
  });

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

  it('decodes the packed lap within half a centimetre of the surveyed race edges', async () => {
    const { metres, closures, addresses, source } = openGrandPack();
    expect(metres).toHaveLength(audit.driving.metres.length);
    expect(closures).toEqual(audit.driving.closures);
    let worstEdge = 0, worstCentre = 0;
    for (const [i, [x, z, left, right, line, station, street]] of metres.entries()) {
      const [ax, az, al, ar, offset, s, id] = audit.driving.metres[i];
      worstCentre = Math.max(worstCentre, Math.abs(x - ax), Math.abs(z - az), Math.abs(line - offset), Math.abs(station - s));
      worstEdge = Math.max(worstEdge, Math.abs(left - al), Math.abs(right - ar));
      expect(street).toBe(id);
    }
    expect(worstCentre).toBeLessThan(1e-8);
    expect(worstEdge).toBeLessThanOrEqual(0.00500001);
    const tiles = await Promise.all(addresses.map((address) => source.get(address)));
    for (const tile of tiles) expect(readTile(tile, tile.xyz)).toBe(tile);
    expect(tiles.some(({ buildings }) => buildings.some(({ monument }) => monument))).toBe(true);
    expect(tiles.some(({ xyz }) => xyz[1] > 66387)).toBe(true);
  });

  it('uses the correct kerb on both sides and slows a command-controlled kart that runs wide', () => {
    const metres = audit.driving.metres as unknown as readonly RoadMetre[];
    const { track, line } = installGrandRace(metres);
    const driver = grandDrivers(track, line, 1);
    const s = 1564 - GRAND_START;
    expect(edgeAt(track, s, -1)).toBe(metres[1564][2]);
    expect(edgeAt(track, s, 1)).toBe(metres[1564][3]);
    expect(edgeAt(track, s, 1) - edgeAt(track, s, -1)).toBeGreaterThan(2);
    const run = (nearKerb: boolean) => {
      const race = newGrandRace(1);
      race.time = 6;
      const kart = race.karts[GRAND_PLAYER];
      // Empty the other lanes for a one-tick comparison on the start straight.
      race.karts.forEach((other, i) => { other.s = -200 - 6 * i; });
      kart.s = 80;
      kart.d = nearKerb ? edgeAt(track, 80, 1) - 1.25 : 0;
      kart.vs = 35;
      advanceGrandRace(race, driver, { pull: 0, held: false, slide: false, use: false });
      return kart.vs;
    };
    expect(run(true)).toBeLessThan(run(false) - 0.5);
  });

  it('keeps the kart on the lap and the swept width within the Richelieu–Drouot exit', () => {
    const route = audit.routes.find(({ id }) => id === audit.recommended) as unknown as GrandRoad;
    const tiles = pilotAddresses.map((address) => readTile(
      JSON.parse(readFileSync('debug/city-data/' + tileKey(address) + '.json', 'utf8')), address));
    const { metres, section, closures } = surveyedRoad(tiles, route);
    expect(metres.map((row) => row.map((d) => Math.round(d * 1000) / 1000 || 0))).toEqual(audit.driving.metres);
    expect(closures.map((row) => row.map((d) => Math.round(d * 1000) / 1000))).toEqual(audit.driving.closures);
    expect(closures.length).toBeGreaterThan(10);
    const invisible: string[] = [];
    for (const [i, [x, z, left, right]] of metres.entries()) {
      const [ax, az] = metres[(i + metres.length - 1) % metres.length];
      const [bx, bz] = metres[(i + 1) % metres.length];
      const band = section([x, z], toward([ax, az], [bx, bz]))!;
      for (const side of [-1, 1] as const) {
        const inset = side < 0 ? -band[0] - left : band[1] - right;
        const closed = closures.some(([from, to, which]) => which === side &&
          (from <= to ? i >= from && i <= to : i >= from || i <= to));
        if (inset > 0.9 && !closed) invisible.push(`${i}/${side} (${inset.toFixed(2)} m)`);
      }
    }
    expect(invisible, 'race edge without a visible barrier or kerb').toEqual([]);
    const panels = barrierPanels(metres, closures);
    let cursor = 0;
    for (const [from, to, side, startKerb, endKerb] of closures) {
      const anchor = (i: number, kerb: number) => {
        const [x, z] = metres[i];
        const [ax, az] = metres[(i + metres.length - 1) % metres.length];
        const [bx, bz] = metres[(i + 1) % metres.length];
        const [dx, dz] = toward([ax, az], [bx, bz]);
        return offset([x, z], [-dz, dx], side * (kerb + 0.42));
      };
      expect(panels[cursor][0]).toEqual(anchor(from, startKerb));
      while (!panels[cursor][3]) {
        const [a, b] = panels[cursor++], [joint, c] = panels[cursor];
        expect(b).toEqual(joint);
        const [dx, dz] = toward(a, b), [ex, ez] = toward(joint, c);
        expect(dx * ex + dz * ez, 'rail turn over 25°').toBeGreaterThan(Math.cos(25 * Math.PI / 180));
      }
      expect(panels[cursor++][1]).toEqual(anchor(to, endKerb));
    }
    const radii = route.alignment.flatMap((piece) => {
      if (!piece.arc) return [];
      const middle = piece.from + piece.length / 2;
      const step = Math.min(0.5, piece.length / 4);
      const [a, b, c] = [-step, 0, step].map((d) => positionOn(piece, middle + d).point);
      const twiceArea = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
      return [distance(a, b) * distance(b, c) * distance(c, a) / (2 * twiceArea)];
    });
    expect(Math.min(...radii)).toBeCloseTo(17, 4);

    for (const [i, [x, z, left, right]] of metres.entries()) {
      const next = metres[(i + 1) % metres.length];
      expect(Math.hypot(next[0] - x, next[1] - z), 'metre ' + i).toBeCloseTo(1, 2);
      expect(left + right, 'two-width clearance at metre ' + i).toBeGreaterThan(8.55);
      expect(Math.max(left, right), 'junction edge at metre ' + i).toBeLessThan(12);
      expect(Math.max(Math.abs(left - next[2]), Math.abs(right - next[3]))).toBeLessThanOrEqual(EDGE_SLOPE + 1e-9);
    }
    for (let station = 0; station < route.length; station += 0.5) {
      const { point, way } = loopPosition(route, station);
      const swept = station >= 1600 && station <= 1636;
      for (const along of [-1.42, 0, 1.64]) {
        const band = section(offset(point, way, along), way);
        const half = swept && along === 0 ? 1.645 : 1.07;
        expect(band?.[0], 'left clearance at ' + station).toBeLessThan(-half);
        expect(band?.[1], 'right clearance at ' + station).toBeGreaterThan(half);
      }
    }
  }, 25_000);
});

it('skips coincident centre samples and rejects a collapsed survey', () => {
  const stations = resampleCentre([[0, 0], [0, 0], [2, 0], [2, 2], [0, 2]], 8);
  expect(stations).toHaveLength(8);
  expect(stations[0].point).toEqual([0, 0]);
  expect(stations.every(({ point }) => point.every(Number.isFinite))).toBe(true);
  expect(() => resampleCentre([[0, 0], [0, 0]], 8)).toThrow('too short');
});

it('keeps seam-spanning and full closures finite, and skips zero spans', () => {
  const metres = audit.driving.metres as unknown as readonly RoadMetre[];
  const count = metres.length;
  const edges = metres.map((row) => row[2]);
  const all = edges.map((edge) => edge + 1);
  const full = roadClosures(edges, all, -1);
  expect(full).toEqual([[0, count, -1, edges[0], edges[0]]]);
  const seam = roadClosures(edges, edges.map((edge, i) => i < 2 || i > count - 4 ? edge + 1 : edge), -1);
  expect(seam[0][0]).toBeGreaterThan(seam[0][1]);
  const almostAll = roadClosures(edges, all.map((edge, i) => i === 20 ? edges[i] : edge), -1);
  expect(almostAll[0].slice(0, 2)).toEqual([20, 20 + count]);
  for (const closures of [full, seam, almostAll]) {
    assertClosures(closures, count);
    const panels = barrierPanels(metres, closures);
    expect(panels.length).toBeGreaterThan(0);
    expect(panels.every(([a, b]) => a.every(Number.isFinite) && b.every(Number.isFinite))).toBe(true);
  }
  expect(barrierPanels(metres, [[0, 0, -1, edges[0], edges[0]]])).toEqual([]);
});

it('rejects missing alignment, zero-radius arcs and coincident survey tangents', () => {
  const route: Alignment = { id: 'bad', length: 10, alignment: [] };
  expect(() => assertAlignment(route)).toThrow('Invalid Paris alignment');
  expect(() => loopPosition(route, 1)).toThrow('Invalid alignment');
  expect(() => positionOn({ from: 0, length: 1, a: [0, 0], b: [1, 0], arc: { centre: [0, 0], radius: 0, sweep: 1 } }, 0)).toThrow('Invalid alignment arc');
  const metres = (audit.driving.metres as unknown as readonly RoadMetre[]).map((row, i, rows) =>
    i === 1 ? [rows[3][0], rows[3][1], ...row.slice(2)] as unknown as RoadMetre : row);
  expect(() => installGrandRace(metres)).toThrow('Coincident surveyed lap neighbours');
});


it('draws the gantry without painting bend markings for absent stations', () => {
  const metres = audit.driving.metres as unknown as readonly RoadMetre[];
  const { track } = installGrandRace(metres);
  const mason = new Mason();
  const face = vi.spyOn(mason, 'face');
  drawGrandMarkings(mason, track, metres.slice(0, 40), GRAND_START);
  expect(mason.model().indices.length).toBeGreaterThan(0);
  expect(face.mock.calls.some(([, , a]) => a[1] > 0.07 && a[1] < 0.15)).toBe(false);
});
