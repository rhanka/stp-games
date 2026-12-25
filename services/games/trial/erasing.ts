// Made-up people who can be erased, as the accounts of cluster-mesh do it: for the tests alone.
import type { DatabaseSync } from 'node:sqlite';
import type { Tables } from '../copies';
import { withdrawAll } from './people';

const GONE = 'CREATE TABLE IF NOT EXISTS gone (id TEXT PRIMARY KEY)';
const inOneGo = (base: DatabaseSync, act: () => void) => {
  base.exec('BEGIN');
  try {
    act();
    base.exec('COMMIT');
  } catch (error) {
    if (base.isTransaction) base.exec('ROLLBACK');
    throw error;
  }
};
function drop(base: DatabaseSync, id: string): void {
  for (const from of ['session WHERE account = ?1', 'approval WHERE request IN (SELECT id FROM request WHERE one = ?1 OR two = ?1)', 'request WHERE one = ?1 OR two = ?1', 'person WHERE id = ?1']) base.prepare(`DELETE FROM ${from}`).run(id);
}

export const erasing: Tables = {
  withdrawAll,
  erasedIn(base) {
    if (base.prepare("SELECT 1 FROM sqlite_master WHERE name = 'gone'").get() === undefined) return [];
    return base.prepare('SELECT id FROM gone').all().map(({ id }) => id as string);
  },
  eraseAgain(base, ids) {
    if (!ids.every((id) => /^[\w-]{16}$/.test(id))) throw new Error('Not an id');
    if (ids.length === 0) return;
    base.exec(GONE);
    inOneGo(base, () => {
      for (const id of ids) {
        drop(base, id);
        base.prepare('DELETE FROM gone WHERE id = ?').run(id);
      }
    });
  },
};

/** The call of the parent, whose code was right. */
export function erase(base: DatabaseSync, id: string): void {
  base.exec(GONE);
  inOneGo(base, () => {
    base.prepare('INSERT INTO gone VALUES (?)').run(id);
    drop(base, id);
  });
}
