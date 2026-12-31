// Draws every picture with one WebGL context, away from the page, then copies the result: phones keep few contexts alive.
import { GLRenderer } from '../../gl/renderer';
import { readTheme } from '../../gl/theme';
import { dressed, lightOf } from '../ageLook';
import { dark } from '../colorMode';
import { drawPicture, type Picture } from './picture';
import { contextRestored } from './queue';

/** Beyond this, a small picture costs more than it shows. */
const MAX_PIXEL_RATIO = 2;

const source = document.createElement('canvas');
let shared: GLRenderer | null | undefined;
/** The look and the light of the colours that `shared` has. */
let light = '';

/** Every drawing has the colours of now, also after a change of the light or of the age. */
function refreshLight(renderer: GLRenderer) {
  if (light === lightOf()) return;
  light = lightOf();
  renderer.theme = dressed(readTheme(dark.peek()));
}

/** Null when WebGL2 is missing: the placeholders stay. */
function sharedRenderer(view: { width: number; height: number }): GLRenderer | null {
  if (shared === undefined) {
    try {
      light = lightOf();
      shared = new GLRenderer(source, {
        view,
        theme: dressed(readTheme(dark.peek())),
        reducedMotion: false, // a still picture: it may show a piece in the middle of its move
        onLost: () => {},
        onRestore: () => contextRestored.value++,
      });
    } catch {
      shared = null;
    }
  }
  return shared;
}

/** Draws all the view of a picture on `source`, at this size in pixels. Returns false when it could not. */
function draw(picture: Picture, width: number, height: number, evening: boolean): boolean {
  const renderer = sharedRenderer(picture.view);
  if (!renderer) return false;
  refreshLight(renderer);
  renderer.setView(picture.view);
  renderer.resize(width, height, 1);
  return renderer.frame((r) => drawPicture(r, picture, evening));
}

/** Draws all the view of a picture, `width` pixels wide, on a canvas that the next picture takes back. Null when it could not. */
export function drawPrint(picture: Picture, width: number): HTMLCanvasElement | null {
  const { view } = picture;
  return draw(picture, width, (view.height * width) / view.width, true) ? source : null;
}

/** Draws a picture at the size of `target`, in the colours of the day or of the evening. Returns false when it could not. */
export function paint(picture: Picture, target: HTMLCanvasElement, evening = dark.peek()): boolean {
  const { view, area } = picture;
  const size = Math.round(target.clientWidth * Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
  if (size <= 0) return false;
  try {
    const scale = size / area.size;
    if (!draw(picture, view.width * scale, view.height * scale, evening)) return false;
    // The copy happens before the browser clears the WebGL canvas, which it does between two frames.
    target.width = target.height = size;
    target.getContext('2d')!.drawImage(source, area.x * scale, area.y * scale, size, size, 0, 0, size, size);
    return true;
  } catch (error) {
    // A faulty picture must not take the catalogue down with it.
    console.error(error);
    return false;
  }
}
