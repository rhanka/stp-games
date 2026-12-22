// Draws every picture with one WebGL context, away from the page, then copies the result: phones keep few contexts alive.
import { signal } from '@preact/signals';
import type { GameModule } from '../../core/contract';
import { GLRenderer } from '../../gl/renderer';
import { readTheme } from '../../gl/theme';
import { dark } from '../colorMode';
import { prepareCover, type PreparedCover } from './cover';

/** Beyond this, a small picture costs more than it shows. */
const MAX_PIXEL_RATIO = 2;
/** Milliseconds of drawing per frame, so that scrolling stays smooth with many games. */
const BUDGET = 8;

/** Changes when the context is back after a loss: pictures that could not be drawn can be tried again. */
export const contextRestored = signal(0);

/** Rounds already played for a picture, kept so that a new theme only costs one drawing. */
const prepared = new WeakMap<GameModule, PreparedCover>();

const source = document.createElement('canvas');
let shared: GLRenderer | null | undefined;

/** Null when WebGL2 is missing: the placeholders stay. */
function sharedRenderer(view: { width: number; height: number }): GLRenderer | null {
  if (shared === undefined) {
    try {
      shared = new GLRenderer(source, {
        view,
        theme: readTheme(dark.peek()),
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

/** Draws the picture of a game at the size of `target`. Returns false when it could not. */
export function paint(module: GameModule, target: HTMLCanvasElement): boolean {
  const { view } = module.meta;
  const size = Math.round(target.clientWidth * Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
  const renderer = size > 0 ? sharedRenderer(view) : null;
  if (!renderer) return false;
  try {
    let cover = prepared.get(module);
    if (!cover) {
      cover = prepareCover(module);
      prepared.set(module, cover);
    }
    const { game, area } = cover;
    const scale = size / area.size;
    if (renderer.theme.dark !== dark.peek()) renderer.theme = readTheme(dark.peek());
    renderer.setView(view);
    renderer.resize(view.width * scale, view.height * scale, 1);
    if (!renderer.frame((r) => game.render(r))) return false;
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

const queue = new Set<() => void>();
let frame = 0;

function drain() {
  const start = performance.now();
  frame = 0;
  for (const job of queue) {
    queue.delete(job);
    job();
    if (performance.now() - start > BUDGET) break;
  }
  if (queue.size > 0) frame = requestAnimationFrame(drain);
}

/** Runs the job in one of the next frames. Returns the cancellation. */
export function schedule(job: () => void): () => void {
  queue.add(job);
  frame ||= requestAnimationFrame(drain);
  return () => queue.delete(job);
}
