// Puts the service together: the base, its copies, the accounts, the rules of the games, the door.
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import type { DatabaseSync } from 'node:sqlite';
import { createContext, Script } from 'node:vm';
import type { RoomCode } from '../../src/core/net/contract';
import { pageClock } from '../../src/core/net/wire';
import type { Accounts } from './accounts';
import { type AppInit, createApp } from './app';
import { createCopies, NoWrite, openBase, type Store, type Tables } from './copies';

export interface StartInit extends Tables, Pick<AppInit, 'trial' | 'origin' | 'tell' | 'rest' | 'limits' | 'clock'> {
  /** The file of the base, on its volume. */
  file: string;
  /** A word of the operator: each new one withdraws every yes and every device, once. */
  wayBack?: string;
  store: Store;
  accountsOn(base: DatabaseSync, changed: () => void): Accounts;
  /** The script of the rules of the rooms. */
  script: string;
  port: number;
  host: string;
}

/** The base cannot be opened: other tables, a later version, a damaged file, a volume that takes no write. The journal has said it, in one line. */
export class BaseRefused extends Error {}

export async function start({ file, wayBack, store, accountsOn, withdrawAll, erasedIn, eraseAgain, script, port, host, tell, clock = pageClock, ...app }: StartInit) {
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
  const opened = await openBase(file, store, withdraw, clock, wayBack).catch((error: unknown) => {
    if ((error as { code?: string }).code === 'ERR_SQLITE_ERROR' || error instanceof NoWrite) return refuse(error);
    throw error; // also when another program holds it, or there is no store
  });
  const { base, from } = opened;
  let looks = () => {};
  let isUp = false;
  let isOpen = false;
  const sayOpen = () => { if (isUp && isOpen) tell('play open'); };
  const copies = createCopies({ opened, file, store, clock, withdrawAll, erasedIn, eraseAgain, failed: () => tell('copy failed'), strange: () => tell('strange name in the bucket'), late: () => looks(), open() {
    isOpen = true;
    sayOpen();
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
  await copies.begin();
  if (from === 'old file' || from === 'copy') tell('every yes withdrawn');
  const { server, rounds, stop } = createApp({ ...app, clock, accounts, isLate: copies.isLate, doubt: copies.doubt, withdraw: copies.withdraw, arrived: copies.arrived, isWell: () => base.prepare('SELECT mark FROM living').get(), codes, rules: createHash('sha256').update(script).digest('hex'), tell });
  looks = rounds.changed;
  server.listen(port, host);
  await once(server, 'listening');
  isUp = true;
  sayOpen();
  return {
    server, rounds, accounts, base, from,
    async stop() {
      await stop();
      await copies.stop();
      tell('stopped'); // last: another program may start now
    },
  };
}
