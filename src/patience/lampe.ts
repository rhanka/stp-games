/** The look for grown-ups of every patience: thin linen cards on green baize, under one lamp, with their box beside them. A game has it in its own `parts/lampe.ts`. */
import { mix } from '../gl/color';
import { type CardPose, pushCard } from '../gl3d/cards/card';
import type { Renderer3D } from '../gl3d/types';
import type { Suit } from './cards';
import type { Mark } from './figures';
import {
  drawAgainSign, drawBlank, drawCloth, drawHidden, drawInk, drawMark, drawOpen, drawPack, drawPlace, drawPlaceMark, drawShade, drawShaded, drawSlate, drawTurning, REAL_SHAPE, underLamp,
} from './realCards3d';
import { LIGHTS, SALON } from './salon';
import type { Skin } from './view3d';

const { back, card: { paper }, table: { felt, line, night } } = SALON;
const [DAY, EVENING] = [underLamp(LIGHTS.day), underLamp(LIGHTS.evening)];

/** What is the same in Solitaire, which has a view of its own. */
export const LAMP = {
  shape: REAL_SHAPE,
  pitch: (56 * Math.PI) / 180,
  converge: 0.955,
  margin: { x: -14, y: -22 },
  models: { blank: drawBlank, hidden: drawHidden, open: drawOpen, shaded: drawShaded, turning: drawTurning },
  mark: drawMark,
  again: drawAgainSign,
  /** On the table, under a card. */
  under(r3: Renderer3D, { x, y, z, spin }: Readonly<CardPose>): void {
    if (y > 0.45) return;
    r3.push();
    r3.translate(x, 0, z);
    r3.rotateY(spin);
    drawShade(r3);
    r3.pop();
  },
} as const;

/** `id`: of the game, for the name under which its models are kept. */
export const lampLook = (id: string, dark: boolean) => {
  const mood = dark ? EVENING : DAY;
  return { set: `${id}-lampe`, mood, backdrop: mood.backdrop };
};

/** A place that is sewn in the cloth: the family that it waits for, and its width, in units of a card; or what it is for, and whether it is a slab of slate. */
export interface Sewn { readonly suit?: Suit; readonly wide?: number; readonly mark?: Mark; readonly slate?: boolean }

/** All that never moves. On a small phone held flat the columns go apart, and leave no side for the box: `isApart`. */
export function drawTable(r3: Renderer3D, slots: readonly Readonly<CardPose>[], sewn: (index: number) => Sewn | null, isApart: boolean): void {
  drawCloth(r3, 36, 19);
  slots.forEach((pose, i) => {
    const place = sewn(i);
    if (!place) return;
    pushCard(r3, { ...pose, y: 0.003 });
    if (place.slate) drawSlate(r3);
    else drawPlace(r3, place.suit ?? null, place.wide);
    if (place.mark) drawPlaceMark(r3, place.mark, place.slate);
    r3.pop();
  });
  if (isApart) return;
  r3.push();
  r3.translate(-5.6, 0, 0.9);
  r3.rotateY(0.32);
  drawPack(r3);
  r3.pop();
}

/** The look of a game of this engine, from its places alone. Nothing of the engine is imported here but types: see `Style.ink`. `slate`: the name of the place that is a slab, in a game whose places show what they are for. */
export const lampeOf = (id: string, slate?: string): Skin => ({
  ...LAMP,
  needs: 18,
  // The same table in 2D: the baize alone.
  flat: {
    cloth: felt, line, edged: true, back: { ground: back, line: paper },
    ground2d(r) {
      r.clear(r.theme.dark ? mix(felt, night, 0.4) : felt);
    },
  },
  // Nothing rises from the cloth, and a place says what it is for in the games that ask for it.
  placeOf: (place) => ({ ...place, rise: 0, mark: slate || place.home ? place.mark : undefined }),
  ink: (r3, _, part, size, strip, read) => drawInk(r3, ...read, part === 'strip' ? strip : 99, part === 'side', size),
  look: ({ dark }, { columns, rows }) => ({ ...lampLook(id, dark), stage: { min: [-columns / 2 - 3, -0.1, -rows / 2 - 2], max: [columns / 2 + 2, 2.6, rows / 2 + 2] } }),
  still: (r3, _, slots, places, spread) => drawTable(r3, slots, (i) => {
    const { bare, home, mark, name } = places[i];
    if (bare) return null;
    if (!home) return slate ? { mark, slate: name === slate } : {};
    // The families follow one another. When each one covers the edge of the one before it, their places are narrower, side by side.
    const seen = places[i + 1]?.home ? (slots[i + 1].x - slots[i].x) * 48 - 3 : 48;
    return { suit: places.slice(0, i).filter((place) => place.home).length as Suit, wide: Math.min(48, Math.round(seen)) };
  }, spread > 1.01),
});
