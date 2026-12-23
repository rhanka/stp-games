/**
 * Plays board events in time. It knows where every piece is shown at each instant, in squares, and nothing about the rules
 * or the drawing: a 3D scene, a 2D one or a headset can read the same poses.
 */
import type { BoardEvent } from './events';

/** Seconds. */
const TRAVEL = 0.34;
/** For each square of distance. */
const TRAVEL_SQUARE = 0.015;
const LANDING = 0.12;
/** After a landing: a small rebound, while the dust spreads. */
const REBOUND = 0.13;
const DUST = 0.22;
/** Between the starts of two pieces that move together. */
const STAGGER = 0.14;
const LEAVING = 0.55;
/** Part of the travel after which the captured piece starts to leave. */
const LEAVING_AT = 0.6;
/** Until a piece that comes in stands on its square. */
export const ENTERING = 0.18;
const CHANGING = 0.4;
/** Part of the change after which the new piece is there: it gives its check without waiting for the rest. */
const CHANGED_AT = 0.5;
const HOP = 0.24;
const TURNING = 0.32;
/** Between the starts of two pieces that turn together. */
const TURN_STAGGER = 0.05;
const FALLING = 0.5;
/** Faster while other events wait. */
const HURRY = 1.6;

/** In squares. */
const LIFT = 0.5;
/** Above the tallest piece of a chess set. */
const JUMP = 1.5;
const CARRY = 0.45;
const BOUNCE = 0.07;
const RISE = 0.8;
/** How far beyond the last square a captured piece rolls, how deep it drops there, and how thick it is when it rolls. */
const BEYOND = 1.1;
const DROP = 0.4;
const ROLLER = 0.3;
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
  /** From 0, upright, to 1, lying across its way while it rolls off the board. */
  readonly tip?: number;
  /** Radians that it has rolled then, around its own axis. */
  readonly roll?: number;
  /** From 0 to 1 while the dust of a landing spreads around its foot; 0 or absent at rest. */
  readonly dust?: number;
}

type Actor = { -readonly [Key in keyof ShownPiece]-?: ShownPiece[Key] } & { gone: boolean };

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

/** Seconds before a piece that goes this far, in squares, touches the board again. */
export const travelTime = (distance: number): number => TRAVEL + TRAVEL_SQUARE * distance;

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const between = (a: number, b: number, t: number) => a + (b - a) * t;
const byGone = ({ gone }: Actor) => !gone;

export interface PlaybackInit {
  /** Direction that a piece faces when it enters. Default: 0. */
  yawOf?(piece: number): number;
  /** How high a piece passes over the others, in squares. Default: 1.5. */
  jump?: number;
}

/** `board` gives the piece on each square, 0 for none. */
export function createPlayback(board: ArrayLike<number>, columns: number, { yawOf = () => 0, jump = JUMP }: PlaybackInit = {}): Playback {
  const columnOf = (square: number) => square % columns;
  const rowOf = (square: number) => Math.floor(square / columns);

  const stand = (piece: number, square: number, yaw = yawOf(piece)): Actor =>
    ({ piece, square, column: columnOf(square), row: rowOf(square), lift: 0, scale: 1, fall: 0, yaw, flip: 0, tip: 0, roll: 0, dust: 0, gone: false });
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
    /** Tips over, then rolls off the board on the side with fewer pieces; over them, when some stand in the way. */
    const leave = (start: number) => {
      for (const actor of leaving) {
        const { column, row } = actor;
        const before = pieces.filter((other) => !other.gone && other.row === row && other.column < column).length;
        const after = pieces.filter((other) => !other.gone && other.row === row && other.column > column).length;
        const toLeft = before === after ? column < columns / 2 : before < after;
        const goal = toLeft ? -0.5 - BEYOND : columns - 0.5 + BEYOND;
        const over = (toLeft ? before : after) > 0 ? jump : 0.12;
        const edge = Math.abs((goal - column) - (toLeft ? -BEYOND : BEYOND)) / Math.abs(goal - column);
        add(actor, start, LEAVING, (shown, t) => {
          const way = clamp((t - 0.1) / 0.9) ** 1.3;
          shown.tip = smooth(clamp(t / 0.35));
          shown.column = between(column, goal, way);
          shown.roll = (column - shown.column) / ROLLER;
          shown.lift = way < edge ? over * Math.sin((Math.PI * way) / edge) : -DROP * clamp(((way - edge) / (1 - edge)) * 1.6);
          shown.scale = 1 - smooth(clamp((t - 0.88) / 0.12));
        });
      }
      leaving = [];
    };
    let previous: { to: number; start: number; end: number } | null = null;
    /** Start of the last piece that turned, or -1 when something else came after it. */
    let turned = -1;
    /** When the last promoted piece takes its new shape, or -1. */
    let changed = -1;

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
        const duration = carried ? LANDING + TRAVEL_SQUARE * distance : travelTime(distance);
        const height = jumps ? jump : LIFT + 0.04 * distance;
        const start: number = !previous ? end : previous.to === from ? previous.end : previous.start + STAGGER;
        actor.square = to;
        add(actor, start, duration + DUST, (shown, all) => {
          const seconds = all * (duration + DUST);
          const t = clamp(seconds / duration);
          // An arc: it leaves fast, passes over the middle of its way, and falls. From a finger, only the end of it.
          const across = carried ? smooth(t) : smooth(clamp((t - 0.08) / 0.84));
          shown.column = between(column, toColumn, across);
          shown.row = between(row, toRow, across);
          if (t < 1) {
            shown.lift = carried ? CARRY * (1 - t * t) : height * (1 - (2 * t - 1) ** 2);
            return;
          }
          shown.lift = BOUNCE * Math.sin(Math.PI * clamp((seconds - duration) / REBOUND));
          shown.dust = all < 1 ? (seconds - duration) / DUST : 0;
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
        const actor = at(pieces, event.at);
        if (!actor) continue;
        // It rises and spins as soon as it lands, thin in the middle, where it becomes the other piece.
        const start: number = previous?.to === event.at ? previous.end : end;
        changed = start + CHANGING * CHANGED_AT;
        let first: number | null = null;
        add(actor, start, CHANGING, (shown, t) => {
          first ??= shown.yaw;
          if (t >= CHANGED_AT) shown.piece = into;
          shown.scale = between(0.4, 1, Math.abs(2 * t - 1));
          shown.lift = RISE * Math.sin(Math.PI * t);
          shown.yaw = t < 1 ? first + 2 * Math.PI * smooth(t) : first;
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
        if (event.hops) add(at(pieces, event.at), changed < 0 ? end : changed, HOP, (shown, t) => { shown.lift = 0.2 * Math.sin(Math.PI * t); });
      } else if (event.type === 'ended') {
        add(at(pieces, event.fallen), end, FALLING, (shown, t) => { shown.fall = t * t; });
      }
    }
    leave(end);
  };

  /** At the end of a step, `t` is exactly 1: the last pose is the one at rest. */
  const show = () => {
    for (const { actor, start, duration, show: pose } of steps) {
      if (time > start) pose(actor, time >= start + duration ? 1 : (time - start) / duration);
    }
  };

  /** Ends the current events and starts the next ones. */
  const next = () => {
    time = end;
    show();
    // A sine does not come back to exactly 0.
    for (const { actor } of steps) if (!actor.gone) actor.lift = 0;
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
