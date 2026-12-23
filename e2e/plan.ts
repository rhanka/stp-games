// First job of the browser check: writes the list of parallel jobs. Usage: `node e2e/plan.ts`, Node only.
// BASE: commit to compare with; empty for every game. GAMES: games asked for by name.
// STEPS: the parts that the jobs run, separated by commas, for example `check`; empty for all.
import { appendFileSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ids, shapeOf } from './catalogue.ts';
import { changesOf } from './changes.ts';
import { runSeconds, STEPS } from './cost.ts';
import { commonGames, requested, select, split } from './selection.ts';

const odd = ids.filter((id) => !/^[a-z0-9-]+$/.test(id));
if (odd.length > 0) throw new Error(`Directory names must match [a-z0-9-]+: ${odd.join(', ')}`);

const root = join(import.meta.dirname, '..');
/** The code that can reach the browser: what it imports decides which games are common. */
const sources = () => ['src', 'e2e'].flatMap((top) => readdirSync(join(root, top), { recursive: true, encoding: 'utf8' })
  .map((path) => `${top}/${path}`).filter((file) => /\.(tsx?|m?js|css|html)$/.test(file))
  .map((file) => ({ file, text: readFileSync(join(root, file), 'utf8') })));

const asked = requested(process.env.GAMES, ids);
const { games, reason } = asked ? { games: asked, reason: 'asked for by name' } : select(ids, changesOf(process.env.BASE), commonGames(ids, sources()));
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
