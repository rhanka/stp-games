/** The buttons of a canvas: the pieces of ivory and of brass that the page lays around the board, drawn in 2D. The same one takes a move back in every game. */
import { spoken } from '../core/i18n';
import { mix, withAlpha } from './color';
import { roundOf } from './options';
import type { Color, Renderer, Theme } from './types';

const hex = (value: string): Color => [1, 3, 5].map((at) => parseInt(value.slice(at, at + 2), 16) / 255).concat(1) as unknown as Color;
/** The values of src/shell/theme/games.css, which a canvas does not read: ivory.test.ts compares them. */
export const IVORY = {
  day: { light: hex('#fffaf0'), dark: hex('#f0dcb6'), edge: hex('#b48748'), ring: hex('#a26f1f'), text: hex('#2c1a0f') },
  evening: { light: hex('#f9ebce'), dark: hex('#dfc493'), edge: hex('#7a5628'), ring: hex('#8d6220'), text: hex('#2c1a0f') },
} as const;
export const BRASS = {
  day: { light: hex('#ffe08c'), dark: hex('#f1b043'), edge: hex('#a4661a'), text: hex('#2c1a0f') },
  evening: { light: hex('#ffd781'), dark: hex('#e8a23a'), edge: hex('#865010'), text: hex('#2c1a0f') },
} as const;

/** How far a button stands above what it lies on. */
export const EDGE = 3;

export interface Face { readonly face: Color; readonly shine: Color; readonly edge: Color; readonly ring: Color; readonly ink: Color; /** Over the face while it is pressed. */ readonly wash: Color }
type Faces = Record<'ready' | 'flat' | 'strong', Face>;

function facesOf(light: 'day' | 'evening'): Faces {
  const [ivory, brass] = [IVORY[light], BRASS[light]];
  const flat = mix(ivory.light, ivory.dark, 0.6);
  const pressed = { ivory: withAlpha(ivory.edge, 0.25), brass: withAlpha(brass.edge, 0.25) };
  return {
    ready: { face: mix(ivory.light, ivory.dark, 0.3), shine: withAlpha([1, 1, 1, 1], 0.7), edge: ivory.edge, ring: ivory.ring, ink: ivory.text, wash: pressed.ivory },
    flat: { face: flat, shine: withAlpha(flat, 0), edge: ivory.edge, ring: mix(ivory.ring, flat, 0.35), ink: mix(ivory.text, flat, 0.33), wash: pressed.ivory },
    strong: { face: mix(brass.light, brass.dark, 0.55), shine: withAlpha([1, 1, 1, 1], 0.5), edge: brass.edge, ring: brass.edge, ink: brass.text, wash: pressed.brass },
  };
}
const FACES = { day: facesOf('day'), evening: facesOf('evening') };

/** `flat`: nothing to do with it now. `strong`: of brass, chosen or the best way on. */
export type ButtonLook = keyof Faces;
/** The colours of a look, for a button of another shape and for the holes of its sign. */
export const faceOf = (theme: Theme, look: ButtonLook): Face => FACES[theme.dark ? 'evening' : 'day'][look];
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
  const round = Math.min(radius, tall / 2);
  if (up) r.rect(x, y + EDGE, width, tall, edge, roundOf(round));
  r.rect(x, top, width, tall, face, roundOf(round));
  if (up) r.rect(x + 2 + round / 2, top + 2.5, width - 4 - round, 1.5, shine, SHINE);
  if (pressed) r.rect(x + 1, top + 1, width - 2, tall - 2, wash, roundOf(round));
  r.rect(x, top, width, tall, ring, roundOf(round, 2));
  if (focused) {
    // A dark line and a light one, for the keyboard: they show on any ground.
    r.rect(x, y, width, height, IVORY.day.text, roundOf(round, 5));
    r.rect(x + 1.5, y + 1.5, width - 3, height - 3, IVORY.day.light, roundOf(round - 1.5, 2));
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
  const x = box.x + (box.width - arrow - AFTER * size - wide) / 2;
  const head = arrow * 0.42;
  r.line(x, y, x + arrow, y, 2, ink);
  r.line(x, y, x + head, y - head, 2, ink);
  r.line(x, y, x + head, y + head, 2, ink);
  r.text(word, x + arrow + AFTER * size + wide / 2, y, size, ink, BOLD);
}
