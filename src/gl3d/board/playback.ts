/**
 * Plays board events in time. It knows where every piece is shown at each instant, in squares, and nothing about the rules
 * or the drawing: a 3D scene, a 2D one or a headset can read the same poses.
 */
import type { BoardEvent } from './events';

/** Seconds. */
const TRAVEL = 0.32;
/** For each square of distance. */
const TRAVEL_SQUARE = 0.02;
const LANDING = 0.12;
/** Between the starts of two pieces that move together. */
const STAGGER = 0.14;
const LEAVING = 0.18;
/** Part of the travel after which the captured piece starts to leave. */
const LEAVING_AT = 0.4;
const ENTERING = 0.18;
const CHANGING = 0.32;
const HOP = 0.24;
const TURNING = 0.32;
/** Between the starts of two pieces that turn together. */
const TURN_STAGGER = 0.05;
const FALLING = 0.5;
/** Faster while other events wait. */
const HURRY = 1.6;

/** In squares. */
const LIFT = 0.35;
const JUMP = 1.15;
const CARRY = 0.45;
/** Enough for the edge of a disc as wide as its square. */
const TURN_LIFT = 0.5;

/** A piece as it is shown now. The board is one square per unit; column 0 and row 0 are the middle of the first square. */
export interface ShownPiece {
  readonly piece: number;
  /** Square where it stands, or where it is going. */
  readonly square: number;
  readonly column: number;
  readonly row: number;
  /** Height above the board, in squares. */
  readonly lift: number;
  /** 1, and less while it enters or leaves the board. */
  readonly scale: number;
  /** From 0, upright, to 1, lying on its square. */
  readonly fall: number;
  /** Direction it faces, in radians, counterclockwise seen from above. 0 is the way it is drawn. */
  readonly yaw: number;
  /** Radians around its horizontal axis while it goes over; 0 at rest, with `piece` the side that is up. */
  readonly flip: number;
}

type Actor = { -readonly [Key in keyof ShownPiece]: ShownPiece[Key] } & { gone: boolean };

interface Step {
  actor: Actor;
  start: number;
  duration: number;
  /** Shows the actor at `t`, from 0 to 1. */
  show(actor: Actor, t: number): void;
}

