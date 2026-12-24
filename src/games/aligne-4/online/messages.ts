// What a device and the room of Aligne 4 say to each other, in bytes. A number is one byte. Read by the script of the rules too: the language only.
import { roundOf, type Player, type Refusal, type Round } from '../rules';

/** From a device, always with the number of the round. */
export type Command =
  | { readonly type: 'here'; readonly round: number; readonly count: number } // my screen shows `count` moves
  | { readonly type: 'play'; readonly round: number; readonly count: number; readonly column: number } // `count` moves came before this one
  | { readonly type: 'again'; readonly round: number }
  | { readonly type: 'leave'; readonly round: number };

/** From the room, the only message: everything, each time. `here`, `left` and `again` have one bit for each seat. */
export interface Table {
  /** The seat of the device that receives. */
  readonly seat: Player;
  readonly number: number;
  readonly first: Player;
  readonly here: number;
  readonly left: number;
  readonly again: number;
  /** Why the last command of this device does not count. */
  readonly refusal: Refusal | null;
  readonly round: Round;
}

export const SEATS: readonly Player[] = [1, 2];
export const bit = (seat: Player): number => 1 << (seat - 1);
export const isPlayer = (value: number | undefined): value is Player => value === 1 || value === 2;

const REFUSALS: readonly (Refusal | null)[] = [null, 'over', 'turn', 'column', 'full'];

export function writeCommand(command: Command): Uint8Array {
  switch (command.type) {
    case 'here': return Uint8Array.of(1, command.round, command.count);
    case 'play': return Uint8Array.of(2, command.round, command.count, command.column);
    case 'again': return Uint8Array.of(3, command.round);
    case 'leave': return Uint8Array.of(4, command.round);
  }
}

/** Null for anything that is not a command. */
export function readCommand(message: Uint8Array): Command | null {
  const [type, round, count, column] = message;
  const { length } = message;
  if (type === 1 && length === 3) return { type: 'here', round, count };
  if (type === 2 && length === 4) return { type: 'play', round, count, column };
  if (type === 3 && length === 2) return { type: 'again', round };
  if (type === 4 && length === 2) return { type: 'leave', round };
  return null;
}

export const writeTable = ({ seat, number, first, here, left, again, refusal, round }: Table): Uint8Array =>
  Uint8Array.of(1, seat, number, first, here, left, again, REFUSALS.indexOf(refusal), ...round.moves);

/** Null for anything that is not a table, such as one of a later version. */
export function readTable(message: Uint8Array): Table | null {
  const [type, seat, number, first, here, left, again, refusal] = message;
  if (type !== 1 || message.length < 8 || !isPlayer(seat) || !isPlayer(first) || (here | left | again) > 3 || refusal >= REFUSALS.length) return null;
  const round = roundOf(first, message.subarray(8));
  return round && { seat, number, first, here, left, again, refusal: REFUSALS[refusal], round };
}
