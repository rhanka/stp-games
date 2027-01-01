// Puts the service together: the base, its copies, the accounts, the rules of the games, the door.
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import type { DatabaseSync } from 'node:sqlite';
import { createContext, Script } from 'node:vm';
import type { RoomCode } from '../../src/core/net/contract';
import { pageClock } from '../../src/core/net/wire';
import type { GamesProvider } from './provider';
import type { Accounts } from './accounts';
import { type AppInit, createApp } from './app';
import { createCopies, NoStore, NoWrite, openBase, type Store, type Tables } from './copies';

export interface StartInit extends Tables, GamesProvider, Pick<AppInit, 'trial' | 'origin' | 'tell' | 'rest' | 'limits' | 'clock'> {
  /** The file of the base, on its volume. */
  file: string;
  /** A word of the operator: each new one withdraws every yes and every device, once. */
  wayBack?: string;
  store: Store;
  /** The script of the rules of the rooms. */
  script: string;
  /** Omit the port for the disk drill, which exercises the same service in process. */
  port?: number;
  host: string;
  strictRecovery?: boolean;
}

/** The base cannot be opened: other tables, a later version, a damaged file, a volume that takes no write, or no base and a silent store. The journal has said it, in one line. */
export class BaseRefused extends Error {}

export async function start({ file, wayBack, store, accountsOn, roomsOn, withdrawAll, erasedIn, eraseAgain, script, port, host, tell, clock = pageClock, strictRecovery = false, ...app }: StartInit) {
  if (host !== '127.0.0.1') throw new Error('The games service listens only on loopback');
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
  const opened = await openBase(file, store, withdraw, clock, wayBack, strictRecovery).catch((error: unknown) => {
    if ((error as { code?: string }).code === 'ERR_SQLITE_ERROR' || error instanceof NoWrite || error instanceof NoStore) return refuse(error);
    throw error; // also when another program holds it
  });
  const { base, from } = opened;
  let looks = () => {};
  let sayPlay = () => {};
  const copies = createCopies({ opened, file, store, clock, withdrawAll, erasedIn, eraseAgain, failed: () => tell('copy failed'), strange: () => tell('strange name in the bucket'), inTime: () => sayPlay(), late() {
    looks();
    sayPlay();
  } });
  let accounts: Accounts;
  try {
    accounts = accountsOn(base, () => {
      looks();
      copies.changed();
    });
  } catch (error) {
    opened.close();
    return refuse(error);
  }
  if (opened.recoveryProved) await copies.begin();
  if (from === 'old file' || from === 'copy') tell('every yes withdrawn');
  const { server, rounds, answer, stop, sayPlay: say } = createApp({ ...app, clock, accounts, roomsOn, isLate: copies.isLate, isReady: strictRecovery ? copies.isReady : undefined, doubt: copies.doubt, withdraw: copies.withdraw, arrived: copies.arrived, isWell: () => base.prepare('SELECT mark FROM living').get(), codes, rules: createHash('sha256').update(script).digest('hex'), tell });
  looks = rounds.changed;
  sayPlay = say;
  if (port !== undefined) {
    server.listen(port, host);
    await once(server, 'listening');
  }
  return {
    server, rounds, answer, accounts, base, from,
    async stop() {
      await stop();
      if (opened.recoveryProved) await copies.stop();
      else opened.close();
      tell('stopped'); // last: another program may start now
    },
  };
}
