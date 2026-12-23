/**
 * The table of the toys: its camera, its planks, the shadows, and the painted buttons of both views.
 * A game lays its touch areas out in logical units, then `layOn` tells where the same rectangle lies on the table.
 */
import { withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import { type CameraRig, createRig } from '../camera';
import { perspective } from '../matrix';
import { pickGround } from '../picking';
import type { Area, Camera, MutableVec3, Renderer3D } from '../types';
import { BOLD, BOLD_LEFT, outline, ring, rotated, rounded } from './options';
import { type Room, TABLE_LIGHT } from './paints';

const DEGREES = Math.PI / 180;

export interface TableCameraInit {
  /** Height of the eye above the horizon, in degrees. Default: 50. */
  pitch?: number;
  /** Vertical angle of view, in degrees. Default: 30. */
  fov?: number;
  /** Where the origin of the table is on the screen, and how many logical units one metre takes there, from left to right. */
  x: number;
  y: number;
  unit: number;
}

export interface TableCamera extends CameraRig {
  /** From the eye to the origin of the table, in metres. */
  readonly distance: number;
}

/** A player on a chair, who looks straight ahead: things on one line from left to right have the same size. */
export function createTableCamera(view: { width: number; height: number }, { pitch = 50, fov = 30, x, y, unit }: TableCameraInit): TableCamera {
  const area = { x: 0, y: 0, width: view.width, height: view.height };
  const distance = view.height / 2 / Math.tan((fov / 2) * DEGREES) / unit;
  const rig = createRig({}, area, 0, pitch * DEGREES, (projection) => {
    perspective(projection, fov * DEGREES, view.width / view.height, distance / 5, distance * 6);
    // Slides the picture without turning the eye.
    projection[8] = 1 - (2 * x) / view.width;
    projection[9] = (2 * y) / view.height - 1;
    return distance;
  });
  return Object.assign(rig, { distance });
}

const corner: MutableVec3 = [0, 0, 0];

/** The place on the table drawn under a rectangle of the screen: centre, and size at that centre. */
export interface Laid {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
}

/** Call it when the game is created, not in a frame. `height` is the one of the surface, in metres. */
export function layOn(camera: Camera, rect: Area, height = 0): Laid {
  const at = (x: number, y: number): [number, number] => {
    if (!pickGround(camera, x, y, corner, height)) throw new Error('layOn: this rectangle is not on the table');
    return [corner[0], corner[2]];
  };
  const middle = rect.y + rect.height / 2;
  const [left] = at(rect.x, middle);
  const [right] = at(rect.x + rect.width, middle);
  const centre = rect.x + rect.width / 2;
  const back = at(centre, rect.y)[1];
  const front = at(centre, rect.y + rect.height)[1];
  return { x: (left + right) / 2, z: (back + front) / 2, width: right - left, depth: front - back };
}

const PLANK = 1.5;
const PLANK_LENGTH = 9;

/**
 * Planks from left to right, their top at height `y`, from `back` to `front`. `slide` moves them to the left with the camera of a
 * long game.
 */
export function drawPlanks(r3: Renderer3D, { planks, joint }: Room, back: number, front: number, y = 0, slide = 0, half = 11): void {
  const rows = Math.ceil((front - back) / PLANK);
  r3.box(0, y - 0.2, front - (rows * PLANK) / 2, half * 2, 0.32, rows * PLANK, joint);
  for (let row = 0; row < rows; row++) {
    const z = front - (row + 0.5) * PLANK;
    // Each row starts elsewhere, and its pieces go round when they leave the picture.
    const from = ((((row * 3.7 - slide) % PLANK_LENGTH) + PLANK_LENGTH) % PLANK_LENGTH) - half - PLANK_LENGTH;
    for (let i = 0; from + i * PLANK_LENGTH < half; i++) {
      const left = Math.max(-half, from + i * PLANK_LENGTH + 0.02);
      const right = Math.min(half, from + (i + 1) * PLANK_LENGTH - 0.02);
      if (right <= left) continue;
      r3.box((left + right) / 2, y - 0.05, z, right - left, 0.1, PLANK - 0.04, planks[(row + i + Math.round((slide + from) / PLANK_LENGTH) + 300) % 3]);
    }
  }
}

/** The same planks from above, for the flat view. */
export function drawFlatPlanks(r: Renderer, { planks, joint }: Room, top = 0): void {
  const height = 52;
  for (let row = 0, y = top; y < r.height; row++, y += height) {
    r.rect(0, y, r.width, height, planks[row % 3]);
    r.rect(0, y, r.width, 1.5, joint);
    r.rect(((row * 137) % 260) + 40, y, 1.5, height, joint);
  }
}

/** Shadow of a thing that stands on a surface at height `y`, or that is `lift` metres above it. */
export function drawToyShadow(r3: Renderer3D, x: number, y: number, z: number, width: number, depth: number, lift = 0): void {
  const far = lift + 0.12;
  r3.shadow(x - (TABLE_LIGHT[0] / TABLE_LIGHT[1]) * far, y + 0.004, z - (TABLE_LIGHT[2] / TABLE_LIGHT[1]) * far, width * 1.3 + lift * 0.3, depth * 1.3 + lift * 0.3);
  // Where it touches, the shadow is darker.
  if (lift < 0.05) r3.shadow(x, y + 0.006, z, width * 1.12, depth * 1.12);
}

/** Drawn on a button, so that a child who cannot read knows it. */
export type ButtonIcon = 'back' | 'again' | 'go' | 'none';

export interface ButtonLook {
  /** `main` is the one that goes on. */
  tone?: 'main' | 'plain';
  icon?: ButtonIcon;
  focused?: boolean;
  pressed?: boolean;
  /** Cannot act now: paler. It still answers. */
  dim?: boolean;
  /** Asks to be pressed. */
  called?: boolean;
  size?: number;
}

const THICKNESS = 5;
const PLAIN: ButtonLook = {};

/** A key of painted wood. Its label is made of strong ink, never less than 12 units high. */
export function drawButton(r: Renderer, room: Room, rect: Area, label: string, { tone = 'plain', icon = 'none', focused, pressed, dim, called, size = 16 }: ButtonLook = PLAIN): void {
  const { paints } = room;
  const down = pressed ? THICKNESS - 2 : 0;
  const { face, shade } = dim ? room.dim[tone] : tone === 'main' ? paints.yellow : paints.cream;
  const height = rect.height - THICKNESS;
  if (called) r.rect(rect.x - 4, rect.y - 4, rect.width + 8, rect.height + 8, paints.red.face, outline(15, 4));
  if (!pressed) r.rect(rect.x + 2, rect.y + 4, rect.width, rect.height, room.veil, rounded(12));
  r.rect(rect.x, rect.y + down, rect.width, rect.height - down, shade, rounded(11));
  r.rect(rect.x, rect.y + down, rect.width, height, face, rounded(11));
  const cy = rect.y + down + height / 2;
  const room4icon = icon === 'none' ? 0 : 24;
  let fit = size;
  while (fit > 12 && r.measureText(label, fit, BOLD) + room4icon > rect.width - 12) fit--;
  const width = r.measureText(label, fit, BOLD) + room4icon;
  const left = rect.x + (rect.width - width) / 2;
  if (icon !== 'none') drawIcon(r, room, icon, left + 8, cy);
  r.text(label, left + room4icon, cy, fit, room.ink, BOLD_LEFT);
  if (focused) drawFocus(r, room, rect.x, rect.y + down, rect.width, rect.height - down, 11);
}

const arrow = [0, 0, 0, 0, 0, 0];
function drawIcon(r: Renderer, { ink }: Room, icon: ButtonIcon, x: number, y: number): void {
  if (icon === 'go') {
    arrow[0] = x - 6; arrow[1] = y - 8; arrow[2] = x + 8; arrow[3] = y; arrow[4] = x - 6; arrow[5] = y + 8;
    r.poly(arrow, ink);
    return;
  }
  // An arrow that turns back; "again" adds the wall that it comes back to.
  r.line(x - 4, y - 3, x + 4, y - 3, 3, ink);
  r.line(x + 4, y - 3, x + 7, y, 3, ink);
  r.line(x + 7, y, x + 7, y + 3, 3, ink);
  r.line(x + 7, y + 3, x + 4, y + 6, 3, ink);
  r.line(x + 4, y + 6, x - 1, y + 6, 3, ink);
  arrow[0] = x - 3; arrow[1] = y - 9; arrow[2] = x - 3; arrow[3] = y + 3; arrow[4] = x - 9; arrow[5] = y - 3;
  r.poly(arrow, ink);
  if (icon === 'again') r.line(x - 10, y - 9, x - 10, y + 6, 3, ink);
}

/** What the keyboard, or the finger, would play: two rings, to be seen on any colour. */
export function drawFocus(r: Renderer, room: Room, x: number, y: number, width: number, height: number, radius: number): void {
  r.rect(x - 5, y - 5, width + 10, height + 10, room.ink, outline(radius + 5, 3));
  r.rect(x - 2.5, y - 2.5, width + 5, height + 5, room.paints.white.face, outline(radius + 2.5, 2.5));
}

/** A label of warm paper. */
export function drawPaper(r: Renderer, room: Room, x: number, y: number, width: number, height: number, radius = 10): void {
  r.rect(x + 1.5, y + 3, width, height, room.veil, rounded(radius));
  r.rect(x, y, width, height, room.paperEdge, rounded(radius));
  r.rect(x + 1.5, y + 1.5, width - 3, height - 3, room.paper, rounded(radius - 1.5));
}

const faded = (color: Color, alpha: number): Color => (alpha < 1 ? withAlpha(color, alpha) : color);

/** A hand that shows a gesture: the tip of its finger is at `x`, `y`. `press` goes from 0, up, to 1, on the thing. */
export function drawHand(r: Renderer, room: Room, x: number, y: number, press: number, alpha = 1): void {
  if (alpha <= 0) return;
  const lift = (1 - press) * 12;
  if (press > 0.6) r.circle(x, y, 9 + 26 * (press - 0.6), faded(room.paints.yellow.face, alpha), ring(4));
  const hx = x + lift * 0.5;
  const hy = y + lift;
  for (let layer = 0; layer < 2; layer++) {
    const grow = layer === 0 ? 2.2 : 0;
    const color = faded(layer === 0 ? room.ink : room.paints.white.face, alpha);
    r.rect(hx - 6 - grow, hy - 2 - grow, 13 + 2 * grow, 34 + 2 * grow, color, rounded(6.5 + grow)); // finger
    r.rect(hx - 6 - grow, hy + 20 - grow, 34 + 2 * grow, 26 + 2 * grow, color, rounded(9 + grow)); // palm
    r.rect(hx - 17 - grow, hy + 22 - grow, 20 + 2 * grow, 12 + 2 * grow, color, rotated(6 + grow, 0.7)); // thumb
  }
  for (let i = 0; i < 2; i++) r.line(hx + 9 + i * 8, hy + 22, hx + 9 + i * 8, hy + 30, 1.8, faded(room.ink, alpha));
}
