/** The tray of the cards, and what stands around it on a wide screen, where the things behind it leave most of the table empty: they come to its sides. */
import type { Color } from '../../gl/types';
import { type BoardSize, TABLE_TOP } from '../board/board';
import type { Lamp, Renderer3D, SceneLook } from '../types';
import { WOODS, drawBooks, drawCup, drawLamp } from '../places/table';

/** Cloth at height 0 in a frame of dark wood, `rim` wide, with a line of brass. It stands on the table. */
export function drawTray(r3: Renderer3D, rim: number, { columns, rows }: BoardSize, cloth: Color): void {
  const high = 0.13;
  r3.material('varnish', 5);
  r3.box(0, (TABLE_TOP - 0.05) / 2, 0, columns + 2 * rim, -TABLE_TOP - 0.05, rows + 2 * rim, WOODS.frame, 0.05);
  for (const end of [-1, 1]) {
    r3.material('varnish', 7 + end);
    r3.box(0, (high - 0.2) / 2, end * (rows + rim) / 2, columns + 2 * rim, high + 0.2, rim, WOODS.frame, 0.06);
    r3.box(end * (columns + rim) / 2, (high - 0.2) / 2, 0, rim, high + 0.2, rows + 2 * rim, WOODS.frame, 0.06);
    r3.material('brass');
    r3.box(0, high, end * (rows + rim) / 2, columns + rim + 0.04, 0.012, 0.045, WOODS.brass);
    r3.box(end * (columns + rim) / 2, high, 0, 0.045, 0.012, rows + rim, WOODS.brass);
  }
  r3.material('felt', 3);
  r3.box(0, -0.05, 0, columns, 0.1, rows, cloth, 0);
}

/** From the middle of the tray: a tray that turns never touches them. */
const PLACES = {
  lamp: { x: -8.1, z: -3.1, turn: 0, size: 1.1 },
  books: { x: -8.2, z: 2.7, turn: 0.5, size: 1.05 },
  cup: { x: 7.9, z: -3.3, turn: -0.4, size: 1.15 },
  own: { x: 8.4, z: 2.7, turn: -0.24, size: 0.86 },
} as const;
/** Half of the width of the table that must be seen for them, in metres. */
export const WIDE = 9.6;

/** The group of the caller stands on the table. `own` draws a thing of the game: its box. */
export function drawAround(r3: Renderer3D, own: (r3: Renderer3D) => void): void {
  for (const [{ x, z, turn, size }, draw] of [[PLACES.lamp, drawLamp], [PLACES.books, drawBooks], [PLACES.cup, drawCup], [PLACES.own, own]] as const) {
    r3.push();
    r3.translate(x, 0, z);
    r3.rotateY(turn);
    r3.scale(size);
    draw(r3);
    r3.pop();
  }
}

/** The look of the table with its lamp there: in the evening its light comes with it. */
export function lookAround(look: SceneLook): SceneLook {
  const lamp: Lamp | undefined = look.lamp && { ...look.lamp, at: [PLACES.lamp.x, look.lamp.at[1], PLACES.lamp.z] };
  const { min, max } = look.stage!;
  return { ...look, lamp, stage: { min: [Math.min(min[0], -11), min[1], min[2]], max: [Math.max(max[0], 11), max[1], max[2]] } };
}
