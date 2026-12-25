/**
 * Compares a picture of a garden with the ones that the rules can deal, as a player who holds the plan would do: by the hedges and
 * the ground between the cells, then by the lights. In both views. The browser script learns in this way which round it plays, and fails when the drawing
 * is wrong: a hedge drawn in the wrong place is a wall that is not there.
 */
import type { Color, Theme } from '../../gl/types';
import type { MutableVec3 } from '../../gl3d/types';
import { project } from '../../gl3d/picking';
import { cellCentre, HEDGE, mazeLayout, UPRIGHT, type Layout } from './layout';
import { isOpen, type Maze } from './rules';
import { paletteFor } from './view';
import { gardenCamera, HEIGHTS, LIGHT_HEIGHT } from './view3d';

export interface Picture {
  width: number;
  height: number;
  /** Bytes per pixel. */
  channels: number;
  data: Uint8Array;
}

/** Largest distance between two shades of one colour, over the three channels, from 0 to 1. */
const CLOSE = 0.09;
/** Of the places where a hedge can stand, the share that has to be seen, and the share of those that can be wrong: a moth or a message hides some. */
const SEEN = 0.6;
const WRONG = 0.08;

/** A place between two cells, as the picture shows it: true for a hedge, false for a way, null when something hides it. */
export interface Edge { col: number; row: number; dir: 'right' | 'down'; hedge: boolean | null }

/** Where a point of the garden is in the view, in cells, at a height that only the 3D view has. */
type Place = (x: number, y: number, height: number) => readonly [number, number];
/** The two views, in the order of the readings. */
export const VIEWS = ['2D', '3D'] as const;
/**
 * Points across the place of a light, in both directions, and the cells between two of them: about one for each pixel of the pictures. The star of a light turns
 * and beats, and is a few pixels wide: with 81 points, the same garden seemed to miss from 1 to 10 lights, one picture after the other.
 */
const ACROSS = 17;
const APART = 0.02;
/** Points of the colour of a light that make one. In the pictures of a browser, a light had at least 11 of them, and the bare ground none. */
const LIT = 6;

const placesOf = (cols: number, rows: number, room: Layout): Place[] => {
  const layout = mazeLayout(cols, rows, room);
  const camera = gardenCamera(cols, rows, room);
  return [
    (x, y) => {
      const centre = cellCentre(layout, x, y);
      return [centre.x, centre.y];
    },
    (x, y, height) => {
      const point: MutableVec3 = [0, 0, 0];
      project(camera, x - (cols - 1) / 2, height, y - (rows - 1) / 2, point);
      return [point[0], point[1]];
    },
  ];
};

const shadeAt = ({ width, height, channels, data }: Picture, x: number, y: number, box: Layout): [number, number, number] => {
  const px = Math.min(width - 1, Math.max(0, Math.floor((x / box.width) * width)));
  const py = Math.min(height - 1, Math.max(0, Math.floor((y / box.height) * height)));
  const i = (py * width + px) * channels;
  return [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
};
const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The places between the cells in a picture, read as 2D, then as 3D. */
export function edgesOf(theme: Theme, picture: Picture, cols: number, rows: number, room = UPRIGHT): Edge[][] {
  const p = paletteFor(theme);
  const known: [boolean, Color][] = [
    ...[...p.hedge, p.hedgeDark, p.leafLight].map((color): [boolean, Color] => [true, color]),
    ...[p.path, p.pathAlt, p.shade(p.pathAlt, 0.3)].map((color): [boolean, Color] => [false, color]),
  ];
  const at = (x: number, y: number): boolean | null => {
    const shade = shadeAt(picture, x, y, room);
    let name: boolean | null = null;
    let closest = CLOSE;
    for (const [hedge, color] of known) {
      const distance = apart(shade, color);
      if (distance < closest) [closest, name] = [distance, hedge];
    }
    return name;
  };
  return placesOf(cols, rows, room).map((place) => {
    const edges: Edge[] = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        for (const dir of ['right', 'down'] as const) {
          const [x, y] = dir === 'right' ? [1, 0] : [0, 1];
          if (col + x >= cols || row + y >= rows) continue;
          let [hedge, way] = [0, 0];
          for (const across of [-0.25, 0, 0.25]) {
            // Towards the player along a hedge that goes away: there, the one behind it hides nothing.
            for (const along of dir === 'right' ? [0.1, 0.18, 0.26] : [-0.26, -0.18, 0.18, 0.26]) {
              const reach = 0.5 + across * HEDGE;
              // On the top of the hedge. Where there is none, the ground a little behind shows.
              const seen = at(...place(col + x * reach + y * along, row + y * reach + x * along, HEIGHTS.leaves));
              if (seen === true) hedge++;
              else if (seen === false) way++;
            }
          }
          edges.push({ col, row, dir, hedge: Math.max(hedge, way) < 4 || hedge === way ? null : hedge > way });
        }
      }
    }
    return edges;
  });
}

/** The view in which a picture shows this garden, or null. */
export function viewOf(theme: Theme, picture: Picture, maze: Maze, read = edgesOf(theme, picture, maze.cols, maze.rows)): (typeof VIEWS)[number] | null {
  const shown = read.findIndex((edges) => {
    const seen = edges.filter(({ hedge }) => hedge !== null);
    const wrong = seen.filter(({ col, row, dir, hedge }) => hedge === isOpen(maze, col, row, dir)).length;
    return seen.length >= SEEN * edges.length && wrong <= WRONG * seen.length;
  });
  return VIEWS[shown] ?? null;
}

/** For each cell, whether the picture shows a light in it. A moth or the firefly can hide one, and the firefly has its own glow. */
export function lightsIn(theme: Theme, picture: Picture, view: (typeof VIEWS)[number], { cols, rows }: Pick<Maze, 'cols' | 'rows'>, room = UPRIGHT): boolean[] {
  const { glow, glowLight, light } = paletteFor(theme);
  const shades = [glow, glowLight, light(glow, 0.45)];
  const place = placesOf(cols, rows, room)[VIEWS.indexOf(view)];
  return Array.from({ length: cols * rows }, (_, cell) => {
    let points = 0;
    for (let i = 0; i < ACROSS ** 2; i++) {
      const [x, up] = [(i % ACROSS) - (ACROSS - 1) / 2, Math.floor(i / ACROSS) - (ACROSS - 1) / 2].map((steps) => steps * APART);
      const [col, row] = [cell % cols, Math.floor(cell / cols)];
      // The lights of the 3D view stand upright.
      const shade = shadeAt(picture, ...(view === '2D' ? place(col + x, row + up, 0) : place(col + x, row, LIGHT_HEIGHT + up)), room);
      if (shades.some((one) => apart(one, shade) < 0.12)) points++;
    }
    return points >= LIT;
  });
}
