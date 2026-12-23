import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

let root: string;
beforeEach(() => (root = mkdtempSync(join(tmpdir(), 'stp-games-chromium-'))));
afterEach(() => rmSync(root, { recursive: true }));

/** Runs the script with commands that follow `npx` and `node`, one word for each call: ok, fail or hang. */
function run(npx: string[], node: string[]) {
  for (const [name, answers] of Object.entries({ npx, node })) {
    writeFileSync(join(root, name), `#!/bin/bash
echo "${name} $*" | head -1 >> "${root}/calls"
set -- ${answers.join(' ')}
n=$(grep -c '^${name} ' "${root}/calls")
case "\${!n}" in ok) exit 0 ;; hang) exec sleep 30 ;; *) exit 1 ;; esac
`);
    chmodSync(join(root, name), 0o755);
  }
  let passes = true;
  try {
    execFileSync('bash', [join(import.meta.dirname, 'chromium.sh')], { env: { ...process.env, PATH: `${root}:${process.env.PATH}`, LIMIT: '1', APT_LIMIT: '1' }, stdio: 'pipe' });
  } catch {
    passes = false;
  }
  const calls = readFileSync(join(root, 'calls'), 'utf8').trim().split('\n').map((line) => (line.startsWith('node') ? 'start' : line.includes('install-deps') ? 'apt' : 'install'));
  return [passes, ...calls];
}

it.each([
  ['the usual case, without apt', ['ok'], ['ok'], [true, 'install', 'start']],
  ['a download that fails once', ['fail', 'ok'], ['ok'], [true, 'install', 'install', 'start']],
  ['a download that hangs once', ['hang', 'ok'], ['ok'], [true, 'install', 'install', 'start']],
  ['no download', ['fail', 'fail'], [], [false, 'install', 'install']],
  ['an image that lacks a library', ['ok', 'ok'], ['fail', 'ok'], [true, 'install', 'start', 'apt', 'start']],
  ['apt that hangs', ['ok', 'hang'], ['fail', 'ok'], [false, 'install', 'start', 'apt']],
  ['a browser that never starts', ['ok', 'ok'], ['fail', 'fail'], [false, 'install', 'start', 'apt', 'start']],
])('%s', (_, npx, node, expected) => {
  expect(run(npx, node)).toEqual(expected);
});
