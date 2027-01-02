import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { check } from './check.mjs';
import { sightlines } from './sightlines.mjs';
import { pack, sections } from './pack.mjs';
import { verify } from './verify.mjs';
import { group } from '../../src/games/degringolade/parts/streets/arc';
import type { Site } from '../../src/cities/street';
import { Mason } from '../../src/cities/mason';
import { MODEL_FLOATS } from '../../src/cities/engine';
import { assemble, type Pack, type Point, type Sections, unpack } from '../../src/games/degringolade/parts/streets/layout';
import { returnsBetween } from '../../src/games/degringolade/parts/streets/monument';
import detail from '../../src/games/degringolade/detail/data/etoile';

const json = (name: string) => JSON.parse(readFileSync(new URL(name + '.json', import.meta.url), 'utf8'));
const source = '../../src/games/degringolade/parts/streets/';

it('publishes every Étoile map field, including the sites, as reusable ODbL data', () => {
  const { attribution, source: url, licence, origin, metresPerDegree, ...geometry } = json('etoile');
  expect(attribution).toBe('© OpenStreetMap contributors');
  expect(url).toBe('https://www.openstreetmap.org/copyright');
  expect(licence).toBe('https://opendatacommons.org/licenses/odbl/1-0/');
  expect(origin).toEqual([2.295, 48.874]);
  expect(metresPerDegree).toEqual([73356.18878743653, 111207.29609320585]);
  const data = source + 'data/etoile';
  expect(geometry).toEqual({
    ...unpack(assemble([json(data + 0), json(data + 1)])), ...json(data + 'Sites'),
    detail,
  });
});

it('carves four distinct stone groups in depth without any image atlas', () => {
  const counts = new Set<number>();
  for (let i = 0; i < 4; i++) {
    const sizes = [1, 2].map(detail => {
      const m = new Mason();
      group({ m, detail } as Site, (x, y, z) => [x, y, z], [0, 0, 1], i, 8.7, 11.1, 0);
      const model = m.model();
      expect(model.atlas).toBeUndefined();
      const depths = new Set<number>();
      for (let j = 2; j < model.vertices.length; j += MODEL_FLOATS) depths.add(model.vertices[j]);
      expect(depths.size).toBeGreaterThan(8);
      expect(Math.max(...depths)).toBeGreaterThan(1.2);
      return model.indices.length;
    });
    expect(sizes[1]).toBeGreaterThan(sizes[0]);
    counts.add(sizes[1]);
  }
  expect(counts.size).toBe(4);
});

const rectangle = (x: number, z: number, w: number, h: number) =>
  [[x, z], [x + w, z], [x + w, z + h], [x, z + h], [x, z]];
const building = (x: number) => ({
  id: 'w' + x, version: 1, footprint: rectangle(x, 9, 8, 12), holes: [rectangle(x + 2, 11, 4, 6).reverse()],
  source: { footprint: 'mapped', height: 'estimated' }, height: 18, materials: ['aa9988', '334455'],
  roof: 'flat', faces: [], plain: 'No observation',
});
const sample = () => ({
  route: {
    id: 'test', name: 'Ring', origin: [2, 48], points: rectangle(0, 0, 50, 50).map(p => [...p, 6]), start: 0,
    ways: [{ id: 10, from: 0, to: 4, version: 1, reverse: true }], source: { points: 'mapped', width: 'estimated' },
    closures: [], checkpoints: [1, 3],
  },
  buildings: [building(10), building(18)], monuments: [], refs: [], street: { trees: [], lamps: [], furniture: [] },
});

it('keeps only complete, visible island footprints and projects north to negative z', () => {
  const route = { id: 'iles', origin: [0, 0], points: [[170, 0], [275, 0]], ways: [{ name: 'Quai de la Tournelle', from: 0, to: 1 }] };
  const block = (id: number, z: number) => [
    ...rectangle(190, z, 18, 15).slice(0, 4).map(([x, y], i) => ({ type: 'node', id: id + i, xy: [x, -y], tags: {} })),
    { type: 'way', id, version: 7, nodes: [id, id + 1, id + 2, id + 3, id], tags: { building: 'yes', 'building:levels': '6' } },
  ];
  const elements = [...block(10, 135), ...block(20, 160), ...block(30, 65).slice(1)];
  const candidates = sightlines({ route, buildings: [], monuments: [] }, { elements });
  expect(candidates).toHaveLength(1);
  expect(candidates[0]).toMatchObject({ id: 'w10', version: 7, footprint: rectangle(190, 135, 18, 15),
    levels: 6, source: { height: 'estimated', levels: 'mapped' } });
});

