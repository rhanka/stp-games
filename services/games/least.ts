// The oldest archive that may still run, kept in the bucket: an archive from before a rule of safety would not follow it. docs/SERVICE_GAMES.md.
import type { Clock } from '../../src/core/net/wire';
import { inTime, shown, type Store } from './copies';

/** An empty file for each number that was ever asked, and the highest one counts. So it only goes up, also when the store takes an old write long after. */
const LEAST = 'marks/least/';
const NAME = /^marks\/least\/(\d{6})$/;
/**
 * `own` goes up with each archive that changes a rule of safety, never with every version. `least`: the oldest one that may run once this one has. The first is asked on the day of the
 * opening to the families: 0 asks nothing.
 */
export const ARCHIVE = { own: 1, least: 0 };
export type Archive = Readonly<typeof ARCHIVE>;
export const [OLD, UNREAD, WRONG] = ['this version is too old', 'the oldest version allowed cannot be read', 'this version has wrong numbers'] as const;
/** An archive with other numbers would shut itself out, or ask for a file that nobody can read. */
export const isRight = ({ own, least }: Archive): boolean => [own, least].every((one) => Number.isInteger(one) && one >= 0 && one <= 999_999) && least <= own;

const nameOf = (least: number): `marks/least/${string}` => `${LEAST}${String(least).padStart(6, '0')}`;

export function createLeast({ store, clock, archive, changed, tell }: { store: Store; clock: Clock; archive: Archive; changed(): void; tell(event: `strange name in the bucket: marks/${string}` | `the oldest version allowed: marks/least/${string}`): void }) {
  let why: typeof OLD | typeof UNREAD | null = null;
  const look = (names: readonly string[]): number => {
    const all = names.filter((name) => name.startsWith(LEAST) && name !== LEAST).map((name) => NAME.exec(name));
    const least = all.reduce((most, one) => Math.max(most, Number(one?.[1] ?? 0)), 0);
    if (least > archive.own && why !== OLD) tell(`the oldest version allowed: ${nameOf(least)}`); // the file, for the operator
    why = least > archive.own ? OLD : all.includes(null) ? UNREAD : null;
    changed();
    return least;
  };
  return {
    /** Why nobody plays, or null. */
    cause: () => why,
    /** Before the base is touched. A store that does not answer says nothing: `read` comes back to it. */
    isTooOld: (): Promise<boolean> => inTime(clock, store.list()).then((names) => (look(names), why === OLD), () => false),
    /** Before play opens, with the names that the store has. An error of the store is asked again. */
    async read(names: readonly string[]): Promise<void> {
      for (const name of names) if (name.startsWith(LEAST) && name !== LEAST && !NAME.test(name)) tell(`strange name in the bucket: ${shown(name) as typeof LEAST}`); // the one to take away
      if (archive.least > look(names) && why === null) await inTime(clock, store.put(nameOf(archive.least), new Uint8Array()));
    },
  };
}