export interface Playback {
  /** Every piece as it is now. */
  readonly pieces: readonly ShownPiece[];
  /** Every piece as it will be once all the events are shown: what to draw with reduced motion. */
  readonly settled: readonly ShownPiece[];
  /** True until the last animation ends. */
  readonly busy: boolean;
  /** Adds the events of one action. They start once the previous ones are shown. */
  push(events: readonly BoardEvent[]): void;
  update(dt: number): void;
  /** Goes straight to the end, for a player who does not wait. */
  settle(): void;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const between = (a: number, b: number, t: number) => a + (b - a) * t;
const byGone = ({ gone }: Actor) => !gone;

/** `board` gives the piece on each square, 0 for none. `yawOf` gives the direction that a piece faces when it enters. */
export function createPlayback(board: ArrayLike<number>, columns: number, yawOf: (piece: number) => number = () => 0): Playback {
  const columnOf = (square: number) => square % columns;
  const rowOf = (square: number) => Math.floor(square / columns);

  const stand = (piece: number, square: number, yaw = yawOf(piece)): Actor =>
    ({ piece, square, column: columnOf(square), row: rowOf(square), lift: 0, scale: 1, fall: 0, yaw, flip: 0, gone: false });
  const setup = () => Array.from(board).flatMap((piece, square) => (piece ? [stand(piece, square)] : []));
  const at = (actors: readonly Actor[], square: number) => actors.find((actor) => !actor.gone && actor.square === square);

  let settled = setup();
  let pieces = setup();
  const queue: (readonly BoardEvent[])[] = [];
  let steps: Step[] = [];
  let time = 0;
  let end = 0;

  /** Where the events lead, without any time. */
  const apply = (event: BoardEvent) => {
    if (event.type === 'undone') for (const actor of settled) actor.fall = 0;
    if (event.type === 'placed') settled.push(stand(event.piece, event.at));
    if (event.type === 'captured') settled = settled.filter(({ square }) => square !== event.at);
    if (event.type === 'moved') {
      const actor = at(settled, event.from);
      if (actor) Object.assign(actor, stand(actor.piece, event.to, actor.yaw));
    }
    if (event.type === 'turned') {
      const actor = at(settled, event.at);
      if (actor) Object.assign(actor, { piece: event.into ?? actor.piece, yaw: event.yaw ?? actor.yaw });
    }
    if (event.type === 'promoted') {
      const actor = at(settled, event.at);
      if (actor) actor.piece = event.into;
    }
    if (event.type === 'ended') {
      const actor = at(settled, event.fallen);
      if (actor) actor.fall = 1;
    }
  };

  /** Turns the events of one action into steps on a common clock. */
  const begin = (events: readonly BoardEvent[]) => {
    steps = [];
    time = 0;
    end = 0;
    const add = (actor: Actor | undefined, start: number, duration: number, show: Step['show']) => {
      if (!actor) return;
      steps.push({ actor, start, duration, show });
      end = Math.max(end, start + duration);
    };
    let leaving: Actor[] = [];
    const leave = (start: number) => {
      for (const actor of leaving) add(actor, start, LEAVING, (shown, t) => { shown.scale = 1 - smooth(t); });
      leaving = [];
    };
    let previous: { to: number; start: number; end: number } | null = null;
    /** Start of the last piece that turned, or -1 when something else came after it. */
    let turned = -1;

    for (const event of events) {
      if (event.type !== 'turned') turned = -1;
      if (event.type === 'undone') {
        for (const actor of pieces) actor.fall = 0;
      } else if (event.type === 'captured') {
        const actor = at(pieces, event.at);
        if (!actor) continue;
        actor.gone = true;
        leaving.push(actor);
      } else if (event.type === 'moved') {
        const actor = at(pieces, event.from);
        if (!actor) continue;
        const { from, to, jumps } = event;
        const carried = event.dropped !== undefined;
        const origin = event.dropped ?? from;
        const [column, row, toColumn, toRow] = [columnOf(origin), rowOf(origin), columnOf(to), rowOf(to)];
        const distance = Math.max(Math.abs(toColumn - column), Math.abs(toRow - row));
        const duration = (carried ? LANDING : TRAVEL) + TRAVEL_SQUARE * distance;
        const height = jumps ? JUMP : LIFT;
        const start: number = !previous ? end : previous.to === from ? previous.end : previous.start + STAGGER;
        actor.square = to;
        add(actor, start, duration, (shown, t) => {
          // Up, across, then down. From a finger, only the end of it.
          const across = carried ? smooth(t) : smooth(clamp((t - 0.12) / 0.76));
          shown.column = between(column, toColumn, across);
          shown.row = between(row, toRow, across);
          shown.lift = carried ? CARRY * (1 - smooth(t)) : height * smooth(clamp(Math.min(t, 1 - t) / 0.35));
        });
        leave(carried ? start : start + duration * LEAVING_AT);
        previous = { to, start, end: start + duration };
      } else if (event.type === 'placed') {
        const actor = stand(event.piece, event.at);
        actor.scale = 0;
        pieces.push(actor);
        add(actor, end, ENTERING, (shown, t) => { shown.scale = smooth(t); });
      } else if (event.type === 'promoted') {
        const { into } = event;
        add(at(pieces, event.at), end, CHANGING, (shown, t) => {
          if (t >= 0.5) shown.piece = into;
          shown.scale = between(0.35, 1, Math.abs(2 * t - 1));
          shown.lift = LIFT * Math.sin(Math.PI * t);
        });
      } else if (event.type === 'turned') {
        const actor = at(pieces, event.at);
        if (!actor) continue;
        const { into, yaw } = event;
        turned = turned < 0 ? end : turned + TURN_STAGGER;
        let first: number | null = null;
        add(actor, turned, TURNING, (shown, t) => {
          first ??= shown.yaw;
          if (yaw !== undefined) shown.yaw = between(first, yaw, smooth(t));
          if (into === undefined) return;
          // The other side comes up at half of the turn: the rest of it brings that side to rest.
          if (t >= 0.5) shown.piece = into;
          shown.flip = t < 1 ? Math.PI * (smooth(t) - (t < 0.5 ? 0 : 1)) : 0;
          shown.lift = TURN_LIFT * Math.sin(Math.PI * t);
        });
      } else if (event.type === 'noted') {
        if (event.hops) add(at(pieces, event.at), end, HOP, (shown, t) => { shown.lift = 0.2 * Math.sin(Math.PI * t); });
      } else if (event.type === 'ended') {
        add(at(pieces, event.fallen), end, FALLING, (shown, t) => { shown.fall = t * t; });
      }
    }
    leave(end);
  };

  const show = () => {
    for (const { actor, start, duration, show: pose } of steps) {
      if (time > start) pose(actor, clamp((time - start) / duration));
    }
  };

  /** Ends the current events and starts the next ones. */
  const next = () => {
    time = end;
    show();
    // A sine does not come back to exactly 0.
    for (const { actor } of steps) actor.lift = 0;
    pieces = pieces.filter(byGone);
    steps = [];
    const events = queue.shift();
    if (events) begin(events);
  };

  return {
    get pieces() { return pieces; },
    get settled() { return settled; },
    get busy() { return steps.length > 0; },
    push(events) {
      events.forEach(apply);
      queue.push(events);
      while (!steps.length && queue.length) next();
    },
    update(dt) {
      if (!steps.length) return;
      time += queue.length ? dt * HURRY : dt;
      show();
      while (steps.length ? time >= end : queue.length) next();
    },
    settle() {
      while (steps.length || queue.length) next();
    },
  };
}