it('round trips party walls and open courts in street format v1', () => {
  const data = sample();
  expect(check(data).partyWalls).toBe(1);
  expect(verify(data, unpack(pack(data) as Pack)).wall).toBeCloseTo(0);
});

it('joins the gallery above the arches and supports the corner down to the ground', () => {
  const m = new Mason();
  const ring: Point[] = [[0, 0], [1, 0], [5, 0], [8, 0], [8, 4], [0, 4]];
  const faces: Pack[10][number] = [0, 3].map(i =>
    [ring[i + 1], ring[i], 0xddccbb, [i, [1], [1], [0, 6, 12], 'f', [], [], -1, '-']]);
  returnsBetween({ m }, [ring], faces, [['arch', 3, 2, 4, 2, 6, 0, 0, 0xddccbb, 3, 4]], 1);
  const { vertices } = m.model();
  const heights = (x: number) => Array.from(vertices.filter((_, i) =>
    i % MODEL_FLOATS === 1 && vertices[i - 1] === x && vertices[i + 1] === 0));
  expect(Math.min(...heights(1))).toBe(7);
  expect(Math.max(...heights(1))).toBe(13);
  expect(Math.min(...heights(5))).toBe(1);
});

it('keeps mapped and estimated storeys distinct through the road and building sections', () => {
  const data = sample();
  Object.assign(data.buildings[0], { storeys: 5 });
  Object.assign(data.buildings[0].source, { levels: 'mapped' });
  Object.assign(data.buildings[1], { storeys: 6, plain: 'Recent glass' });
  Object.assign(data.buildings[1].source, { levels: 'estimated' });
  const full = pack(data);
  const packets = sections(data, full) as Sections;
  expect(packets.length).toBeGreaterThan(1);
  expect(assemble(packets)).toEqual(full);
  expect(unpack(assemble(packets)).houses.map(h => [h.floors, h.ordinary])).toEqual([[5, true], [-6, false]]);
});

it('rejects a shifted road, widened segment, shifted wall and missing house', () => {
  const data = sample();
  const decode = () => unpack(pack(data) as Pack);
  for (const change of [
    (d: ReturnType<typeof decode>) => d.road[1][0]++,
    (d: ReturnType<typeof decode>) => d.road[1][2] += 0.5,
    (d: ReturnType<typeof decode>) => d.houses[0].rings[0][0][0]++,
    (d: ReturnType<typeof decode>) => d.houses.pop(),
  ]) {
    const copy = decode();
    change(copy);
    expect(() => verify(data, copy)).toThrow();
  }
});

it('rejects missing evidence, overlap, inside-out walls, unclosed roofs and pavement in the road', () => {
  for (const corrupt of [
    (b: ReturnType<typeof building>) => b.source.height = 'observed',
    (b: ReturnType<typeof building>) => b.footprint = rectangle(11, 9, 8, 12),
    (b: ReturnType<typeof building>) => b.footprint.reverse(),
    (b: ReturnType<typeof building>) => b.footprint.pop(),
    (b: ReturnType<typeof building>) => b.footprint = rectangle(10, 1, 8, 20),
  ]) {
    const data = sample();
    corrupt(data.buildings[0]);
    expect(() => check(data)).toThrow();
  }
});

it('reserves the outside corner and puts a barrier across the unused branch', () => {
  const original = sample();
  const data = { ...original, route: { ...original.route, closures: [{ at: 1, side: -1, heading: [60, 0] }] } };
  const inside = { at: [51, -1], source: 'estimated' };
  expect(() => check({ ...data, street: { ...data.street, trees: [inside] } })).toThrow('object in road');
  const decoded = unpack(pack(data) as Pack);
  expect(decoded.street).toHaveLength(1);
  expect(decoded.street[0].at[0]).toBeGreaterThan(53);
  decoded.street[0].at = [50, 0];
  expect(() => verify(data, decoded)).toThrow('displaced street object');
});

it('rejects a partly shared unsplit wall, an unsupported prop and misaligned openings', () => {
  const data = sample();
  const short = { ...building(18), footprint: rectangle(18, 9, 8, 10) };
  expect(() => check({ ...data, buildings: [data.buildings[0], short] })).toThrow('unsplit party wall');
  const sign = { at: [8, 8], kind: 'advert', source: 'estimated' };
  expect(() => check({ ...data, street: { ...data.street, furniture: [sign] } })).toThrow('street object');
  const misplaced = { ...building(10), plain: '', faces: [{ edge: 0, bays: [1], openings: [2], levels: [0, 6, 5, 18] }] };
  expect(() => check({ ...data, buildings: [misplaced] })).toThrow('misaligned storey');
});
