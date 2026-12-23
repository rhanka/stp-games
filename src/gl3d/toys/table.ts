/**
 * The table of the toys, in the room of the house: its camera, its planks, the shadows, and the pieces of ivory and brass of both views.
 * A game lays its touch areas out in logical units, then `layOn` tells where the same rectangle lies on the table.
 */
import { withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import { type CameraRig, createRig } from '../camera';
import { perspective } from '../matrix';
import { pickGround } from '../picking';
import { BEHIND, drawThings, PLANKS, UNDER } from '../places/table';
import type { Area, Camera, MutableVec3, Renderer3D } from '../types';
import { BOLD_LEFT, BOLD, outline, ring, rotated, rounded } from './options';
import { FOCUS, MARK, type Room, type Setting, TABLE_LIGHT } from './paints';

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
  /** Of the ground at a height of `top` metres: its z drawn at this height of the screen, or -Infinity above the horizon. */
  groundAt(y: number, top: number): number;
  /** Half of the width of the ground, in metres, that fills `aside` logical units on each side of the origin, at this z. */
  halfAt(aside: number, z: number, top: number): number;
  /** Height on the screen of the ground at this z. */
  heightOf(z: number, top: number): number;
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
  const [sin, cos] = [Math.sin(pitch * DEGREES), Math.cos(pitch * DEGREES)];
  const focal = unit * distance;
  const away = (z: number, top: number) => distance - z * cos - top * sin;
  return Object.assign(rig, {
    distance,
    groundAt(at: number, top: number) {
      const slope = (at - y) / focal;
      const down = sin + slope * cos;
      return down > 0.02 ? (slope * (distance - top * sin) + top * cos) / down : -Infinity;
    },
    halfAt: (aside: number, z: number, top: number) => (aside * away(z, top)) / focal,
    heightOf: (z: number, top: number) => y + (focal * (z * sin - top * cos)) / away(z, top),
  });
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
const JOINT = 0.02;
/** Logical units beyond what the page leaves free: the table also goes on under its buttons, to the sides of the screen. */
const BEYOND = 120;

/** What `createRoomOf` needs for the scene of a table whose toys end `back` metres behind the origin. */
export function settingOf(camera: TableCamera, width: number, top: number, back: number): Setting {
  return { camera, width, top, back, horizon: camera.heightOf(-back - BEHIND, top) };
}

/** The table from side to side of the screen and down to its foot, whatever the screen, with the lamp, the books and the cup of the house at its far side. */
export function drawTable(r3: Renderer3D, camera: TableCamera, { top, back, lampOnly }: Pick<Setting, 'top' | 'back' | 'lampOnly'>): void {
  const { free } = r3;
  const far = -back - BEHIND;
  const near = Math.min(camera.distance * 0.7, Math.max(4, camera.groundAt(Math.max(r3.height, free.y + free.height) + BEYOND, top)));
  const aside = Math.max(r3.width / 2 - Math.min(0, free.x), Math.max(r3.width, free.x + free.width) - r3.width / 2) + BEYOND / 2;
  const half = camera.halfAt(aside, far, top);
  r3.push();
  r3.material('wood');
  r3.box(0, top - 0.26, (near + far) / 2, 2 * half + 0.04, 0.4, near - far + 0.04, UNDER, 0.06);
  for (let i = Math.floor(far / PLANK); i * PLANK < near; i++) {
    const from = Math.max(far, i * PLANK);
    const to = Math.min(near, (i + 1) * PLANK) - JOINT;
    if (to - from < 0.1) continue;
    r3.material('wood', i + 50);
    r3.box(0, top - 0.05, (from + to) / 2, 2 * half, 0.1, to - from, PLANKS[(i + 70) % PLANKS.length]);
  }
  r3.material('satin');
  r3.translate(0, top, 0);
  drawThings(r3, back, lampOnly);
  r3.pop();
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

/** How far a piece stands above the table. */
const THICKNESS = 4;
const PLAIN: ButtonLook = {};
/** Room of an icon beside its label. */
const ICON = 24;

/** A piece of ivory or brass, as those of the page. Its label is made of strong ink, never less than 12 units high. */
export function drawButton(r: Renderer, room: Room, rect: Area, label: string, { tone = 'plain', icon = 'none', focused, pressed, dim, called, size = 16 }: ButtonLook = PLAIN): void {
  const { ready, flat } = room.pieces[called ? 'main' : tone];
  const { face, shine, edge, ring: rim, ink } = dim ? flat : ready;
  const down = dim ? THICKNESS : pressed ? THICKNESS - 1 : 0;
  const height = rect.height - THICKNESS;
  const radius = Math.min(height / 2, 20);
  const top = rect.y + down;
  if (called) r.rect(rect.x - 5, rect.y - 5, rect.width + 10, rect.height + 10, MARK.fill, outline(radius + 5, 3.5));
  if (!dim) {
    r.rect(rect.x + 1, rect.y + 6, rect.width - 2, rect.height, room.veil, rounded(radius));
    r.rect(rect.x, rect.y + THICKNESS, rect.width, height, edge, rounded(radius));
  }
  r.rect(rect.x, top, rect.width, height, face, rounded(radius));
  if (!dim) r.rect(rect.x + radius * 0.5, top + 3, rect.width - radius, height * 0.17, shine, rounded(height * 0.08));
  r.rect(rect.x, top, rect.width, height, rim, outline(radius, 2));
  const cy = top + height / 2;
  const beside = icon === 'none' ? 0 : label === '' ? 16 : ICON;
  let fit = size;
  while (fit > 12 && r.measureText(label, fit, BOLD) + beside > rect.width - 18) fit--;
  const width = r.measureText(label, fit, BOLD) + beside;
  const left = rect.x + (rect.width - width) / 2;
  if (icon !== 'none') drawIcon(r, ink, icon, left + 8, cy);
  if (label !== '') r.text(label, left + beside, cy, fit, ink, BOLD_LEFT);
  if (focused) drawFocus(r, room, rect.x, top, rect.width, height, radius);
}

const arrow = [0, 0, 0, 0, 0, 0];
function drawIcon(r: Renderer, ink: Color, icon: ButtonIcon, x: number, y: number): void {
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

/** What the keyboard, or the finger, would play: a white line and a blue halo, to be seen on any colour. */
export function drawFocus(r: Renderer, _room: Room, x: number, y: number, width: number, height: number, radius: number): void {
  r.rect(x - 5, y - 5, width + 10, height + 10, FOCUS.halo, outline(radius + 5, 3));
  r.rect(x - 2.5, y - 2.5, width + 5, height + 5, FOCUS.line, outline(radius + 2.5, 2.5));
}

/** A plate of ivory, as the messages of the page: a text stands on it. */
export function drawPaper(r: Renderer, room: Room, x: number, y: number, width: number, height: number, radius = 10): void {
  r.rect(x + 1, y + 4, width - 2, height, room.veil, rounded(radius));
  r.rect(x, y, width, height, room.paper, rounded(radius));
  r.rect(x, y, width, height, room.paperEdge, outline(radius, 1.5));
}

const kite = [0, 0, 0, 0, 0, 0, 0, 0];
/** A star of brass with an edge of ink, for something done well. `radius` goes to its points. */
export function drawStar(r: Renderer, { ink, paints }: Room, x: number, y: number, radius: number): void {
  for (let layer = 0; layer < 2; layer++) {
    const far = layer === 0 ? radius : radius * 0.74;
    for (let i = 0; i < 5; i++) {
      const angle = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      kite[0] = x;
      kite[1] = y;
      for (let k = 0; k < 3; k++) {
        const reach = k === 1 ? far : far * 0.52;
        kite[2 + 2 * k] = x + reach * Math.cos(angle + ((k - 1) * Math.PI) / 5);
        kite[3 + 2 * k] = y + reach * Math.sin(angle + ((k - 1) * Math.PI) / 5);
      }
      r.poly(kite, layer === 0 ? ink : paints.yellow.face);
    }
  }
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
