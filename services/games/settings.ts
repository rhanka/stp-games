// What the operator says at the start, in the environment: docs/SERVICE_GAMES.md. An error gives the name of a variable, never its value.
import { join } from 'node:path';
import type { Store } from './copies';
import { bucketStore } from './s3';

type Env = Readonly<Record<string, string | undefined>>;
/** What a trial on one machine has without any variable. */
export interface Local { folder: string; origin: string; port: number; store(): Store }

export function settingsFrom(env: Env, local?: Local) {
  const need = (name: string, own?: string): string => {
    const value = env[name] || own;
    if (!value) throw new Error(`Missing: ${name}`);
    return value;
  };
  const origin = need('GAMES_ORIGIN', local?.origin);
  if (new URL(origin).origin !== origin) throw new Error('GAMES_ORIGIN is not an origin');
  const port = Number(need('GAMES_PORT', String(local?.port ?? 8080)));
  if (!Number.isInteger(port) || port < 0 || port > 65_535) throw new Error('GAMES_PORT is not a port');
  const isBucket = !local || Object.keys(env).some((name) => name.startsWith('GAMES_S3_') && env[name]); // half a bucket is an error, and no bucket on line too
  return {
    origin, port,
    host: need('GAMES_HOST', '127.0.0.1'),
    file: join(need('GAMES_FOLDER', local?.folder), 'families.sqlite'),
    wayBack: env.GAMES_WAY_BACK ?? '',
    store: isBucket ? bucketStore({ endpoint: need('GAMES_S3_ENDPOINT'), region: need('GAMES_S3_REGION'), bucket: need('GAMES_S3_BUCKET'), keyId: need('GAMES_S3_KEY_ID'), key: need('GAMES_S3_KEY') }) : local.store(),
  };
}
