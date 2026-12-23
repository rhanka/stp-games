/** Where a tile is on the screen, in both views: for a finger, for the arrow of a hint and for the share of the screen that is played. */
import type { Color, Renderer } from '../gl/types';
import { pickGround, project } from '../gl3d/picking';
import { createStageCamera, fitPose, lensFor, type Pose, type StageCamera } from '../gl3d/stage';
import type { MutableVec3, Vec3 } from '../gl3d/types';
import { type Box, type Grid, gridIn, type Layout } from './layout';

export interface Eye {
  readonly camera: StageCamera | null;
  /** The tile at a place of the screen, or -1. */
  pick(x: number, y: number): number;
  /** The middle of a tile. */
  spot(cell: number, out: { x: number; y: number }): void;
  /** A box around a tile, for a lesson. */
  around(cell: number): Box;
  /** The tile under the arrow keys. */
  outline(r: Renderer, cell: number): void;
  /** The edge of the tray: what is played. */
  outlineOf(): readonly number[];
}
const DARK: Color = [0.09, 0.07, 0.1, 1];
const LIGHT: Color = [1, 0.99, 0.95, 1];
interface Tray { readonly rim: number; readonly high: number; readonly pitch?: number }

export function flatEye({ board }: Pick<Layout, 'board'>, columns: number, rows: number, { rim }: Tray): Eye & { grid: Grid } {
  const grid = gridIn(board, columns, rows, rim);
  const { size, x: left, y: top } = grid;
  const around = (cell: number): Box => ({ x: left + (cell % columns) * size, y: top + Math.floor(cell / columns) * size, width: size, height: size });
  return {
    camera: null, grid, around,
    pick(x, y) {
      const [column, row] = [Math.floor((x - left) / size), Math.floor((y - top) / size)];
      return column < 0 || row < 0 || column >= columns || row >= rows ? -1 : row * columns + column;
    },
    spot(cell, out) {
      out.x = left + ((cell % columns) + 0.5) * size;
      out.y = top + (Math.floor(cell / columns) + 0.5) * size;
    },
    outline(r, cell) {
      const { x, y, width, height } = around(cell);
      r.rect(x, y, width, height, DARK, { radius: size * 0.18, stroke: 5 });
      r.rect(x + 1.5, y + 1.5, width - 3, height - 3, LIGHT, { radius: size * 0.16, stroke: 2 });
    },
    outlineOf() {
      const [a, b, c, d] = [left - rim * size, top - rim * size, left + (columns + rim) * size, top + (rows + rim) * size];
      return [a, b, c, b, c, d, a, d];
    },
  };
}

/** 54 degrees above the horizon, always from the south; up to 64 where the box has height to spare. */
const [PITCH, STEEP] = [0.94, 1.12];

export function solidEye({ board, width, height, wide }: Pick<Layout, 'board' | 'width' | 'height' | 'wide'>, columns: number, rows: number, { rim, high, pitch = PITCH }: Tray): Eye {
  const [halfX, halfZ] = [columns / 2 + rim, rows / 2 + rim];

  const corners: Vec3[] = [[-halfX, 0, -halfZ], [halfX, 0, -halfZ], [halfX, 0, halfZ], [-halfX, 0, halfZ]];
  // What stands at the back must be seen whole.
  const seen: readonly Vec3[] = [...corners, [-halfX + rim, high, -halfZ + rim], [halfX - rim, high, -halfZ + rim]];
  const poseAt = (up: number): Pose => {
    const pose = { yaw: 0, pitch: up, lens: lensFor(0.84, 2 * halfZ, up), scale: 1, x: 0, y: 0 };
    fitPose(pose, seen, board);
    return pose;
  };
  let pose = poseAt(pitch);
  // On a flat screen as wide as this one, a steeper look makes the board higher as long as it is not smaller.
  for (let up = pitch + 0.02; wide && up <= STEEP; up += 0.02) {
    const next = poseAt(up);
    if (next.scale < pose.scale * 0.999) break;
    pose = next;
  }
  const camera = createStageCamera({ width, height }, pose);
  const point: MutableVec3 = [0, 0, 0];
  const at = (x: number, z: number, y = 0) => {
    project(camera, x, y, z, point);
    return [point[0], point[1]] as const;
  };
  const middle = (cell: number) => [(cell % columns) + 0.5 - columns / 2, Math.floor(cell / columns) + 0.5 - rows / 2] as const;
  return {
    camera,
    pick(x, y) {
      // The top of the things first: a finger goes to what it sees, a little above the ground.
      if (!pickGround(camera, x, y, point, 0.25)) return -1;
      const [column, row] = [Math.floor(point[0] + columns / 2), Math.floor(point[2] + rows / 2)];
      return column < 0 || row < 0 || column >= columns || row >= rows ? -1 : row * columns + column;
    },
    spot(cell, out) {
      [out.x, out.y] = at(...middle(cell), 0.1);
    },
    around(cell) {
      const [x, z] = middle(cell);
      const [[left, top], [right], [, foot]] = [at(x - 0.5, z - 0.5, 0.25), at(x + 0.5, z, 0.25), at(x, z + 0.5, 0.25)];
      return { x: left, y: top, width: right - left, height: foot - top };
    },
    outline(r, cell) {
      const [x, z] = middle(cell);
      const points = [at(x - 0.5, z - 0.5, 0.02), at(x + 0.5, z - 0.5, 0.02), at(x + 0.5, z + 0.5, 0.02), at(x - 0.5, z + 0.5, 0.02)];
      for (const [color, wide] of [[DARK, 5], [LIGHT, 2]] as const) points.forEach(([px, py], i) => {
        const [qx, qy] = points[(i + 1) % 4];
        r.line(px, py, qx, qy, wide, color);
      });
    },
    outlineOf: () => corners.flatMap(([x, , z]) => [...at(x, z)]),
  };
}
