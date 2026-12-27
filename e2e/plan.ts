// First job of the browser check: writes the list of parallel jobs. Usage: `node e2e/plan.ts`, Node only.
// BASE: commit to compare with; empty for every game. GAMES: games asked for by name.
// STEPS: the parts that the jobs run, separated by commas, for example `check`; empty for all.
import { appendFileSync } from 'node:fs';
import { assertOnceCoverage, ids, onceParts, shapeOf } from './catalogue.ts';
import { compare } from './changes.ts';
import { runSeconds, STEPS } from './cost.ts';
import { usersOf } from './graph.ts';
import { requested, select, split } from './selection.ts';

const odd = ids.filter((id) => !/^[a-z0-9-]+$/.test(id));
if (odd.length > 0) throw new Error(`Directory names must match [a-z0-9-]+: ${odd.join(', ')}`);

const asked = requested(process.env.GAMES, ids);
const chosen = () => {
  const { changes, graph } = compare(process.env.BASE);
  return select(ids, changes, usersOf(graph, ids));
};
const { games, short, reports, reason } = asked ? { games: asked, short: [], reports: asked, reason: 'asked for by name' } : chosen();
const steps = process.env.STEPS ? process.env.STEPS.split(',').map((name) => {
  const step = STEPS.find((known) => known === name);
  if (!step) throw new Error(`Unknown step: ${name}`);
  return step;
}) : STEPS;
const shapes = (some: readonly string[]) => some.map(shapeOf);
const shards = split(shapes(games), { short: shapes(short), reports: shapes(reports), steps, once: onceParts });
const checks = steps.includes('check');
if (checks) assertOnceCoverage(shards);
const minutes = Math.ceil(runSeconds(shards) / 60);
const text = `${games.length} of ${ids.length} games whole, ${short.length} by the short check, in ${shards.length} jobs, ${minutes} minutes at most on a usual runner (${reason}).`;
console.log(text);
for (const { name, ergonomics, films, seconds } of shards) console.log(`${name}: ${seconds} s${ergonomics || films ? `, with ergonomics of ${ergonomics || 'none'} and films of ${films || 'none'}` : ''}`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `shards=${JSON.stringify(shards)}\ngames=${games.join(',')}\nshort=${short.join(',')}\nfilms=${shards.map(({ films }) => films).filter(Boolean).join(',')}\nonce=${checks ? onceParts.length : 0}\n`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
