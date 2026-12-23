/** Colours of the toys and of the table, made once for each theme. The room gets dark in the dark theme, the toys stay lively. */
import { mix } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import type { SceneLook, Vec3 } from '../types';

const PAINTS = [
  'red', 'orange', 'yellow', 'green', 'leaf', 'teal', 'blue', 'water', 'purple', 'pink', 'cream', 'white', 'grey', 'ink', 'wood', 'pine', 'walnut', 'brass',
] as const;
export type Paint = (typeof PAINTS)[number];
/** `shade` is the side away from the light, in the flat view. */
export type Paints = Readonly<Record<Paint, { readonly face: Color; readonly shade: Color }>>;

export interface Room {
  readonly paints: Paints;
  /** The two tones of a button that cannot act now. */
  readonly dim: Readonly<Record<'main' | 'plain', { readonly face: Color; readonly shade: Color }>>;
  readonly look: SceneLook;
  readonly planks: readonly [Color, Color, Color];
  readonly joint: Color;
  /** Warm paper under a text, and its ink. They keep 7:1 in both themes. */
  readonly paper: Color;
  readonly paperEdge: Color;
  readonly ink: Color;
  readonly quietInk: Color;
  /** Soft dark veil of the shadows in the flat view. */
  readonly veil: Color;
}

/** From the left and a little behind: shadows fall to the lower right, and the front of a thing shows its thickness. */
export const TABLE_LIGHT: Vec3 = [-0.55, 1, -0.22];

const WHITE: Color = [1, 0.985, 0.955, 1];
const CREAM: Color = [0.99, 0.93, 0.81, 1];
const INK: Color = [0.17, 0.11, 0.09, 1];
const NIGHT: Color = [0.1, 0.075, 0.1, 1];

/** Farther from grey, like a coat of lacquer. */
function lively([r, g, b]: Color, amount: number): Color {
  const grey = 0.3 * r + 0.59 * g + 0.11 * b;
  const at = (value: number) => Math.min(1, Math.max(0, grey + (value - grey) * amount));
  return [at(r), at(g), at(b), 1];
}

/** `distance` is the one of the camera: what lies far behind the toys melts into the room. */
export function createRoom(theme: Theme, distance = 20): Room {
  const [blue, orange, red, teal, green, yellow, purple, pink] = theme.pieces;
  const wood = mix(mix(orange, INK, 0.27), CREAM, 0.26);
  const faces: Record<Paint, Color> = {
    red: lively(red, 1.35),
    orange: lively(orange, 1.1),
    yellow: lively(yellow, 1.15),
    green: lively(green, 1.55),
    leaf: mix(lively(green, 1.5), INK, 0.36),
    teal: lively(teal, 2),
    blue: lively(blue, 1.7),
    water: lively(mix(blue, teal, 0.62), 2.1),
    purple: lively(purple, 1.45),
    pink: lively(pink, 1.15),
    cream: CREAM,
    white: WHITE,
    grey: mix(WHITE, INK, 0.42),
    ink: INK,
    wood,
    pine: mix(wood, CREAM, 0.5),
    walnut: mix(wood, INK, 0.5),
    brass: mix(lively(yellow, 1.25), orange, 0.32),
  };
  const paints = Object.fromEntries(PAINTS.map((name) => [name, { face: faces[name], shade: mix(faces[name], INK, name === 'white' ? 0.14 : 0.24) }])) as Record<Paint, { face: Color; shade: Color }>;
  const board = theme.dark ? mix(faces.walnut, NIGHT, 0.42) : mix(wood, CREAM, 0.1);
  const wall = theme.dark ? mix(NIGHT, orange, 0.07) : mix(CREAM, wood, 0.2);
  const dimmed = ({ face, shade }: { face: Color; shade: Color }) => ({ face: mix(face, board, 0.5), shade: mix(shade, board, 0.5) });
  return {
    paints,
    dim: { main: dimmed(paints.yellow), plain: dimmed(paints.cream) },
    look: { background: wall, light: TABLE_LIGHT, ambient: 0.56, shadow: [0.13, 0.06, 0.04, theme.dark ? 0.5 : 0.34], fog: { near: distance + 2.5, far: distance + 13, color: wall } },
    planks: [board, mix(board, theme.dark ? INK : CREAM, 0.13), mix(board, INK, 0.09)],
    joint: mix(board, INK, 0.5),
    paper: CREAM,
    paperEdge: mix(CREAM, faces.wood, 0.6),
    ink: INK,
    quietInk: mix(INK, faces.wood, 0.28),
    veil: [0.13, 0.06, 0.04, 0.24],
  };
}

/** Gives the room of a theme, made again only when the theme changes. */
export function createRoomOf(distance?: number): (theme: Theme) => Room {
  let known: Theme | null = null;
  let room: Room;
  return (theme) => {
    if (theme !== known) {
      known = theme;
      room = createRoom(theme, distance);
    }
    return room;
  };
}
