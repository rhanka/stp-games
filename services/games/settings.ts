// What the operator says at the start, in the environment: docs/SERVICE_GAMES.md. An error gives the name of a variable, never its value.
import { join } from 'node:path';
import type { Store } from './copies';
import { bucketStore } from './s3';

type Env = Readonly<Record<string, string | undefined>>;
/** `--here`: a trial on this machine alone, which needs no variable. */
export interface Here { folder: string; port: number; store(): Store }

/** Without `here`, everything is on line: whatever is missing stops the start, and the copies never stay beside the base. */
export function settingsFrom(env: Env, here?: Here) {
  const wayBack = env.GAMES_WAY_BACK ?? '';
  if (here) return { origin: `http://127.0.0.1:${here.port}`, port: here.port, host: '127.0.0.1', file: join(here.folder, 'families.sqlite'), wayBack, store: here.store() };
  const need = (name: string): string => {
    const value = env[name];
    if (!value) throw new Error(`Missing: ${name}`);
    return value;
  };
  const origin = need('GAMES_ORIGIN');
  if (!origin.startsWith('https://') || new URL(origin).origin !== origin) throw new Error('GAMES_ORIGIN is not an origin in https');
  const port = Number(env.GAMES_PORT || 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error('GAMES_PORT is not a port');
  return {
    origin, port, wayBack,
    host: env.GAMES_HOST || '0.0.0.0',
    file: join(need('GAMES_FOLDER'), 'families.sqlite'),
    store: bucketStore({ endpoint: need('GAMES_S3_ENDPOINT'), region: need('GAMES_S3_REGION'), bucket: need('GAMES_S3_BUCKET'), keyId: need('GAMES_S3_KEY_ID'), key: need('GAMES_S3_KEY') }),
  };
}
