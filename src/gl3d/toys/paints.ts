/**
 * Colours of the toys, of their table and of the pieces to press. A toy keeps its lacquer by day and in the evening: it is the light of the
 * room that changes, as for the boards. The flat view has the table of the theme.
 */
import { mix } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import type { Material } from '../materials';
import { project } from '../picking';
import { SIGNAL, shadeAt, tableLook, WOODS } from '../places/table';
import type { Camera, MutableVec3, SceneLook, Vec3 } from '../types';

const hex = (value: string): Color => [1, 3, 5].map((at) => parseInt(value.slice(at, at + 2), 16) / 255).concat(1) as unknown as Color;

const INK = hex('#2c1a0f');
const FACES = {
  red: hex('#d8333f'), orange: hex('#f0892b'), yellow: hex('#f6bf3c'), green: hex('#6cbf46'), leaf: hex('#3b8a45'), teal: hex('#1f9c93'), blue: hex('#2f72b8'),
  water: hex('#2f9fc0'), purple: hex('#7a5cc0'), pink: hex('#ef8fb0'), cream: hex('#f8ead0'), white: hex('#fffaf2'), grey: hex('#9a948f'), ink: INK,
  wood: WOODS.maple, pine: hex('#ecd0a0'), walnut: WOODS.walnut, brass: WOODS.brass,
} as const;
export type Paint = keyof typeof FACES;
const PAINTS = Object.keys(FACES) as Paint[];
/** `shade` is the side away from the light, in the flat view. */
export type Paints = Readonly<Record<Paint, { readonly face: Color; readonly shade: Color }>>;

const VARNISHED: readonly Paint[] = ['wood', 'pine', 'walnut'];
/** What a thing of this paint is made of. */
export const MATTER = Object.fromEntries(PAINTS.map((name) => [
  name, name === 'brass' ? 'brass' : name === 'water' ? 'water' : VARNISHED.includes(name) ? 'varnish' : 'enamel',
])) as Record<Paint, Material>;

/** The lacquers, the same in every room. */
export const PAINTED: Paints = Object.fromEntries(PAINTS.map((name) => [
  name, { face: FACES[name], shade: mix(FACES[name], INK, name === 'white' || name === 'cream' ? 0.16 : 0.26) },
])) as Record<Paint, { face: Color; shade: Color }>;

/** The pieces that the page lays over a round: the values of src/shell/theme/games.css, which a canvas does not read. */
export const PIECES = {
  day: {
    ivory: { light: hex('#fffaf0'), dark: hex('#f0dcb6'), edge: hex('#b48748'), ring: hex('#a26f1f') },
    brass: { light: hex('#ffe08c'), dark: hex('#f1b043'), edge: hex('#a4661a'), ring: hex('#a4661a') },
  },
  evening: {
    ivory: { light: hex('#f9ebce'), dark: hex('#dfc493'), edge: hex('#7a5628'), ring: hex('#8d6220') },
    brass: { light: hex('#ffd781'), dark: hex('#e8a23a'), edge: hex('#865010'), ring: hex('#865010') },
  },
} as const;
export const FOCUS = { line: hex('#fffdf8'), halo: hex('#12306b') } as const;
/** Where something can be done. */
export const MARK = { fill: hex('#45b8f0'), rim: hex('#12303f') } as const;
export { SIGNAL };

/** Colours of a piece to press: ready, or lying flat because it cannot act now. */
export interface PieceColors { readonly face: Color; readonly shine: Color; readonly edge: Color; readonly ring: Color; readonly ink: Color }
const pieceOf = ({ light, dark, edge, ring }: { light: Color; dark: Color; edge: Color; ring: Color }): { ready: PieceColors; flat: PieceColors } => {
  const face = mix(light, dark, 0.45);
  const flat = mix(light, dark, 0.65);
  return { ready: { face, shine: light, edge, ring, ink: INK }, flat: { face: flat, shine: flat, edge, ring: mix(ring, flat, 0.4), ink: mix(INK, flat, 0.27) } };
};

export interface Room {
  readonly paints: Paints;
  readonly look: SceneLook;
  /** `main` is of brass, `plain` of ivory. */
  readonly pieces: Readonly<Record<'main' | 'plain', { ready: PieceColors; flat: PieceColors }>>;
  readonly planks: readonly [Color, Color, Color];
  readonly joint: Color;
  /** Ivory under a text, and its ink. They keep 7:1 in both themes. */
  readonly paper: Color;
  readonly paperEdge: Color;
  readonly ink: Color;
  readonly quietInk: Color;
  /** Soft dark veil of the shadows in the flat view. */
  readonly veil: Color;
}

/** From the left and a little behind: the light of the room. Shadows fall to the lower right. */
export const TABLE_LIGHT: Vec3 = [-0.55, 1, -0.42];

/** The table that the scene of a game shows: its camera, the height of its top, and how far behind the origin the things of the room begin. */
export interface Setting { camera: Camera; width: number; top: number; back: number; /** Of the far edge on the screen. */ horizon: number; /** Without the books and the cup, where the game has something of its own. */ lampOnly?: boolean }

function lookOf(theme: Theme, setting: Setting | undefined): SceneLook {
  if (!setting) return {};
  const { camera, width, top, back, horizon } = setting;
  const shade: MutableVec3 = [0, 0, 0];
  project(camera, ...shadeAt(back, top), shade);
  const look = tableLook(theme, back, { shade: [shade[0], shade[1]], horizon, width });
  return {
    ...look,
    lamp: look.lamp && { ...look.lamp, at: [look.lamp.at[0], look.lamp.at[1] + top, look.lamp.at[2]] },
    stage: { min: [-6, top - 0.1, -back - 2.4], max: [6, top + 3.4, 6] },
  };
}

export function createRoom(theme: Theme, setting?: Setting): Room {
  const board = theme.dark ? mix(WOODS.table, INK, 0.3) : mix(WOODS.maple, WOODS.table, 0.22);
  const { ivory, brass } = theme.dark ? PIECES.evening : PIECES.day;
  return {
    paints: PAINTED,
    look: lookOf(theme, setting),
    pieces: { main: pieceOf(brass), plain: pieceOf(ivory) },
    planks: [board, mix(board, theme.dark ? INK : FACES.cream, 0.13), mix(board, INK, 0.09)],
    joint: mix(board, INK, 0.5),
    paper: mix(ivory.light, ivory.dark, 0.3),
    paperEdge: ivory.ring,
    ink: INK,
    quietInk: mix(INK, WOODS.maple, 0.24),
    veil: [0.13, 0.06, 0.04, 0.28],
  };
}

/** Gives the room of a theme, made again only when the theme changes. */
export function createRoomOf(setting?: Setting): (theme: Theme) => Room {
  let known: Theme | null = null;
  let room: Room;
  return (theme) => {
    if (theme !== known) {
      known = theme;
      room = createRoom(theme, setting);
    }
    return room;
  };
}
