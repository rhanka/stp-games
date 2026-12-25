// Puts the service together: the base, its copies, the accounts, the rules of the games, the door.
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import type { DatabaseSync } from 'node:sqlite';
import { createContext, Script } from 'node:vm';
import type { RoomCode } from '../../src/core/net/contract';
import { pageClock } from '../../src/core/net/wire';
import type { Accounts, SignIns } from './accounts';
import { type AppInit, createApp } from './app';
import { createCopies, isStoppedBeside, noteStoppedBeside, NoStore, NoWrite, openBase, STALE, type Store, type Tables } from './copies';
import { type Archive, ARCHIVE, createLeast, isRight, OLD, WRONG } from './least';
import { closeLost, createStops, forgetIn, type StopList, type Stops, TRACE } from './stops';

export interface StartInit extends Tables, Pick<AppInit, 'trial' | 'origin' | 'tell' | 'rest' | 'limits' | 'clock'> {
  /** The file of the base, on its volume. */
  file: string;
  /** A word of the operator: each new one withdraws every yes and every device, once. */
  wayBack?: string;
  store: Store;
  /** Who has just signed in, and whether they may stop play: see stops.ts. */
  list: StopList;
  /** The ids of the list, read again at each question. */
  listed(): readonly string[];
  /** Days: how long the acts of these people are kept. */
  trace?: number;
  /** The number of this archive: see least.ts. The tests alone give another one. */
  archive?: Archive;
  accountsOn(base: DatabaseSync, changed: () => void, signIns: SignIns): Accounts;
  /** The script of the rules of the rooms. */
  script: string;
  port: number;
  host: string;
}

/** The base cannot be opened: other tables, a later version, a damaged file, a volume that takes no write, or no base and a silent store. The journal has said it, in one line. */
export class BaseRefused extends Error {}

export async function start({ file, wayBack, store, accountsOn, withdrawAll, erasedIn, eraseAgain, list, listed, trace = TRACE, archive = ARCHIVE, script, port, host, tell, clock = pageClock, ...app }: StartInit) {
  // Our own rules, which find neither a clock, a network nor a file by name. It is no barrier against foreign code: the rooms of cluster-mesh give them a process.
  // `Uint8Array` is ours, since the rooms accept no bytes of another context.
  const codes = new Script(`${script};rooms`).runInContext(createContext(Object.assign(Object.create(null), { Uint8Array }))) as Record<string, RoomCode>;
  const refuse = (cause: unknown): never => {
    tell('base refused');
    throw new BaseRefused('The base cannot be opened', { cause });
  };
  const withdraw = (base: DatabaseSync) => {
    try {
      withdrawAll(base);
    } catch (error) {
      refuse(error);
    }
  };
  let sayPlay = () => {};
  if (!isRight(archive)) {
    tell(WRONG);
    throw new BaseRefused('An archive that would shut itself out');
  }
  const least = createLeast({ store, clock, archive, tell, changed: () => sayPlay() });
  if (await least.isTooOld()) { // before the base is touched
    tell(OLD);
    throw new BaseRefused('A later version has said that this one may not run');
  }
  const opened = await openBase(file, store, withdraw, clock, wayBack, closeLost).catch((error: unknown) => {
    if ((error as { code?: string }).code === 'ERR_SQLITE_ERROR' || error instanceof NoWrite || error instanceof NoStore) return refuse(error);
    throw error; // also when another program holds it
  });
  const { base, from } = opened;
  let looks = () => {};
  const copies = createCopies({ opened, file, store, clock, withdrawAll, erasedIn, async read(names) {
    stops.read(names);
    await least.read(names);
  }, eraseAgain(of, ids) {
    eraseAgain(of, ids);
    forgetIn(of, ids);
  }, failed: () => tell('copy failed'), stale: () => tell(STALE), many: (count) => tell(`files in marks/listed/: ${count}`), strange: () => tell('strange name in the bucket'), inTime: () => sayPlay(), late() {
    looks();
    sayPlay();
  } });
  let accounts: Accounts;
  let stops: Stops;
  let endRounds = () => {};
  try {
    accounts = accountsOn(base, () => {
      looks();
      copies.changed();
    }, { onlyKnown: () => stops.cause() !== null, letIn: (person) => stops.noteSignIn(person) });
    stops = createStops({ base, store, clock, list, listed, trace, tell, written: copies.changed,
      beside: { isStopped: () => isStoppedBeside(file), note: (isStopped) => noteStoppedBeside(file, isStopped) },
      changed() {
        if (stops.cause()) endRounds();
        sayPlay();
      } });
  } catch (error) {
    opened.close();
    return refuse(error);
  }
  stops.begin();
  await copies.begin();
  if (from === 'old file' || from === 'copy') tell('every yes withdrawn');
  const { server, rounds, stop, sayPlay: say } = createApp({ ...app, clock, accounts, isLate: copies.isLate, stops, doubt: copies.doubt, withdraw: copies.withdraw, arrived: copies.arrived, isWell: () => base.prepare('SELECT mark FROM living').get(), barrier: least.cause, codes, rules: createHash('sha256').update(script).digest('hex'), tell });
  looks = rounds.changed;
  endRounds = rounds.stop;
  sayPlay = say;
  server.listen(port, host);
  await once(server, 'listening');
  return {
    server, rounds, accounts, base, from,
    async stop() {
      await stop();
      const written = stops.end(); // what the base still lacks is written before the copies close it
      await copies.stop();
      await written;
      tell('stopped'); // last: another program may start now
    },
  };
}
