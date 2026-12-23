/**
 * What a game that teaches hands to a teacher: plain data, that can be sent as it is. The game computes and never judges beyond its rules; the
 * sentences are written elsewhere, from these facts. Chess and the cube are the two first games of this form: docs/CORE_API.md, A game that teaches.
 */

/** What makes a fact true. */
export type Basis =
  | 'rule' //    follows from the rules of the game
  | 'proof' //   every case was looked at
  | 'search' //  a calculation to a given depth: it can be wrong further on
  | 'author'; // written and reviewed by a person

/** What a fact is about. The game chooses the ids, and is the only one to draw or name them: 'd4', 'Rd4', 'd4d8', or a colour and a turn of a cube. */
export interface Ref {
  readonly kind: 'place' | 'piece' | 'move' | 'color';
  readonly id: string;
}

/** How much has been told: nothing, where to look, the idea, the answer. */
export type Told = 0 | 1 | 2 | 3;

export interface Fact<Kind extends string = string> {
  /** From a closed list of the game. */
  readonly kind: Kind;
  readonly refs: readonly Ref[];
  readonly value?: number;
  readonly basis: Basis;
  /** What it gives away of the answer. */
  readonly reveals: Told;
}

/** All that a teacher has to know now. */
export interface Moment<Kind extends string = string> {
  /** Changes with the state: what was prepared for another key is not said any more. */
  readonly key: string;
  /** In a form that the game can read back. */
  readonly state: string;
  /** The last moves, 6 at most, the latest at the end. */
  readonly recent: readonly Ref[];
  readonly turn: 'pupil' | 'other' | 'none';
  /** `goal`: from a closed list of the game. */
  readonly lesson: { readonly id: string; readonly step: number; readonly of: number; readonly goal: string; readonly told: Told } | null;
  readonly mistake: Fact<Kind> | null;
  /** The next idea, as far as `told` allows: null before the first help. The rest never leaves the game, so nobody can give it away by mistake. */
  readonly next: Fact<Kind> | null;
}

/** A game that teaches has this. */
export interface Teachable<Kind extends string = string> {
  moment(): Moment<Kind>;
}
