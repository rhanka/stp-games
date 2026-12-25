// Only on try/fil-mesure, never merged: how long a round of the pinball takes to open, next-99 and the wire in turn on the same runner, and of what.
import { execSync } from 'node:child_process';
import { test } from '@playwright/test';

const OLD = 'eaf9a245';
test('opens a round of flipper', () => {
  test.setTimeout(25 * 60_000);
  const run = (command: string) => execSync(command, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28 });
  run('mkdir -p m/old m/new && git archive HEAD | tar -x -C m/new');
  run(`git fetch -q --depth=1 origin $(cat e2e/old.txt) && git archive FETCH_HEAD | tar -x -C m/old && test -n "${OLD}"`);
  run('for v in old new; do ln -s "$PWD/node_modules" m/$v/node_modules; done');
  for (const [from, to, more] of [['old', 'n99', ''], ['new', 'fil', ''], ['old', 'n99-long', '--minify false'], ['new', 'fil-long', '--minify false']]) run(`cd m/${from} && (npx vite build --outDir ../${to} --emptyOutDir ${more} > ../${to}.log 2>&1 || tail -4 ../${to}.log) && test -f ../${to}/index.html`);
  console.log(run('node e2e/longue.mjs 8 m/n99=n99 m/fil=fil'));
  console.log(run('PROF=1 node e2e/longue.mjs 1 m/n99-long=n99-long m/fil-long=fil-long'));
});
