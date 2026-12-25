/** A round that was left, at the door of the last room that she came into. Rooms go by their names: a later release may add some before, between or after, and the round goes on. */
import { PACES, type Pace } from './dive';
import type { Room } from './rooms';

export interface Round {
  readonly place: number;
  readonly pace: Pace;
  /** Steps since the first room. */
  readonly steps: number;
  /** The rooms whose tablet she has. */
  readonly tablets: readonly string[];
}

/** `1 dalles normal 5321 bassins,puits`: its form, the room, the pace, the steps, and the rooms of the tablets, or `-`. */
export const writeRound = (id: string, { pace, steps, tablets }: Omit<Round, 'place'>): string => ['1', id, pace, steps, tablets.join() || '-'].join(' ');

const LONGEST = 60 * 60 * 60 * 10;
/** `gone`: it is read well, but its room is not in this version any more. Null: it cannot be read. */
export function readRound(text: string, road: readonly string[]): Round | 'gone' | null {
  const found = /^1 ([a-z]+) ([a-z]+) (\d{1,8}) (-|[a-z]+(?:,[a-z]+)*)$/.exec(text);
  if (!found) return null;
  const [, id, pace, steps, names] = found;
  const place = road.indexOf(id);
  if (!Object.hasOwn(PACES, pace) || Number(steps) > LONGEST) return null;
  if (place < 0) return 'gone';
  // Of rooms that are there no more, nothing counts.
  return { place, pace: pace as Pace, steps: Number(steps), tablets: road.filter((room) => room !== id && names.split(',').includes(room)) };
}
export const hasTablet = ({ rows }: Room): boolean => rows.some((row) => row.includes('T'));
