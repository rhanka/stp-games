/**
 * Entry of the ergonomics debugger, a chunk loaded only on demand: see src/main.tsx and docs/ERGONOMICS.md.
 * It must import types only from the rest of the app. A static import back to the entry chunk, which waits for this
 * one at its top level, could block the start.
 */
import { type Defect, inspect, phoneScale } from './check';
import { createMeasure } from './measure';
import { createOverlay } from './overlay';
import { endBoard, inspectPage, readPage, type Size } from './page';
import { type FrameSource, type Recording, recordFrames } from './record';
import type { MeasureText, TextBox } from './shapes';

export { startCount } from './count';

export interface FrameReport {
  game: string;
  mode: 'light' | 'dark';
  screen: { width: number; height: number };
  view: { width: number; height: number };
  /** CSS px per logical unit: on this screen now, and at 360 x 640, where the defects are judged. */
  scale: number;
  phoneScale: number;
  defects: Defect[];
  texts: Pick<TextBox, 'value' | 'size' | 'box'>[];
}

export interface ErgoApi {
  /** Checks the last frame drawn; null when no game is on screen. */
  report(): FrameReport | null;
  /** Checks the texts and the controls of the page around the canvas. Positions are in CSS px on this screen. */
  page(): Defect[];
  /** Size of the board now, then as the end panel would leave it; null when no game is on screen. */
  board(): Size | null;
  boardAtEnd(): Size | null;
  /** Shows or hides the overlay. */
  show(visible: boolean): void;
}

declare global {
  interface Window {
    /** Present only when the address holds `?debug=ergo` or `?debug=ergo-data`. */
    stpErgo?: ErgoApi;
  }
}

const textOf = (selector: string) => document.querySelector(selector)?.textContent ?? null;

export function start(source: FrameSource, visible: boolean): void {
  let last: Recording | null = null;
  recordFrames(source, (recording) => {
    last = recording;
  });

  let family = '';
  let measure: MeasureText | null = null;
  const report = (): FrameReport | null => {
    // In 3D the canvas covers the screen: the box of the game gives the scale.
    const box = document.querySelector('.stage .board');
    if (!box || !last) return null;
    const { view, theme, calls } = last;
    if (!measure || theme.fontFamily !== family) {
      family = theme.fontFamily;
      measure = createMeasure(theme);
    }
    const shell = {
      title: textOf('.play-bar h1'),
      score: textOf('.score'),
      status: textOf('.status'),
      end: textOf('#end-message'),
    };
    // The shape really given on the page, as GameCanvas writes it on the stage (`data-shape`).
    const upright = document.querySelector('.stage')?.getAttribute('data-shape') === 'upright';
    const { defects, texts } = inspect({ view, theme, calls, measure, shell, upright });
    return {
      game: /^#\/jeu\/([^/]+)/.exec(location.hash)?.[1] ?? '',
      mode: theme.dark ? 'dark' : 'light',
      screen: { width: window.innerWidth, height: window.innerHeight },
      view,
      scale: box.getBoundingClientRect().width / view.width,
      phoneScale: phoneScale(view, upright),
      defects,
      texts: texts.map(({ value, size, box }) => ({ value, size, box })),
    };
  };

  let overlay: { remove(): void } | null = null;
  const show = (wanted: boolean) => {
    if (wanted === (overlay !== null)) return;
    overlay?.remove();
    overlay = wanted ? createOverlay(report) : null;
  };
  const board = () => {
    const box = document.querySelector('.stage .board')?.getBoundingClientRect();
    return box ? { width: box.width, height: box.height } : null;
  };
  window.stpErgo = { report, page: () => inspectPage(readPage()), board, boardAtEnd: () => (last ? endBoard(last.view) : null), show };
  show(visible);
}
