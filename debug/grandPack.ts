import scenery from './city-data/paris-corridor.json';
import { metresAt, PILOT_ORIGIN, tileBounds, type Address, type Point } from '../src/cities/tiles/grid';
import type { Closure, RoadMetre } from '../src/cities/tiles/grandRoad';
import type { TileSource } from '../src/cities/tiles/stream';
import { readTile, tileHeader, tileKey, type Building, type Cover, type Crossing, type Road } from '../src/cities/tiles/tile';

function deltas(base64: string) {
  const bytes = atob(base64);
  let cursor = 0;
  return {
    get done() { return cursor === bytes.length; },
    read() {
      let value = 0, shift = 0, byte: number;
      do {
        if (cursor >= bytes.length || shift >= 28) throw new Error('Invalid Paris corridor delta');
        byte = bytes.charCodeAt(cursor++);
        value |= (byte & 127) << shift;
        shift += 7;
      } while (byte & 128);
      return (value >>> 1) ^ -(value & 1);
    },
  };
}

const scale = metresAt(PILOT_ORIGIN);
function localLine(encoded: string, tile: ReturnType<typeof tileHeader>): Point[] {
  const [west, north] = tileBounds(tile.xyz);
  const [eastScale, southScale] = tile.scale;
  const input = deltas(encoded);
  let x = 0, z = 0;
  const line: Point[] = [];
  while (!input.done) {
    x += input.read();
    z += input.read();
    line.push([(PILOT_ORIGIN[0] - west + x / (100 * scale[0])) * eastScale,
      (PILOT_ORIGIN[1] - north + z / (100 * scale[1])) * southScale]);
  }
  return line;
}

function references<T>(encoded: string, item: (index: number) => T): T[] {
  const input = deltas(encoded), result: T[] = [];
  let index = 0;
  while (!input.done) {
    index += input.read();
    result.push(item(index));
  }
  return result;
}

function crossingsOf(encoded: string): Crossing[] {
  const input = deltas(encoded), result: Crossing[] = [];
  let x = 0, z = 0, dx = 0, dz = 0, width = 0;
  while (!input.done) {
    x += input.read(); z += input.read(); dx += input.read(); dz += input.read(); width += input.read();
    result.push([[x / 100, z / 100], [dx / 1000, dz / 1000], width / 100]);
  }
  return result;
}

type PackedTile = readonly [address: Address, buildings: string, roads: string, cover: string, crossings: string];
type Packed = {
  readonly streets: readonly string[];
  readonly centre: string;
  readonly edges: string;
  readonly closures: readonly Closure[];
  readonly buildings: readonly (readonly [id: string, height: number | null, monument: number, rings: string[]])[];
  readonly roads: readonly (readonly [id: string, name: string | null, width: number | null, level: number, kind: Road['kind'], line: string])[];
  readonly cover: readonly (readonly [id: string, kind: Cover['kind'], rings: string[]])[];
  readonly tiles: readonly PackedTile[];
};

export function openGrandPack() {
  const pack = scenery as unknown as Packed;
  const centre = deltas(pack.centre), edges = deltas(pack.edges);
  let x = 0, z = 0, line = 0, station = 0, street = 0, left = 0, right = 0;
  const metres: RoadMetre[] = [];
  while (!centre.done) {
    x += centre.read(); z += centre.read(); line += centre.read();
    // The station column is a residual from one metre per row.
    station += centre.read();
    street += centre.read();
    left += edges.read(); right += edges.read();
    metres.push([x / 1000, z / 1000, left / 100, right / 100, line / 1000, metres.length + station / 1000, street]);
  }
  if (!edges.done) throw new Error('Paris corridor edge count differs from the centreline');

  const tiles = new Map(pack.tiles.map((tile) => [tileKey(tile[0]), tile]));
  const source = {
    async get(address: Address) {
      const row = tiles.get(tileKey(address));
      if (!row) throw new Error('Address outside the Paris corridor');
      const [, buildingIds, roadIds, coverIds, crossings] = row;
      const tile = tileHeader(address);
      const buildings = references(buildingIds, (index): Building => {
        const [id, height, monument, rings] = pack.buildings[index];
        return { id, height, monument: monument ? true : undefined, rings: rings.map((ring) => localLine(ring, tile)) };
      });
      const roads = references(roadIds, (index): Road => {
        const [id, name, width, level, kind, line] = pack.roads[index];
        return { id, name: name ?? undefined, width, level, kind, points: localLine(line, tile) };
      });
      const cover = references(coverIds, (index): Cover => {
        const [id, kind, rings] = pack.cover[index];
        return { id, kind, rings: rings.map((ring) => localLine(ring, tile)) };
      });
      return readTile({ ...tile, buildings, roads, cover, crossings: crossingsOf(crossings) }, address);
    },
  } satisfies TileSource;
  return { metres, closures: pack.closures, streets: new Set(pack.streets), addresses: pack.tiles.map(([address]) => address), source };
}
