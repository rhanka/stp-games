import type { DatabaseSync } from 'node:sqlite';
import type { Accounts } from './accounts';
import type { RoomsOn } from './rooms';

/** The Games host boundary. The trial supplies both ports locally. */
export interface GamesProvider {
  accountsOn(base: DatabaseSync, changed: () => void): Accounts;
  roomsOn: RoomsOn;
}
