/** The look for grown-ups: a tournament set on a board of maple and walnut, on a desk of green baize, in the soft light of a sitting room. */
import { hex } from '../../../gl/color';
import { drawDesk, inSalon } from '../../../boards/salon/desk';
import { STUFFS, made, toneOf } from '../../../gl3d/stuffs';
import { FEET, HEIGHTS, drawPiece3D, solidOf } from '../staunton';
import type { Area, Renderer3D } from '../../../gl3d/types';
import { SEATED_AREA, VIEW } from '../layout';
import { kindOf } from '../rules';
import type { Skin } from '../view3d';

const { maple, walnut, mahogany } = STUFFS;

/** On a wide screen, the board goes up to the bar and to the left, for the buttons of the view are at its right. */
const isWide = ({ width }: Area) => width > 1.5 * VIEW.width;
const TOP = 8;
/** As wide as this height lets the board be, all its pieces in view. */
const WIDTH = 414;

const DIAL = hex(0xf4ecd8);
const HAND = hex(0x1d1a18);
/** Its two dials: where each one is, then its hands, in turns, long and wide. Each player has some minutes left. */
const DIALS = [
  { x: -0.56, hands: [[0.965, 0.2, 0.045], [0.58, 0.3, 0.03]] },
  { x: 0.56, hands: [[0.985, 0.2, 0.045], [0.82, 0.3, 0.03]] },
] as const;
/** The clock of the two players: a case of mahogany, two dials, and two buttons, the one of who waits pressed down. */
const drawClock = (r3: Renderer3D) => {
  const wood = made(r3, STUFFS.mahogany, 2);
  r3.box(0, 0.07, 0, 2.5, 0.14, 0.96, wood, 0.05);
  r3.box(0, 0.68, 0, 2.3, 1.16, 0.78, wood, 0.08);
  for (const { x, hands } of DIALS) {
    r3.push();
    r3.translate(x, 0.7, 0.39);
    r3.rotateX(Math.PI / 2);
    r3.cylinder(0, 0, 0, 0.48, 0.1, made(r3, STUFFS.brass));
    r3.material('satin');
    r3.cylinder(0, 0.04, 0, 0.42, 0.05, DIAL);
    for (let i = 0; i < 12; i++) {
      r3.push();
      r3.rotateY((i * Math.PI) / 6);
      r3.box(0, 0.066, -0.35, 0.028, 0.01, i % 3 ? 0.05 : 0.1, HAND);
      r3.pop();
    }
    for (const [turn, length, width] of hands) {
      r3.push();
      r3.rotateY(-turn * 2 * Math.PI);
      r3.box(0, 0.075, -length / 2, width, 0.012, length + 0.04, HAND);
      r3.pop();
    }
    r3.pop();
    r3.cylinder(x, x > 0 ? 1.32 : 1.28, 0, 0.13, 0.16, made(r3, STUFFS.brass));
  }
};

/** One thing on the desk, whole: behind the board, or at its side on a wide screen, clear of a board that turns. */
const things = (r3: Renderer3D, back: number) => {
  drawDesk(r3, back);
  const wide = isWide(r3.free);
  r3.translate(wide ? 7.1 : 1.9, 0.01, wide ? -2.7 : -back - 2.6);
  r3.rotateY(wide ? -0.5 : -0.2);
  drawClock(r3);
};

const salon: Skin = {
  heights: HEIGHTS,
  foot: Math.max(...Object.values(FEET)),
  drawPiece(r3, piece) {
    // Where it touches the board, whatever the light.
    const wide = 2.9 * FEET[kindOf(piece)];
    r3.shadow(0, 0.004, 0, wide, wide);
    drawPiece3D(r3, piece);
  },
  solidOf,
  squares: [maple.color, walnut.color],
  border: mahogany.color,
  material: maple.material,
  toneOf: (color, square) => toneOf({ color, material: maple.material, vary: 0.09 }, square),
  areaOf(free) {
    if (!isWide(free)) return SEATED_AREA;
    const x = Math.max(free.x + TOP, VIEW.width - WIDTH);
    return { x, y: TOP, width: VIEW.width - x, height: SEATED_AREA.y + SEATED_AREA.height - TOP };
  },
  things,
  lookOf(look, free) {
    const { mood, stage } = look;
    return { ...inSalon(look), stage: mood && stage && isWide(free) ? { min: [-8.6, stage.min[1], stage.min[2]], max: [8.6, stage.max[1], stage.max[2]] } : stage };
  },
};

export default salon;
