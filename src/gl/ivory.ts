/** The buttons of a canvas: the pieces of ivory and of brass that the page lays around the board, drawn in 2D. The same one takes a move back in every game. */
import { spoken } from '../core/i18n';
import { hex, mix, withAlpha } from './color';
import { roundOf } from './options';
import type { Color, PieceColors, Renderer, Theme } from './types';

/** The values of src/shell/theme/games.css, which a canvas does not read: ivory.test.ts compares them. */
export const IVORY = {
  day: { light: hex(0xfffaf0), dark: hex(0xf0dcb6), edge: hex(0xb48748), ring: hex(0xa26f1f), text: hex(0x2c1a0f) },
  evening: { light: hex(0xf9ebce), dark: hex(0xdfc493), edge: hex(0x7a5628), ring: hex(0x8d6220), text: hex(0x2c1a0f) },
} as const;
export const BRASS = {
  day: { light: hex(0xffe08c), dark: hex(0xf1b043), edge: hex(0xa4661a), text: hex(0x2c1a0f) },
  evening: { light: hex(0xffd781), dark: hex(0xe8a23a), edge: hex(0x865010), text: hex(0x2c1a0f) },
} as const;

/** How far a button stands above what it lies on. */
export const EDGE = 3;

export interface Face { readonly face: Color; readonly shine: Color; readonly edge: Color; readonly ring: Color; readonly ink: Color; /** Over the face while it is pressed. */ readonly wash: Color }
type Faces = Record<'ready' | 'flat' | 'strong', Face>;

/** The light on the upper edge of a button is white in the house, and has a value of its own for an age. */
function facesOf({ ivory, brass }: { ivory: Omit<PieceColors['ivory'], 'glint'> & { glint?: Color }; brass: Omit<PieceColors['brass'], 'shine'> & { shine?: Color } }): Faces {
  const flat = mix(ivory.light, ivory.dark, 0.6);
  const pressed = { ivory: withAlpha(ivory.edge, 0.25), brass: withAlpha(brass.edge, 0.25) };
  return {
    ready: { face: mix(ivory.light, ivory.dark, 0.3), shine: ivory.glint ?? [1, 1, 1, 0.7], edge: ivory.edge, ring: ivory.ring, ink: ivory.text, wash: pressed.ivory },
    flat: { face: flat, shine: withAlpha(flat, 0), edge: ivory.edge, ring: mix(ivory.ring, flat, 0.35), ink: mix(ivory.text, flat, 0.33), wash: pressed.ivory },
    strong: { face: mix(brass.light, brass.dark, 0.55), shine: brass.shine ?? [1, 1, 1, 0.5], edge: brass.edge, ring: brass.edge, ink: brass.text, wash: pressed.brass },
  };
}
const HOUSE = { day: { ivory: IVORY.day, brass: BRASS.day }, evening: { ivory: IVORY.evening, brass: BRASS.evening } };
/** Made once for each light, and for each theme of a site dressed for an age. */
const made = new WeakMap<object, Faces>();
function facesFor({ dark, pageButtons = HOUSE[dark ? 'evening' : 'day'] }: { dark: boolean; pageButtons?: Parameters<typeof facesOf>[0] }): Faces {
  if (!made.has(pageButtons)) made.set(pageButtons, facesOf(pageButtons));
  return made.get(pageButtons)!;
}

/** `flat`: nothing to do with it now. `strong`: of brass, chosen or the best way on. */
export type ButtonLook = keyof Faces;
/** The colours of a look, for a button of another shape and for the holes of its sign. */
export const faceOf = (theme: Theme, look: ButtonLook): Face => facesFor(theme)[look];
/** Of what is written on a button. */
export const inkOf = (theme: Theme, look: ButtonLook): Color => faceOf(theme, look).ink;

export interface ButtonBox { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

const FULL = 999;
const SHINE = { radius: 0.75 };

/**
 * Draws a button without its words, inside its box, and returns the height of their middle. It stands on its edge; pressed or flat, it is down
 * by that edge.
 */
export function drawButton(r: Renderer, { x, y, width, height }: ButtonBox, look: ButtonLook, pressed = false, focused = false, radius = FULL): number {
  const { face, shine, edge, ring, wash } = faceOf(r.theme, look);
  const up = look !== 'flat' && !pressed;
  const tall = height - EDGE;
  const top = up ? y : y + EDGE;
  const round = Math.min(radius, tall / 2, r.theme.pageButtons?.radius ?? FULL);
  if (up) r.rect(x, y + EDGE, width, tall, edge, roundOf(round));
  r.rect(x, top, width, tall, face, roundOf(round));
  if (up) r.rect(x + 2 + round / 2, top + 2.5, width - 4 - round, 1.5, shine, SHINE);
  if (pressed) r.rect(x + 1, top + 1, width - 2, tall - 2, wash, roundOf(round));
  r.rect(x, top, width, tall, ring, roundOf(round, 2));
  if (focused) {
    // A dark line and a light one, for the keyboard: they show on any ground.
    const { halo, line } = r.theme.pageButtons?.focus ?? { halo: IVORY.day.text, line: IVORY.day.light };
    r.rect(x, y, width, height, halo, roundOf(round, 5));
    r.rect(x + 1.5, y + 1.5, width - 3, height - 3, line, roundOf(round - 1.5, 2));
  }
  return top + tall / 2;
}

/** The arrow and the word of the button that takes a move back, for a size of the word. */
const UNDO = spoken({ fr: 'Annuler', en: 'Undo' });
const ARROW = 12 / 14;
const AFTER = 7 / 14;
const BOLD = { weight: 'bold' } as const;

/** The button that takes a move back, whole. Without a move to take back, it is `flat` and its ink is pale: the same place, the same word. */
export function drawUndo(r: Renderer, box: ButtonBox, look: ButtonLook, pressed = false, focused = false, size = 14, radius = FULL, word = UNDO): void {
  const y = drawButton(r, box, look, pressed, focused, radius);
  const ink = inkOf(r.theme, look);
  const arrow = ARROW * size;
  const wide = r.measureText(word, size, BOLD);
  const x = box.x + (box.width - arrow - (word ? AFTER * size + wide : 0)) / 2;
  const head = arrow * 0.42;
  r.line(x, y, x + arrow, y, 2, ink);
  r.line(x, y, x + head, y - head, 2, ink);
  r.line(x, y, x + head, y + head, 2, ink);
  if (word) r.text(word, x + arrow + AFTER * size + wide / 2, y, size, ink, BOLD);
}
