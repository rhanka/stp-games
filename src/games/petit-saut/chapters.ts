/**
 * The outline of a round: short chapters, each one with its own idea. An effort is always followed by a breath, and the efforts
 * come out of a shuffled bag, so that no two rounds have the same order and nothing comes back before the rest has been seen.
 */
import { shuffled } from '../../core/random';

/** `twist` is the small rule of the world, `veil` its dusk, snowstorm or mist. */
export type Idea = 'calm' | 'river' | 'road' | 'springs' | 'twist' | 'veil' | 'narrow' | 'crowd';
export const EFFORTS: readonly Idea[] = ['river', 'road', 'springs', 'twist', 'veil', 'narrow', 'crowd'];
/** What can be added to another effort, once far enough. */
const EXTRAS: readonly Idea[] = ['veil', 'narrow', 'crowd'];

export interface Chapter {
  readonly idea: Idea;
  /** A second idea on top of the first one. */
  readonly also: Idea | null;
  /** Its first row. */
  readonly from: number;
  /** Rows it lasts. The last group may go on a little longer. */
  readonly length: number;
  /** The idea has not been met before in this round: it begins with one slow lane. */
  readonly first: boolean;
}

export interface Outline {
  readonly efforts: readonly Idea[];
  readonly chapters: Chapter[];
  readonly bag: Idea[];
}

export const createOutline = (twist: boolean): Outline => ({ efforts: EFFORTS.filter((idea) => twist || idea !== 'twist'), chapters: [], bag: [] });

export const isAbout = (chapter: Chapter, idea: Idea): boolean => chapter.idea === idea || chapter.also === idea;

/** How dense and long the efforts are, from 0 to 1. Still growing after 500 rows: 0.27 at 50, 0.46 at 100, 0.71 at 200. */
export const levelAt = (row: number): number => 1 - Math.exp(-row / 160);

/** Rows for one more percent of speed. */
const ROWS_PER_PERCENT = 25;
const MOST = { calme: 1.1, vif: 1.2 } as const;
/** How much faster the traffic goes than at the start: 1 % every 25 rows, up to a ceiling. */
export const hasteAt = (row: number, pace: keyof typeof MOST): number => Math.min(MOST[pace], 1 + row / ROWS_PER_PERCENT / 100);

/** Never the first effort of a round: the busiest ones. */
const LATER: readonly Idea[] = ['road', 'crowd'];
/** Rows of the first chapter, then of a breath. */
const OPENING = 9;
const BREATH = 4;
/** From this row on, two ideas can come together. */
const TOGETHER = 120;

function drawEffort({ efforts, bag, chapters }: Outline, random: () => number): Idea {
  if (bag.length === 0) {
    bag.push(...shuffled(random, efforts));
    const last = chapters[chapters.length - 2]?.idea;
    if (bag[bag.length - 1] === last) bag.unshift(bag.pop()!);
    while (chapters.length === 1 && LATER.includes(bag[bag.length - 1])) bag.unshift(bag.pop()!);
  }
  return bag.pop()!;
}

/** The chapter that the row `row` belongs to, made when the rows get there. */
export function nextChapter(outline: Outline, random: () => number, row: number): Chapter {
  const { chapters } = outline;
  const last = chapters[chapters.length - 1];
  if (last && row < last.from + last.length) return last;
  let chapter: Chapter;
  if (!last) chapter = { idea: 'calm', also: null, from: 0, length: OPENING, first: true };
  else if (last.idea !== 'calm') chapter = { idea: 'calm', also: null, from: row, length: BREATH + Math.floor(random() * 3), first: false };
  else {
    const level = levelAt(row);
    const idea = drawEffort(outline, random);
    const met = (one: Idea) => chapters.some((other) => isAbout(other, one));
    // Two ideas together are never new ones.
    const others = EXTRAS.filter((extra) => extra !== idea && met(extra));
    const also = row >= TOGETHER && met(idea) && others.length > 0 && random() < 0.25 + level * 0.5 ? others[Math.floor(random() * others.length)] : null;
    chapter = { idea, also, from: row, length: Math.round(7 + level * 9 + random() * 3), first: !met(idea) };
  }
  chapters.push(chapter);
  return chapter;
}

/** Place in `chapters` of the one that a row belongs to. */
export function chapterAt({ chapters }: Outline, row: number): number {
  let at = chapters.length - 1;
  while (at > 0 && chapters[at].from > row) at--;
  return at;
}
