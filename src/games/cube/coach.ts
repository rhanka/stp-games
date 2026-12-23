/**
 * Follows a player who does what the method says, turn by turn. It keeps the idea while its turns are played: in the middle of a series the cube looks
 * broken, and asking the method again would send the player back to the first step.
 */
import { type Idea, ideaOf, progressOf, STEPS } from './method';
import { type Cube, inverse, isWhole, type Move, nameOf, rotated, type Vec, written } from './rules';

export interface Mistake { readonly played: Move; readonly expected: Move; /** The right layer, turned the other way, or another layer. */ readonly kind: 'way' | 'layer' }

export interface Coach {
  /** What to do now, made from the cube when nothing is under way. Null for a solved cube. */
  ask(cube: Cube): Idea | null;
  /** The turns that are left of it. */
  readonly rest: readonly Move[];
  readonly idea: Idea | null;
  /** The last turn was not the one of the method. It goes away with the next right one. */
  readonly mistake: Mistake | null;
  /** To call after each turn of the player, a turn taken back included. True when it was the right one, or when nothing was asked. */
  played(move: Move): boolean;
  forget(): void;
}

/** Seen again after the whole cube has turned: the same layer, at its new place. */
export function carried(move: Move, turn: Move): Move {
  const unit: Vec = [move.axis === 0 ? 1 : 0, move.axis === 1 ? 1 : 0, move.axis === 2 ? 1 : 0];
  const to = rotated(unit, turn.axis, turn.quarters);
  const axis = to.findIndex(Boolean) as Move['axis'];
  if (to[axis] > 0) return { ...move, axis };
  return { axis, layers: ((move.layers & 1) << 2) | (move.layers & 2) | (move.layers >> 2), quarters: 4 - move.quarters };
}

/** More wrong turns than this that are not taken back: the coach looks at the cube again. */
const PATIENCE = 3;

export function createCoach(): Coach {
  let idea: Idea | null = null;
  let rest: Move[] = [];
  let mistake: Mistake | null = null;
  let detours = 0;
  const forget = () => {
    idea = null;
    rest = [];
    detours = 0;
  };
  return {
    get idea() { return idea; },
    get rest() { return rest; },
    get mistake() { return mistake; },
    ask(cube) {
      if (idea) return idea;
      idea = ideaOf(cube);
      rest = idea ? [...idea.moves] : [];
      detours = 0;
      return idea;
    },
    played(move) {
      if (!idea) {
        mistake = null;
        return true;
      }
      const [expected] = rest;
      if (expected.axis === move.axis && expected.layers === move.layers) {
        const quarters = (expected.quarters - move.quarters + 4) % 4;
        if (quarters === 0) {
          rest.shift();
          detours = Math.max(0, detours - 1);
        }
        if (quarters > 0) rest[0] = { ...expected, quarters };
        // Half a turn can be done in two times, by either way.
        const right = quarters === 0 || expected.quarters === 2 || isWhole(move);
        mistake = right ? null : { played: move, expected, kind: 'way' };
        if (rest.length === 0) forget();
        return right;
      }
      if (isWhole(move)) {
        rest = rest.map((one) => carried(one, move));
        return true;
      }
      mistake = { played: move, expected, kind: 'layer' };
      rest.unshift(inverse(move));
      if (++detours > PATIENCE) forget();
      return false;
    },
    forget() {
      forget();
      mistake = null;
    },
  };
}

/**
 * All that a teacher has to know of this moment, as plain data that can be sent as it is: no sentence, no drawing. Everything comes from the rules and
 * from the method, so it is always exact. A teacher who answers questions starts from here, and never has to look at the cube itself.
 */
export interface Lesson {
  /** 54 figures from 0 to 5: the faces up, right, front, down, left and back, row by row, as they are held now. A figure is a colour of `colors`. */
  readonly cube: string;
  readonly colors: typeof COLOR_IDS;
  readonly solved: boolean;
  /** Where the player is on the way: 1 to 6, or null once solved. */
  readonly step: { readonly id: (typeof STEPS)[number]; readonly number: number; readonly of: number; /** Pieces already right, out of four. */ readonly right: number } | null;
  /** The last turn, when it was not the one that was asked for. */
  readonly mistake: { readonly played: string; readonly expected: string; readonly kind: Mistake['kind'] } | null;
  readonly next: {
    readonly kind: Idea['kind'];
    /** The colours of the piece that it is about, and where it is: x to the right, y up, z towards the player, from -1 to 1. */
    readonly piece: readonly string[];
    readonly at: Vec | null;
    /** Every turn of the idea, then those that are left, in the usual letters. */
    readonly turns: readonly string[];
    readonly left: readonly string[];
  } | null;
}
export const COLOR_IDS = ['plum', 'coral', 'amber', 'ivory', 'sky', 'teal'] as const;

/** Pure: it changes neither the cube nor the coach. Without an idea under way, it says the one that would come. */
export function lessonOf(cube: Cube, { idea, rest, mistake }: Pick<Coach, 'idea' | 'rest' | 'mistake'> = { idea: null, rest: [], mistake: null }): Lesson {
  const { step, right } = progressOf(cube);
  const now = idea ?? ideaOf(cube);
  // In the middle of a series, the step is that of the idea.
  const at = now?.step ?? (step === 'done' ? null : step);
  return {
    cube: written(cube),
    colors: COLOR_IDS,
    solved: step === 'done',
    step: at && { id: at, number: STEPS.indexOf(at) + 1, of: STEPS.length, right: at === step ? right : 0 },
    mistake: mistake && { played: nameOf(mistake.played), expected: nameOf(mistake.expected), kind: mistake.kind },
    next: now && { kind: now.kind, piece: now.colors.map((color) => COLOR_IDS[color]), at: now.at, turns: now.moves.map(nameOf), left: (idea ? rest : now.moves).map(nameOf) },
  };
}
