/** The look « Emo »: the figures of `themes/emo.json` on a board of marble, among candles. Data and drawing are apart: this file says which figure is which piece. */
import type { PlayerToken } from '../../../core/contract';
import { mix } from '../../../gl/color';
import { bake } from '../../../gl3d/bake';
import { type Solid, createSolid } from '../../../gl3d/solid';
import { toneOf } from '../../../gl3d/stuffs';
import { type CampData, type FigureData, type Part, type ThemeData, drawFigure, drawParts, lightOf, paintsOf } from '../../../gl3d/theme';
import type { Area, Renderer3D } from '../../../gl3d/types';
import { SEATED_AREA, VIEW } from '../layout';
import { BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK, type Kind, kindOf } from '../rules';
import data from '../themes/emo.json' with { type: 'json' };
import type { Skin } from '../view3d';

type Role = 'king' | 'queen' | 'bishop' | 'knight' | 'rook' | 'pawn';
const ROLES: Record<Kind, Role> = { [PAWN]: 'pawn', [KNIGHT]: 'knight', [BISHOP]: 'bishop', [ROOK]: 'rook', [QUEEN]: 'queen', [KING]: 'king' };
const theme = data as unknown as ThemeData & { camps: readonly (CampData & Record<Role, FigureData> & { token: { path: string; color: string; line: string } })[]; things: readonly Part[]; marks: Record<'last' | 'corner' | 'chosen', string>; line: readonly [phone: number, wide: number] };
const paints = paintsOf(theme.palette);
const campPaints = theme.camps.map(({ palette }) => paintsOf(palette));
const light = lightOf(theme);
const [last, corner, chosen] = [theme.marks.last, theme.marks.corner, theme.marks.chosen].map((name) => paints[name].color);

const HEIGHTS: Record<Kind, number> = { [PAWN]: 0.99, [KNIGHT]: 1.2, [BISHOP]: 1.26, [ROOK]: 0.92, [QUEEN]: 1.6, [KING]: 1.52 };
const FOOT = 0.36;

const isWide = ({ width }: Area) => width > 1.5 * VIEW.width;
const TOP = 8;
/** As wide as this height lets the board be, all its pieces in view. */
const WIDTH = 414;
/** One pixel of the page at least on the far row, on a phone of 360; a large screen needs less. */
const [LINE, LINE_WIDE] = theme.line;

const solids = new Map<number, Solid>();
const draws = new Map<number, (r3: Renderer3D) => void>();
const drawOf = (piece: number, wide: number) => {
  const key = piece * 2 + (wide === LINE ? 0 : 1);
  if (!draws.has(key)) {
    const camp = piece > 0 ? 0 : 1;
    const role = ROLES[kindOf(piece)];
    draws.set(key, (r3) => {
      // Each camp looks at the other one.
      if (piece > 0) r3.rotateY(Math.PI);
      drawFigure(r3, theme.camps[camp], campPaints[camp], role, theme.camps[camp][role], wide);
    });
  }
  return draws.get(key)!;
};
/** Of the table: the same as TABLE_TOP of gl3d/board, whose file would come with this one. A test holds it. */
export const GROUND = -0.42;
/** The pieces of each round when their shadows were last drawn. */
const shown = new WeakMap<object, number>();
const drawThings = (r3: Renderer3D) => drawParts(r3, theme.things, paints);

const emo: Skin = {
  tokens: theme.camps.map(({ palette, token }) => ({ path: token.path, light: palette[token.color].color, shade: palette[token.line].color })) as [PlayerToken, PlayerToken],
  heights: HEIGHTS,
  foot: FOOT,
  drawPiece(r3, piece) {
    const wide = isWide(r3.free) ? LINE_WIDE : LINE;
    r3.shadow(0, 0.004, 0, 2.9 * FOOT, 2.9 * FOOT);
    r3.still(`emo ${piece}`, bake, drawOf(piece, wide), wide);
  },
  /** For the touch, a foot and a body as tall as the figure: its wings and its spikes are not a place to aim at. */
  solidOf(piece) {
    let solid = solids.get(piece);
    if (!solid) {
      const height = HEIGHTS[kindOf(piece)];
      const wide = kindOf(piece) === ROOK ? 0.32 : 0.2;
      solids.set(piece, (solid = createSolid((r3) => {
        r3.cylinder(0, 0.06, 0, FOOT, 0.12, paints.frame.color);
        r3.cylinder(0, height / 2, 0, wide, height, paints.frame.color);
      })));
    }
    return solid;
  },
  squares: [paints.squareLight.color, paints.squareDark.color],
  // For the last move, more of the colour on a light square.
  marks: { last: [mix(paints.squareLight.color, last, 0.7), mix(paints.squareDark.color, last, 0.47)], corner, chosen: [chosen, chosen] },
  border: paints.frame.color,
  material: 'stone',
  under(r3, look, pieces, moving, pose) {
    r3.push();
    r3.material(paints.ground.matter);
    r3.box(0, GROUND - 0.012, -9, 70, 0.04, 50, paints.ground.color);
    r3.pop();
    // The shadows of models are drawn again only when asked: once, when all is at rest. What moves has its soft shadow.
    let now = Math.round(100 * pose);
    for (const { square, piece } of pieces) now = (Math.imul(now, 31) + square * 13 + piece) | 0;
    if (moving || now === shown.get(look)) return;
    look.shadows = (look.shadows ?? 0) + 1;
    shown.set(look, now);
  },
  toneOf: (color, square) => toneOf({ color, material: 'stone', vary: 0.07 }, square),
  areaOf(free) {
    if (!isWide(free)) return SEATED_AREA;
    const x = Math.max(free.x + TOP, VIEW.width - WIDTH);
    return { x, y: TOP, width: VIEW.width - x, height: SEATED_AREA.y + SEATED_AREA.height - TOP };
  },
  things(r3, back) {
    const wide = isWide(r3.free);
    r3.translate(wide ? 6.4 : 2.2, 0.01, wide ? -2.4 : -back - 2.3);
    r3.still('emo things', bake, drawThings);
  },
  lookOf(look, free) {
    const { mood, stage, lamp } = look;
    return mood ? {
      ...look,
      mood: { ...mood, ...light.mood },
      backdrop: undefined,
      shadows: 0,
      lamp: lamp && light.lamp,
      stage: stage && isWide(free) ? { min: [-8.6, stage.min[1], stage.min[2]], max: [8.6, stage.max[1], stage.max[2]] } : stage,
    } : look;
  },
};

export default emo;
