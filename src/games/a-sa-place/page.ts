import { tokensOf } from '../../core/canvasWords';
/** The text on its paper: cut into lines, with what is lit, framed or underlined in it. Made again only when it changes, never in a frame. */
import type { Rect } from '../../core/contract';
import { tied } from '../../core/words';
import type { Renderer } from '../../gl/types';

export const PAPER: Rect = { x: 6, y: 2, width: 324, height: 112 };
/** Over the text, when the page has a line that says what to do: then the text has the rest of the paper. */
export const TASK: Rect = { x: 6, y: 4, width: 324, height: 23 };
export const UNDER_TASK: Rect = { x: 6, y: 25, width: 324, height: 89 };
/** What the room shows after a mistake, and what to do: on the tray, which is empty then. */
export const STRIP: Rect = { x: 8, y: 373, width: 320, height: 68 };
/** The same when things wait there: in the place of the button, which has nothing to do until something moves. */
export const LOW: Rect = { x: 8, y: 424, width: 320, height: 68 };
const MARGIN = 11;
/** Room after each sentence for the sign that says it is true. */
export const TICK = 14;
const LINE = 1.29;
/** On the papers of three lines: their edge stays apart from the letters. */
export const CLOSE = 1.17;
/** Never smaller: a text to read is not a label. */
export const SMALLEST = 16;

/** Letters of a sentence, from one to another. */
export interface Range { readonly sentence: number; readonly from: number; readonly to: number }
/** A part of a sentence that is on one line. */
export interface Run { readonly text: string; readonly sentence: number; readonly from: number; x: number; y: number; readonly width: number; readonly last: boolean }
export interface Layout { readonly size: number; readonly line: number; readonly runs: readonly Run[]; readonly under: readonly { x: number; y: number; width: number }[] }
type Measure = Pick<Renderer, 'measureText'>;

/** Lines of these sentences in letters of this size. `apart`: each sentence begins its own line. */
export function runsOf(r: Measure, sentences: readonly string[], size: number, apart: boolean, width: number, tick = TICK): { runs: Run[]; lines: number } {
  const runs: Run[] = [];
  const wide = (text: string) => r.measureText(text, size);
  const space = wide('a a') - wide('aa');
  let [x, y] = [0, 0];
  sentences.forEach((sentence, index) => {
    const words = tokensOf(tied(sentence));
    if (index > 0) {
      if (apart) [x, y] = [0, y + 1];
      else x += space;
    }
    let from = 0;
    let text = '';
    let start = x;
    let at = 0;
    const end = (last: boolean) => {
      if (text === '') return;
      runs.push({ text, sentence: index, from, x: start, y, width: wide(text), last });
      from = at;
      text = '';
    };
    words.forEach(([word, join], i) => {
      at += join.length;
      const longer = text === '' ? word : `${text}${join}${word}`;
      if (start + wide(longer) + (i === words.length - 1 ? tick : 0) > width && (text !== '' || start > 0)) {
        end(false);
        [start, y, from] = [0, y + 1, at];
        text = word;
      } else text = longer;
      at += word.length;
    });
    x = start + wide(text) + tick;
    end(true);
  });
  return { runs, lines: y + 1 };
}

/** The largest letters that fit: a line for each sentence, then lines of its own, then one sentence after the other. */
export function layOut(r: Measure, sentences: readonly string[], ranges: readonly Range[] = [], paper = PAPER, largest = 22, tick = TICK, apart = LINE): Layout {
  const width = paper.width - 2 * MARGIN;
  const fits = (lines: number, size: number) => lines * size * apart <= paper.height - 5;
  let size = largest + 1;
  let found: ReturnType<typeof runsOf>;
  do found = runsOf(r, sentences, --size, true, width, tick);
  while (found.lines > sentences.length && size > 18);
  while (!fits(found.lines, size) && size > SMALLEST + 1) found = runsOf(r, sentences, --size, true, width, tick);
  if (!fits(found.lines, size)) {
    size = Math.min(largest, 18) + 1;
    do found = runsOf(r, sentences, --size, false, width, tick);
    while (!fits(found.lines, size) && size > SMALLEST);
  }
  const line = size * apart;
  const top = paper.y + (paper.height - found.lines * line) / 2 + line / 2;
  for (const run of found.runs) {
    run.x += paper.x + MARGIN;
    run.y = top + run.y * line;
  }
  return { size, line, runs: found.runs, under: ranges.flatMap((range) => underline(r, found.runs, size, range)) };
}

/** Whether each sentence begins its own line. */
const isApart = ({ runs }: Layout) => runs.every((run, i) => i === 0 || run.sentence === runs[i - 1].sentence || run.y > runs[i - 1].y);

/** The text of a page and the line over it. Under this line, closer lines come before sentences that follow one another. A text that needs the whole paper has it: this line is then for the status only. */
export function layOutPage(r: Measure, task: string, sentences: readonly string[], ranges: readonly Range[]): { task: Layout | null; text: Layout } {
  if (task !== '') {
    const wide = layOut(r, sentences, ranges, UNDER_TASK);
    const close = isApart(wide) ? wide : layOut(r, sentences, ranges, UNDER_TASK, 22, TICK, CLOSE);
    const text = isApart(close) ? close : wide;
    if (text.runs[text.runs.length - 1].y + text.line / 2 <= UNDER_TASK.y + UNDER_TASK.height - 2) return { task: layOut(r, [task], [], TASK, SMALLEST, 0, CLOSE), text };
  }
  return { task: null, text: layOut(r, sentences, ranges) };
}

function underline(r: Measure, runs: readonly Run[], size: number, { sentence, from, to }: Range): { x: number; y: number; width: number }[] {
  return runs.flatMap((run) => {
    const [a, b] = [Math.max(0, from - run.from), Math.min(run.text.length, to - run.from)];
    if (run.sentence !== sentence || b <= a) return [];
    const x = run.x + r.measureText(run.text.slice(0, a), size);
    return [{ x, y: run.y + size * 0.56, width: r.measureText(run.text.slice(0, b), size) - (x - run.x) }];
  });
}
