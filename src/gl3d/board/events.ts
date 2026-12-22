/**
 * What happened in a board game, as plain data: no drawing, no time, no rules. The game makes these events once, right
 * after its rules have accepted an action, and anything can follow them: a 3D scene, a 2D one, a sound, a headset.
 *
 * Squares are numbered `row * columns + column`, as `pickCell` does. A piece is any number other than 0 chosen by the game.
 */
export type BoardEvent =
  /**
   * A piece goes from one square to another. Two moves of the same piece follow each other; those of two pieces overlap.
   * `jumps`: it passes over other pieces. `dropped`: a finger already brought it to this square, most often `to`.
   */
  | { readonly type: 'moved'; readonly piece: number; readonly from: number; readonly to: number; readonly jumps?: boolean; readonly dropped?: number }
  /** A piece leaves the board. Before the `moved` that takes it, it leaves while the other piece arrives. */
  | { readonly type: 'captured'; readonly piece: number; readonly at: number }
  /** A piece enters the board, or comes back to it. */
  | { readonly type: 'placed'; readonly piece: number; readonly at: number }
  /** A piece becomes another one where it stands. */
  | { readonly type: 'promoted'; readonly at: number; readonly piece: number; readonly into: number }
  /**
   * A piece turns where it stands. `into`: it goes over, as a disc that shows its other side, and is that piece from then on.
   * `yaw`: it pivots to that direction, in radians, counterclockwise seen from above; 0 is the way it is drawn.
   * Several `turned` in a row overlap.
   */
  | { readonly type: 'turned'; readonly at: number; readonly piece: number; readonly into?: number; readonly yaw?: number }
  /**
   * Nothing changes on the board, but the players should know. Each game chooses its words for `what`, which only its own
   * views and sounds understand. `hops`: the piece at this square jumps to show itself.
   */
  | { readonly type: 'noted'; readonly what: string; readonly at: number; readonly hops?: boolean }
  /** The last action was undone: the events that follow bring the pieces back. */
  | { readonly type: 'undone' }
  /** Nothing can start from this square. */
  | { readonly type: 'refused'; readonly at: number }
  /** End of the round. `fallen` is the square of the piece that lies down, or -1. */
  | { readonly type: 'ended'; readonly reason: string; readonly fallen: number };

/** Receives the events of one action together, in the order in which they happened. */
export type BoardListener = (events: readonly BoardEvent[]) => void;
