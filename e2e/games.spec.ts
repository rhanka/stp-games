// Only on try/one-picture-mesure, never merged: the trial of the version, tried on the software renderer, on next-106 (red is expected) and on one picture a frame.
import { execSync } from 'node:child_process';
import { test } from '@playwright/test';

test('tries the trial', () => {
  test.setTimeout(35 * 60_000);
  const run = (command: string) => execSync(command, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28 });
  run('mkdir -p m/old m/new && git archive HEAD | tar -x -C m/new');
  run('git fetch -q --depth=1 origin $(cat e2e/old.txt) && git archive FETCH_HEAD | tar -x -C m/old');
  run('for v in old new; do ln -s "$PWD/node_modules" m/$v/node_modules; (cd m/$v && npx vite build --outDir ../$v-site --emptyOutDir > ../$v.log 2>&1 || tail -4 ../$v.log); test -f m/$v-site/index.html; done');
  for (const what of ['tour', 'perte', 'tous-1', 'tous-2']) for (const site of ['new', 'old']) console.log(`TRIAL ${what} ${site}\n` + run(`mkdir -p e2e-output; CHECKOUT=$PWD SOFT=1 PICTURES=e2e-output/${what}-${site} timeout 600 node e2e/une-image.mjs m/${site}-site ${what} 2>&1 || true`));
});
