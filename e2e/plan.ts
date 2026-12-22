// First job of the browser check: writes the list of parallel jobs. Usage: `node e2e/plan.ts`, Node only.
// BASE: commit to compare with; empty for every game. GAMES: games asked for by name.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { requested, select, split } from './selection.ts';

const directory = join(import.meta.dirname, '../src/games');
const ids = readdirSync(directory).filter((id) => existsSync(join(directory, id, 'index.ts'))).sort();
const odd = ids.filter((id) => !/^[a-z0-9-]+$/.test(id));
if (odd.length > 0) throw new Error(`Directory names must match [a-z0-9-]+: ${odd.join(', ')}`);

function changedFiles(base: string | undefined): string[] | null {
  if (!base || /^0+$/.test(base)) return null;
  try {
    return execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', '--end-of-options', base, 'HEAD'], { encoding: 'utf8' })
      .split('\0').filter(Boolean);
  } catch {
    console.log(`No comparison with ${base}: every game is played`);
    return null;
  }
}

const asked = requested(process.env.GAMES, ids);
const { games, reason } = asked ? { games: asked, reason: 'asked for by name' } : select(ids, changedFiles(process.env.BASE));
const shards = split(games);
const text = `${games.length} of ${ids.length} games in ${shards.length} jobs (${reason}).`;
console.log(text);
for (const { shard, games: own } of shards) console.log(`${shard}: ${own}`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `shards=${JSON.stringify(shards)}\ngames=${games.join(',')}\n`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
