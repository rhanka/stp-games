// The paper of the voice, laid out with the real rules: the stage of round.css, the places of placeBoard.ts, what is touched in Écris, et hop !
import { expect, it } from 'vitest';
import type { Rect } from '../../core/contract';
import { againRect, RAIL, textWidth, thoughtRect, VIEW } from '../../games/ecris-et-hop/layout';
import { voice } from '../../games/ecris-et-hop/voice';
import { texts } from '../../voice/texts';
import { paperBeside, placeBoard, type Size } from '../placeBoard';
import sheet from '../theme/round.css?raw';

const css = sheet.replace(/\/\*[^]*?\*\//g, '');

/** The value of a property in the first rule of this selector that has it, from `from` on. */
function valueOf(selector: string, property: string, from = 0): string {
  for (let at = css.indexOf(`${selector} {`, from); at >= 0; at = css.indexOf(`${selector} {`, at + 1)) {
    const found = new RegExp(`[{;]\\s*${property}: ([^;]+);`).exec(css.slice(at, css.indexOf('}', at)));
    if (found) return found[1];
  }
  throw new Error(`${selector}: no ${property}`);
}
const NARROW = css.indexOf('@media (max-width: 359px)');

/** Boxes from the corner of the screen, in pixels. `text`: 1, or 2 for a text at 200 %. */
function lay({ width, height }: Size, { lang = 'fr', text = 1, why = false, buttons = false }: { lang?: 'fr' | 'en'; text?: number; why?: boolean; buttons?: boolean } = {}) {
  const px = (value: string) => parseFloat(value) * (value.endsWith('rem') ? 16 * text : 1);
  const edge = px(/max\(([\d.]+rem)/.exec(valueOf('.play-body', 'padding'))![1]);
  const top = edge + px(valueOf('.play-bar', 'height')) + px(valueOf('.play-body', 'gap'));
  const stage = { width: width - 2 * edge, height: height - top - edge };
  const placed = buttons ? placeBoard(stage, VIEW, { width: 336, height: 52 }, { width: 100, height: 220 }) : placeBoard(stage, VIEW);
  const beside = paperBeside(placed);
  const most = (selector: string) => Math.min(px(/([\d.]+rem)/.exec(valueOf(selector, 'max-width'))![1]), beside ?? stage.width);
  const paperWidth = beside === null ? most('.g-paper') : most('.stage-beside .g-paper');

  const narrow = width < 360 ? NARROW : 0;
  const [size, line] = narrow
    ? [px(valueOf('.g-paper', 'font-size', narrow)), px(valueOf('.g-paper', 'line-height', narrow))]
    : /([\d.]+rem)\/([\d.]+rem)/.exec(valueOf('.g-paper', 'font'))!.slice(1).map(px);
  const small = /([\d.]+rem)\/([\d.]+rem)/.exec(valueOf('.g-paper > small', 'font'))!.slice(1).map(px);
  const [above, right, below, left] = valueOf('.g-paper', 'padding').split(' ').map(px);
  const room = paperWidth - left - right;
  /** As a browser: a word goes to the next line when it does not fit. */
  const linesOf = (sentence: string, letters: number, weight = 1) => {
    let [lines, used] = [1, 0];
    for (const word of sentence.split(' ')) {
      const wide = widthOf(word, letters) * weight;
      expect(wide, `"${word}" is cut`).toBeLessThanOrEqual(room);
      const next = used === 0 ? wide : used + SPACE * letters + wide;
      if (next > room) [lines, used] = [lines + 1, wide];
      else used = next;
    }
    return lines;
  };
  const words = voice.start[lang].reduce((sum, sentence) => sum + linesOf(sentence, size) * line, 0);
  const more = why ? linesOf(texts[lang].none, small[0], REGULAR) * (narrow ? px(valueOf('.g-paper > small', 'line-height', narrow)) : small[1]) : 0;
  const paperHeight = Math.max(px(valueOf('.g-paper', 'min-height')), above + words + more + below) + EDGE;
  const start = edge + (beside === null ? (stage.width - paperWidth) / 2 : 0);
  const paper: Rect = { x: start, y: top, width: paperWidth, height: paperHeight };
  const inGame = ({ x, y, width, height }: Rect): Rect =>
    ({ x: edge + placed.left + x * placed.scale, y: top + placed.top + y * placed.scale, width: width * placed.scale, height: height * placed.scale });
  /** The thought and its arrow, with the 4 units of `targetAt`; then the rail, the pieces and the buttons. */
  const grown = ({ x, y, width, height }: Rect): Rect => ({ x: x - 4, y: y - 4, width: width + 8, height: height + 8 });
  const touched = [grown(thoughtRect(null)), grown(againRect(thoughtRect(null))), { x: 0, y: RAIL.y, width: VIEW.width, height: VIEW.height - RAIL.y }].map(inGame);
  return { paper, beside, touched, board: inGame({ x: 0, y: 0, ...VIEW }) };
}
/** Of the shade under the paper, that looks like a part of it. */
const EDGE = 4;
/** Between two words, and a sign of a sentence, in the size of the letters. */
const SPACE = 0.278;
const widthOf = (word: string, size: number) => {
  const letters = word.replace(/[’,.:!]/g, '');
  return textWidth(letters, size) + (word.length - letters.length) * SPACE * size;
};
/** Letters that are not bold are narrower. */
const REGULAR = 0.93;

it('counts the width of a sentence as the browser does, or a little more', () => {
  // In the size of the letters, measured in Chromium on 23 December 2026 with the font of the page. The first ones are those of 0.24.4.
  const measured = [
    ['Aide l’escargot : écris ce qu’il a dans sa bulle.', 20], ['Choisis les morceaux du mot, puis le grand bouton.', 22.7],
    ['Help the snail: write what is in its bubble.', 18.4], ['Choose the pieces of the word, then the big button.', 23],
  ] as const;
  const wide = (sentence: string) => {
    const words = sentence.split(' ');
    return words.reduce((sum, word) => sum + widthOf(word, 1), (words.length - 1) * SPACE);
  };
  for (const [sentence, width] of measured) {
    expect(wide(sentence), sentence).toBeGreaterThanOrEqual(width);
    expect(wide(sentence), sentence).toBeLessThan(width * 1.2);
  }
  // No sentence of a start is wider than the widest one measured.
  for (const sentence of [...voice.start.fr, ...voice.start.en]) expect(wide(sentence), sentence).toBeLessThanOrEqual(23 * 1.2);
});

const meet = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const FLAT = [[1280, 800], [1280, 720], [1180, 820], [1920, 1080], [1024, 768], [844, 390], [640, 360]] as const;
const UPRIGHT = [[800, 1280], [768, 1024], [720, 1280], [412, 915], [360, 640], [320, 568]] as const;
const SIZES = [...FLAT, ...UPRIGHT];
/** The tablet of the owner, in both hands, with a text at 200 %. */
const LARGE = [[1280, 800], [800, 1280]] as const;

it.each([...SIZES.map((size) => [...size, 1] as const), ...LARGE.map((size) => [...size, 2] as const)])('is whole, readable and over nothing to touch: %i x %i, text x %i', (width, height, text) => {
  for (const lang of ['fr', 'en'] as const) {
    for (const why of [false, true]) {
      const { paper, touched } = lay({ width, height }, { lang, text, why });
      const about = `${lang}${why ? ', without a voice' : ''}: ${JSON.stringify(paper)}`;
      expect(paper.width, about).toBeGreaterThanOrEqual(200);
      expect(paper.x + paper.width, about).toBeLessThanOrEqual(width);
      expect(paper.y + paper.height, about).toBeLessThanOrEqual(height);
      for (const [index, target] of touched.entries()) expect(meet(paper, target), `${about}, target ${index}: ${JSON.stringify(target)}`).toBe(false);
    }
  }
});

it.each(FLAT)('is beside the whole game on a screen held flat, also when its view has buttons: %i x %i', (width, height) => {
  for (const buttons of [false, true]) {
    const { paper, beside, board } = lay({ width, height }, { buttons, why: true });
    if (buttons && beside === null) {
      expect(width, 'only a phone held sideways has no room').toBeLessThan(700);
      continue;
    }
    expect(paper.width).toBeGreaterThanOrEqual(200);
    expect(meet(paper, board)).toBe(false);
  }
});

it.each(UPRIGHT)('stays far from the big button on a screen held upright, where the message can be under the box: %i x %i', (width, height) => {
  const { paper, touched } = lay({ width, height }, { buttons: true, why: true });
  expect(paper.width).toBeGreaterThanOrEqual(290);
  expect(meet(paper, touched[2])).toBe(false);
  // The place of the message is left: what GameCanvas.tsx writes for it does not count.
  expect(valueOf('.stage .stage-message:has(.g-paper)', 'top')).toMatch(/^0 !important/);
  expect(valueOf('.stage .stage-message:has(.g-paper)', 'height')).toMatch(/^auto !important/);
  expect(valueOf('.stage .stage-message:has(.g-paper)', 'align-content')).toBe('start');
});
