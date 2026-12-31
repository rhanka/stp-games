import { half } from '../../../gl3d/bake';
import { MODEL_FLOATS, type Model } from '../../../gl3d/scene';
import type { Renderer3D } from '../../../gl3d/types';
import { clamp } from '../maths';
import { ground } from './course';
import type { Ride } from './rules';

const NOTHING = () => {};
const LIMIT = 72;
type Edge = { x: number; s: number; y: number };
interface Mark {
  edges: readonly [Edge, Edge];
  xAxis: number;
  sAxis: number;
  s: number;
  width: number;
}

export function contacts(r: Readonly<Ride>): readonly [Edge, Edge] {
  const width = r.craft === 'board' ? 0.123 : 0.204;
  const sideX = Math.cos(r.heading) * width;
  const sideS = -Math.sin(r.heading) * width;
  const tailX = Math.sin(r.heading) * 0.36;
  const tailS = Math.cos(r.heading) * 0.36;
  const a = { x: r.x - sideX - tailX, s: r.s - sideS - tailS, y: 0 };
  const b = { x: r.x + sideX - tailX, s: r.s + sideS - tailS, y: 0 };
  for (const edge of [a, b]) edge.y = ground(edge.x, edge.s);
  return [a, b];
}

export function createTracks() {
  const history: (Mark | null)[] = [];
  const data = new Float32Array((LIMIT * 2 * 5 + 49) * MODEL_FLOATS);
  const packed = new Uint16Array(data.buffer);
  const bytes = new Uint8Array(data.buffer);
  const triangles = new Uint32Array(LIMIT * 48 + 216);
  const model: Model = { vertices: data, indices: triangles, revision: 0 };
  let vertex = 0;
  let index = 0;
  let next = 0;
  let lastTick = -1;

  function point(x: number, s: number, across: number, along: number, mode: 3 | 4, height: number) {
    const v = vertex++ * MODEL_FLOATS;
    data[v] = x;
    data[v + 1] = ground(x, s) + height;
    data[v + 2] = -s;
    bytes[v * 4 + 13] = 127;
    bytes.set([114, 143, 174, 155], v * 4 + 20);
    packed[v * 2 + 16] = half(across);
    packed[v * 2 + 17] = half(along);
    packed[v * 2 + 19] = half(mode);
  }

  function quad(a: number, b: number, c: number, d: number) {
    triangles[index++] = a; triangles[index++] = b; triangles[index++] = c;
    triangles[index++] = a; triangles[index++] = c; triangles[index++] = d;
  }

  return {
    step(r: Readonly<Ride>) {
      if (r.air || r.fall) {
        if (history.at(-1)) history.push(null);
        return;
      }
      if (r.s < next && history.at(-1)) return;
      next = r.s + 0.30;
      history.push({
        edges: contacts(r), xAxis: Math.cos(r.direction), sAxis: -Math.sin(r.direction), s: r.s,
        width: 0.049 + clamp((r.skid - 0.13) * 0.26, 0, 0.105),
      });
      if (history.length > LIMIT) history.splice(0, history.length - LIMIT);
    },
    draw(r: Renderer3D, ride: Readonly<Ride>, eyeS: number) {
      if (ride.tick !== lastTick) {
        lastTick = ride.tick;
        vertex = index = 0;
        for (const side of [0, 1] as const) {
          let previous = -1;
          for (const mark of history) {
            if (!mark || mark.s < eyeS - 1.2) {
              previous = -1;
              continue;
            }
            const start = vertex;
            const edge = mark.edges[side];
            for (const u of [-1, -.5, 0, .5, 1]) {
              const height = 0.014 + Math.max(0, 1 - Math.abs(Math.abs(u) - .54) * 2) * .016;
              point(edge.x + u * mark.xAxis * mark.width, edge.s + u * mark.sAxis * mark.width,
                u, clamp((22 - (ride.s - mark.s)) / 12, 0, 1), 3, height);
            }
            if (previous >= 0) for (let j = 0; j < 4; j++) quad(previous + j, previous + j + 1, start + j + 1, start + j);
            previous = start;
          }
        }
        // A soft, tapered silhouette follows the snow, including across the lips of jumps.
        const air = Math.max(0, ride.y - ground(ride.x, ride.s));
        for (let j = 0; j <= 6; j++) for (let i = 0; i <= 6; i++) {
          const u = i / 3 - 1;
          const v = j / 3 - 1;
          point(ride.x - .67 + u * .73 + v * .86 - air * .44,
            ride.s - .2 + v * 1.32 - air * .36, u, v, 4, .025);
          const at = vertex - 1;
          if (i && j) quad(at - 8, at - 7, at, at - 1);
        }
        model.vertices = data.subarray(0, vertex * MODEL_FLOATS);
        model.indices = triangles.subarray(0, index);
        model.revision = (model.revision ?? 0) + 1;
      }
      r.still('descent-grooves', () => model, NOTHING, model, true);
    },
  };
}
