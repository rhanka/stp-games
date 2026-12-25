// What the operator says at the start, in the environment: docs/SERVICE_GAMES.md. An error gives the name of a variable, never its value.
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Store } from './copies';
import { bucketStore } from './s3';
import { TRACE } from './stops';

/**
 * The list of those who can stop play: a file of the operator, one id a line, 43 signs each. It is read again at each question. A file that is wrong stops the start; later, it has nobody,
 * and play at a distance is closed until it is right. `nobody`, alone: there is no list, before the first two people have an id or once it is lost.
 */
const LONGEST = 10_000; // bytes: more than two hundred ids. It is read at each question
export function listIn(file: string): () => readonly string[] {
  const read = (): readonly string[] => {
    if (statSync(file).size > LONGEST) throw new Error('Not a list');
    const lines = readFileSync(file, 'utf8').split('\n').map((line) => line.trim()).filter(Boolean);
    if (lines.join() === 'nobody') return [];
    const ids = [...new Set(lines)];
    if (ids.length < 2 || !ids.every((id) => /^[\w-]{43}$/.test(id))) throw new Error('Not a list');
    return ids;
  };
  try {
    read();
  } catch {
    throw new Error('GAMES_STOP_LIST is not a file with two different ids or more'); // never what is in it
  }
  return () => {
    try {
      return read();
    } catch {
      return [];
    }
  };
}

type Env = Readonly<Record<string, string | undefined>>;
/** `--here`: a trial on this machine alone, which needs no variable. */
export interface Here { folder: string; port: number; listed(): readonly string[]; store(): Store }

/** Without `here`, everything is on line: whatever is missing stops the start, and the copies never stay beside the base. */
export function settingsFrom(env: Env, here?: Here) {
  const wayBack = env.GAMES_WAY_BACK ?? '';
  if (here) return { origin: `http://127.0.0.1:${here.port}`, port: here.port, host: '127.0.0.1', file: join(here.folder, 'families.sqlite'), wayBack, trace: TRACE, listed: here.listed, store: here.store() };
  const need = (name: string): string => {
    const value = env[name];
    if (!value) throw new Error(`Missing: ${name}`);
    return value;
  };
  const origin = need('GAMES_ORIGIN');
  if (!origin.startsWith('https://') || new URL(origin).origin !== origin) throw new Error('GAMES_ORIGIN is not an origin in https');
  const port = Number(env.GAMES_PORT || 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error('GAMES_PORT is not a port');
  const trace = Number(env.GAMES_TRACE_DAYS || TRACE);
  if (!Number.isInteger(trace) || trace < 1 || trace > TRACE) throw new Error('GAMES_TRACE_DAYS is not a number of days, 365 at most');
  return {
    origin, port, wayBack, trace,
    host: env.GAMES_HOST || '0.0.0.0',
    file: join(need('GAMES_FOLDER'), 'families.sqlite'),
    store: bucketStore({ endpoint: need('GAMES_S3_ENDPOINT'), region: need('GAMES_S3_REGION'), bucket: need('GAMES_S3_BUCKET'), keyId: need('GAMES_S3_KEY_ID'), key: need('GAMES_S3_KEY') }),
    listed: listIn(need('GAMES_STOP_LIST')),
  };
}
