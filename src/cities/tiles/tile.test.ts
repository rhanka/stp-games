import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { addressAt, DROUOT_NEIGHBOURS, geographic, mercator, metresAt, PILOT_ZOOM, tileBounds, type Address } from './grid';
import { pilotAddresses } from './stream';
import { readTile, tileHeader, tileKey, toLocal, toWorld } from './tile';

describe('Paris XYZ payload', () => {
  const opera = mercator(2.3316, 48.8719);

  it('uses the standard XYZ address and the ground scale at Paris', () => {
    expect(addressAt(opera, 17)).toEqual([17, 66384, 45084]);
    expect(geographic(opera)[1]).toBeCloseTo(48.8719, 9);
    const [east, south] = metresAt(opera);
    expect(east).toBeCloseTo(0.659, 3);
    expect(south).toBeCloseTo(0.657, 3);
    expect(east).toBeGreaterThan(south);
  });

  it('makes neighbouring tiles share exactly the same world edge', () => {
    const a = tileHeader([17, 66384, 45084]), b = tileHeader([17, 66385, 45084]);
    const [, n, e, s] = tileBounds(a.xyz);
    const point = [e, (n + s) / 2] as const;
    expect(toWorld(a, toLocal(a, point))).toEqual(toWorld(b, toLocal(b, point)));
    const c = tileHeader([17, 66384, 45085]);
    const [w] = tileBounds(c.xyz);
    const corner = [w, s] as const;
    expect(toWorld(a, toLocal(a, corner))).toEqual(toWorld(c, toLocal(c, corner)));
  });

  it('rejects the wrong version, coordinate frame and broken geometry', () => {
    const xyz = addressAt(opera, 17);
    const good = { ...tileHeader(xyz), buildings: [], roads: [], crossings: [], cover: [] };
    expect(readTile(good, xyz)).toEqual(good);
    expect(() => readTile({ ...good, v: 2 }, xyz)).toThrow('Invalid city tile');
    expect(() => readTile({ ...good, scale: [1, 1] }, xyz)).toThrow('Invalid city tile');
    expect(() => readTile({ ...good, roads: [{ id: 'r', kind: 0, level: 0, width: -1, points: [[0, 0], [1, 0]] }] }, xyz)).toThrow('Invalid city tile');
    expect(() => readTile(good, [17, 66385, 45084])).toThrow('Invalid city tile');
  });

  it('reads every checked-in payload with real IDs, widths, levels and footprints', () => {
    const root = new URL('../../../debug/city-data/' + PILOT_ZOOM + '/', import.meta.url);
    let buildings = 0, roads = 0, crossings = 0, water = 0, green = 0, belowGround = 0;
    const tiles = new Set<string>();
    for (const column of readdirSync(root)) for (const file of readdirSync(new URL(column + '/', root))) {
      const xyz: Address = [PILOT_ZOOM, Number(column), Number(file.replace('.json', ''))];
      const tile = readTile(JSON.parse(readFileSync(new URL(column + '/' + file, root), 'utf8')), xyz);
      buildings += tile.buildings.filter((b) => b.id.startsWith('BATIMENT') && b.height !== null).length;
      roads += tile.roads.filter((r) => r.id.startsWith('TRONROUT') && r.width !== null).length;
      belowGround += tile.roads.filter((r) => r.level < 0).length;
      crossings += tile.crossings.length;
      water += tile.cover.filter((c) => c.kind === 'water').length;
      green += tile.cover.filter((c) => c.kind === 'green').length;
      tiles.add(tileKey(xyz));
    }
    expect(tiles).toEqual(new Set([...pilotAddresses, ...DROUOT_NEIGHBOURS].map(tileKey)));
    expect(buildings).toBeGreaterThan(1500);
    for (const count of [roads, crossings, water, green, belowGround]) expect(count).toBeGreaterThan(0);
  });
});

it('rejects features with unbounded dimensions, zero bearings and reversed rings', () => {
  const xyz: Address = [17, 66384, 45084];
  const tile = { ...tileHeader(xyz), buildings: [], roads: [], crossings: [], cover: [] };
  const building = { id: 'b', height: 10, rings: [[[0, 0], [1, 0], [1, 1], [0, 1]]] };
  expect(() => readTile({ ...tile, buildings: [{ ...building, height: 1e9 }] }, xyz)).toThrow('Invalid city tile');
  expect(() => readTile({ ...tile, buildings: [{ ...building, rings: [[...building.rings[0]].reverse()] }] }, xyz)).toThrow('Invalid city tile');
  expect(() => readTile({ ...tile, crossings: [[[0, 0], [0, 0], 8]] }, xyz)).toThrow('Invalid city tile');
});
