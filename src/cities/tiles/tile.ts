import { geographic, metresAt, tileBounds, worldPoint, type Address, type Bounds, type Point } from './grid.ts';

export const TILE_VERSION = 1;
export const CREDIT = 'Source : IGN, BD TOPO® (WFS, 27–28 décembre 2026), Licence Ouverte 2.0. Données modifiées.';
export type Shape = readonly (readonly Point[])[];

export interface Building {
  readonly id: string;
  readonly height: number | null;
  readonly monument?: true;
  readonly rings: Shape;
}

export interface Road {
  readonly id: string;
  readonly name?: string;
  readonly width: number | null;
  readonly level: number;
  /** 0 carriageway, 1 footpath, 2 steps. Fictitious connectors are omitted. */
  readonly kind: 0 | 1 | 2;
  readonly points: readonly Point[];
}

/** Inferred at junctions. Width and bearing come from the carriageway. */
export type Crossing = readonly [position: Point, direction: Point, width: number];
export interface Cover {
  readonly id: string;
  readonly rings: Shape;
  readonly kind: 'water' | 'green';
}

export interface Tile {
  readonly v: typeof TILE_VERSION;
  readonly xyz: Address;
  readonly lonLat: Point;
  /** East and south ground metres per projected metre at the tile centre. */
  readonly scale: Point;
  readonly buildings: readonly Building[];
  readonly roads: readonly Road[];
  readonly crossings: readonly Crossing[];
  readonly cover: readonly Cover[];
}

export const tileKey = (address: Address): string => address.join('/');

/** Header for tile-local coordinates measured from the northwest corner. */
export function tileHeader(xyz: Address): Pick<Tile, 'v' | 'xyz' | 'lonLat' | 'scale'> {
  const [w, n, e, s] = tileBounds(xyz);
  return { v: TILE_VERSION, xyz, lonLat: geographic([w, n]), scale: metresAt([(w + e) / 2, (n + s) / 2]) };
}

export function toLocal(tile: Pick<Tile, 'xyz' | 'scale'>, [x, z]: Point): Point {
  const [w, n] = tileBounds(tile.xyz);
  return [(x - w) * tile.scale[0], (z - n) * tile.scale[1]];
}

/** A common view frame keeps neighbouring tile edges coincident while each payload has local metres. */
export function toWorld(tile: Pick<Tile, 'xyz' | 'scale'>, [x, z]: Point): Point {
  const [w, n] = tileBounds(tile.xyz);
  return worldPoint([w + x / tile.scale[0], n + z / tile.scale[1]]);
}

export function worldBounds(address: Address): Bounds {
  const [w, n, e, s] = tileBounds(address);
  return [...worldPoint([w, n]), ...worldPoint([e, s])];
}

export const roadWidth = (road: Road): number => road.width ?? (road.kind === 0 ? 5 : 1.8);

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const point = (value: unknown): value is Point => Array.isArray(value) && value.length === 2 && value.every(finite);
const line = (value: unknown, minimum: number): value is readonly Point[] => Array.isArray(value) && value.length >= minimum && value.every(point);
const rings = (value: unknown): value is Shape => Array.isArray(value) && value.length > 0 && value.every((ring) => line(ring, 3));
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const size = (value: unknown) => value === null || (finite(value) && value > 0);

function building(value: unknown): value is Building {
  return record(value) && typeof value.id === 'string' && size(value.height) && rings(value.rings) && (value.monument === undefined || value.monument === true);
}
function road(value: unknown): value is Road {
  return record(value) && typeof value.id === 'string' && (value.name === undefined || typeof value.name === 'string') &&
    size(value.width) && Number.isInteger(value.level) && (value.kind === 0 || value.kind === 1 || value.kind === 2) && line(value.points, 2);
}
function covering(value: unknown): value is Cover {
  return record(value) && typeof value.id === 'string' && (value.kind === 'green' || value.kind === 'water') && rings(value.rings);
}
function crossing(value: unknown): value is Crossing {
  return Array.isArray(value) && value.length === 3 && point(value[0]) && point(value[1]) && finite(value[2]) && value[2] > 0;
}

/** One reader for plain files and a later PMTiles range source. */
export function readTile(payload: unknown, expected: Address): Tile {
  const header = tileHeader(expected);
  if (!record(payload) || payload.v !== TILE_VERSION || !Array.isArray(payload.xyz) ||
    payload.xyz.length !== 3 || expected.some((value, i) => value !== (payload.xyz as unknown[])[i]) ||
    !point(payload.lonLat) || !point(payload.scale) ||
    header.lonLat.some((value, i) => Math.abs(value - (payload.lonLat as Point)[i]) > 1e-8) ||
    header.scale.some((value, i) => Math.abs(value - (payload.scale as Point)[i]) > 1e-8) ||
    !Array.isArray(payload.buildings) || !payload.buildings.every(building) ||
    !Array.isArray(payload.roads) || !payload.roads.every(road) ||
    !Array.isArray(payload.crossings) || !payload.crossings.every(crossing) ||
    !Array.isArray(payload.cover) || !payload.cover.every(covering)) throw new Error('Invalid city tile ' + tileKey(expected));

  return { ...header, buildings: payload.buildings, roads: payload.roads, crossings: payload.crossings, cover: payload.cover };
}
