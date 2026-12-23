// First job of the browser check: writes the list of parallel jobs. Usage: `node e2e/plan.ts`, Node only.
// BASE: commit to compare with; empty for every game. GAMES: games asked for by name. COMMIT: draws the sample of a shared change.
// STEPS: the parts that the jobs run, separated by commas, for example `check`; empty for all.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { ids, shapeOf } from './catalogue.ts';
import { runSeconds, STEPS } from './cost.ts';
import { requested, select, split } from './selection.ts';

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
const { games, reason } = asked ? { games: asked, reason: 'asked for by name' } : select(ids, changedFiles(process.env.BASE), process.env.COMMIT || 'no commit');
const steps = process.env.STEPS ? process.env.STEPS.split(',').map((name) => {
  const step = STEPS.find((known) => known === name);
  if (!step) throw new Error(`Unknown step: ${name}`);
  return step;
}) : STEPS;
const shards = split(games.map(shapeOf), steps);
const minutes = Math.ceil(runSeconds(shards) / 60);
const text = `${games.length} of ${ids.length} games in ${shards.length} jobs, ${minutes} minutes at most on a usual runner (${reason}).`;
console.log(text);
for (const { shard, games: own, seconds } of shards) console.log(`${shard}: ${own}, ${seconds} s`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `shards=${JSON.stringify(shards)}\ngames=${games.join(',')}\n`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
