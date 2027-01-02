/** The audit database stays with the map. The game needs only this numbered projection of it. */
export type Point = [x: number, z: number];
export type Axis = [x: number, z: number, width: number, y: number, left: number];
export type Front = [edge: number, bays: number[], openings: number[], levels: number[], heads: string, balconies: number[][], shop: number[], door: number, dormers: string];
export type Structure = [kind: string, x: number, z: number, width: number, depth: number, height: number, base: number, angle: number, color: number, opening: number, rise: number];
export type Pack = [
  axis: string, walls: string, props: string, colours: number[][], fronts: Record<number, Front[]>,
  monuments: Structure[][], crossings: number[], water: Point[][], turns: [number, number, string][], precision: number,
  elevations: [Point, Point, number, Front][][], bridges: number[], returns?: Point[][][],
];
export type Sections = [Pack, ...[string, Pack[4]][]];
export function assemble([road, ...blocks]: Sections): Pack {
  const packet: Pack = [...road];
  packet[4] = {};
  for (const [walls, fronts] of blocks) {
    packet[1] += walls;
    Object.assign(packet[4], fronts);
  }
  return packet;
}
export interface Building {
  rings: Point[][];
  height: number;
  wall: number;
  roof: number;
  rise: number;
  floors: number;
  ordinary: boolean;
  fronts?: Front[];
}
export interface Prop { at: Point; kind: number; height: number; angle: number }

/** Signed, variable-length, five useful bits per character. Coordinates are successive differences. */
function reader(text: string) {
  let cursor = 0, x = 0, z = 0;
  function value(): number {
    let n = 0, shift = 0, c;
    do {
      c = text.charCodeAt(cursor++) - 45;
      n |= (c & 31) << shift;
      shift += 5;
    } while (c >= 32);
    return n & 1 ? ~(n >> 1) : n >> 1;
  }
  const point = (scale: number): Point => [(x += value()) / scale, (z += value()) / scale];
  const list = <T>(make: () => T): T[] => Array.from({ length: value() }, make);
  return { point, list, value };
}

export function unpack([axis, walls, props, colours, fronts, monuments, crossings, water, turns, precision, elevations, bridges, returns = []]: Pack) {
  const a = reader(axis), b = reader(walls), p = reader(props);
  let width = 0, high = 0;
  const road = a.list((): Axis => {
    const [x, z] = a.point(precision || 50);
    width += a.value();
    high += a.value();
    return [x, z, width / 10, high / 20, (width + a.value()) / 20];
  });
  road.push(road[0]);
  let id = 0;
  const houses = b.list((): Building => {
    const [wall, roof] = colours[b.value()];
    const height = b.value() / 10, rise = b.value() / 10;
    const flags = b.value();
    const rings = b.list(() => b.list(() => b.point(precision || 10)));
    return { rings, height, rise, wall, roof, floors: flags >> 1, ordinary: !!(flags & 1), fronts: fronts[id++] };
  });
  const street = p.list((): Prop => ({ at: p.point(precision || 5), kind: p.value(), height: p.value(), angle: p.value() }));
  return { road, houses, street, monuments, crossings, water, turns, elevations, bridges, returns };
}
