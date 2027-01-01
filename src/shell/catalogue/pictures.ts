import { signal } from '@preact/signals';
import { spoken } from '../../core/i18n';
import { insist, noteShelf } from '../../pwa/update';
import { painted } from '../theme/painted';
import type { Picture } from './picture';
import type { Solid } from './solid';

/** What the games draw themselves, empty until the file of their shelf is there: the catalogue does not wait for it. */
export const pictures = signal<Readonly<Record<string, Picture | Solid>>>({});

export const isSolid = (picture: Picture | Solid): picture is Solid => 'parts' in picture;

/** The games without a painted box, each one with the file of its shelf. A game can write on its box: there is a list for each language. */
const drawn = spoken({ fr: () => import('virtual:pictures-fr'), en: () => import('virtual:pictures-en') });
const behind = spoken({ fr: () => import('virtual:spare-pictures-fr'), en: () => import('virtual:spare-pictures-en') });
let spare: Promise<void> | undefined;

let shelves: ReturnType<typeof drawn> | undefined;
const asked = new Set<unknown>();

/** Loads the shelf of a game without a painted box, once one of its boxes is near the screen. A failure can be tried again. */
export async function loadShelf(id: string): Promise<void> {
  let file: unknown;
  try {
    const load = (await (shelves ??= insist(drawn))).default[id];
    if (!load || asked.has(load)) return;
    asked.add(file = load);
    const { default: boxes, address } = await insist(load);
    pictures.value = { ...pictures.peek(), ...boxes };
    noteShelf(address);
  } catch (error) {
    shelves = undefined;
    asked.delete(file);
    console.error(error);
  }
}

/** What draws the 2D view of a game. It never waits for the script of the boxes, nor fails with it. */
export const loadPainter = () => insist(() => import('./painter'));
/** What draws these boxes, with its own light. */
export const loadSolidPainter = () => insist(() => import('./solidPainter'));

/** Adds the drawings of the games whose box is painted, once, when a box could not be loaded. A failure can be tried again. */
export function loadSparePictures(): Promise<void> {
  return spare ??= insist(behind).then((module) => { pictures.value = { ...module.default, ...pictures.peek() }; }, (error: unknown) => {
    spare = undefined;
    console.error(error);
  });
}

/** Loads the addresses of the painted pictures. Without them, the quiet backgrounds stay. */
export async function loadPictures() {
  await insist(() => import('../theme/pictures')).then((module) => { painted.value = module.default; }, (error: unknown) => {
    painted.value = {};
    void loadSparePictures();
    console.error(error);
  });
}
