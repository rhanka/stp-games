/**
 * What a game of the family says of itself: its board, its pieces, its rules and its texts. The rest is common (docs/BOARD_FAMILY.md): the
 * round, the computer, the hint, taking back, both views, the keyboard.
 */
import type { GameCover, TutorialStep } from '../core/contract';
import type { Words } from '../core/words';
import type { Color, Renderer, Theme } from '../gl/types';
import type { BoardCamera, BoardSize } from '../gl3d/board/board';
import type { Stuff } from '../gl3d/stuffs';
import type { Renderer3D, SceneLook } from '../gl3d/types';
import type { Strength } from './search';

/** Side 0 starts and has the dark pieces, side 1 has the light ones. */
export type Side = 0 | 1;

/** One gesture of a move, on a cell of the board: a piece enters, a piece is chosen, it goes there, a piece of the other side leaves, or changes sides, a place goes away. `over`: the piece
 * that is jumped on the way leaves at once, before the next jump. */
export interface Step { readonly does: 'place' | 'lift' | 'land' | 'take' | 'swap' | 'sink'; readonly cell: number; readonly over?: number }

/** `reason` is a key of `texts.reasons`. `cells`: what decided, to be shown. */
export interface End { readonly winner: Side | null; readonly reason: string; readonly cells?: readonly number[] }

/**
 * A round, changed in place: the search plays and takes back thousands of moves. A move is a number, chosen by the game. No drawing, no time.
 */
export interface Position {
  /** The piece of each cell, row by row; 0: none. */
  readonly board: ArrayLike<number>;
  readonly turn: Side;
  moves(): number[];
  /** The moves that the search looks at, the best ones first, when `moves` has too many. */
  likely?(): number[];
  play(move: number): void;
  /** Takes the last move back. */
  undo(): void;
  end(): End | null;
  /** How good the position is for the side to play, far below `WIN`. */
  value(): number;
  /** The same number for the same position and side to play: the search then looks at it once. */
  key?(): number;
  /** What the player touches, in this order. The search never asks for it. */
  steps(move: number): readonly Step[];
}

export type LevelName = 'facile' | 'moyen' | 'difficile';

/** The place of the cells in the 2D view: the middle of the first one, and from one to the next. */
export interface Layout { readonly x: number; readonly y: number; readonly cell: number }

/** When the two sides are not alike: their names, instead of those of the colours. */
export interface SideTexts {
  names: readonly [string, string];
  /** The option that says which side the player has. Without it, that of who starts: the sides have names, and are alike. */
  choose?: string;
  /** What a side has to do in the whole round, said until the first gesture: at most 38 letters. */
  goals: readonly [string, string];
  wins: readonly [string, string];
}

export interface FamilyTexts {
  title: string;
  summary: string;
  learning: string;
  /** Of this game only: the lines about the keyboard and the view are common. */
  rules: Words[];
  /** What decided, after "Tu gagnes : ". */
  reasons: Readonly<Record<string, string>>;
  sides?: SideTexts;
}

/** Against the computer: its level and its side. A game can be easier then, for one side or for both. */
export interface Rival { readonly level: LevelName; readonly side: Side }

export interface BoardGame<P extends Position = Position> {
  id: string;
  texts: FamilyTexts;
  size: BoardSize;
  /** False for a place of the grid that is not on the board. */
  isCell?(cell: number): boolean;
  /** Without a rival, the usual rules. */
  start(rival?: Rival): P;
  /** Two strengths for two sides that are not alike: that of side 0, then that of side 1. */
  levels: Readonly<Record<LevelName, Strength | readonly [Strength, Strength]>>;
  /** What the side to play has to do now, after "À toi : ". `done` are the gestures already made. At most 24 letters. */
  ask(position: P, done: readonly Step[]): string;
  /** Under the name of a side. `done`: the gestures already made, which the position does not know yet. */
  plate(position: P, side: Side, done: readonly Step[]): string;
  /** What the computer plays from memory, such as a fair first move: the search then looks at nothing. */
  opening?(position: P, random: () => number): number | null;
  /** Why a move is good, for the hint: at most 38 letters. */
  why?(position: P, move: number): string;
  /** What a move achieves, for the steps of the tutorial. Asked before it is played. */
  achieves?(position: P, move: number): string[];
  /** True to show each place where a piece can enter. */
  shows?(position: P): boolean;
  /** True to draw a line across the board through the place of the piece in hand: on small cells, a finger hides it. */
  guides?: boolean;
  /** The board alone, without its pieces. */
  drawFlat(r: Renderer, layout: Layout): void;
  drawSolid(r3: Renderer3D, rim: number, tones?: BoardTones): void;
  /** Where it is played. Default: the table of the living room. */
  ground?: Ground;
  /** Places that go away for good. */
  tiles?: TileLook;
  /** Around its middle. Default: a disc of wood with its sign. */
  piece?: PieceLook;
  /** Its other look, for grown-ups: the name of the first one, then its own. The file is `parts/salon.ts`. */
  decor?: { label: string; classic: string; real: string };
  tutorial: TutorialStep[];
  cover: GameCover;
}

/** What a board without squares is made of: its slab, then what is let into it. */
export interface BoardTones { readonly slab: Stuff; readonly line: Stuff }

/** `line`: let into the top of a dark piece, near its rim, where the board is too dark to show its edge. */
export interface DiscTones { readonly dark: Color; readonly light: Color; readonly line?: Color }

/** The look of a file of `parts/`. The rules, the marks and the shape of the pieces are those of the game. */
export interface Skin {
  readonly discs: DiscTones;
  readonly board: BoardTones;
  /** Around the flat board, in place of the ground of the game. */
  readonly cloth: Color;
  /** On the table, `back` behind the middle of the board. `disc` draws one, lying on the origin. */
  things(r3: Renderer3D, back: number, disc: (piece: number) => void): void;
  lookOf(look: SceneLook): SceneLook;
}

/** A place of its own around the board, in both views. `glad`: seconds since a piece was last taken, `Infinity` before. */
export interface Ground {
  look(theme: Theme): SceneLook;
  /** Under the flat board, on the whole canvas: an upright screen shows it above and below the box. */
  drawFlat(r: Renderer, layout: Layout, glad: number): void;
  drawSolid(r3: Renderer3D, camera: BoardCamera, glad: number): void;
}

/** `gone`: 0 while the place is there, then the seconds since it left, `Infinity` once it is over. */
export interface TileLook {
  stands(position: Position, cell: number): boolean;
  /** `size`: that of a cell. */
  drawFlat(r: Renderer, x: number, y: number, size: number, cell: number, gone: number): void;
  /** On the middle of its place. */
  drawSolid(r3: Renderer3D, cell: number, gone: number): void;
}

export interface PieceLook {
  /** In cells. */
  readonly radius: number;
  readonly height: number;
  drawFlat(r: Renderer, x: number, y: number, radius: number, piece: number): void;
  drawSolid(r3: Renderer3D, piece: number): void;
}
