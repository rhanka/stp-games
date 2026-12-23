// The types and the unit tests of one game and of what it uses: `npm run test:game -- serpent`. For the builder of a game, between two complete checks.
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const load = async (file) => (await runnerImport(join(root, file), { configFile: false, root, logLevel: 'error' })).module;
const [{ ids }, { filesFor }] = [await load('e2e/catalogue.ts'), await load('e2e/units.ts')];

const [id, ...rest] = process.argv.slice(2);
if (!ids.includes(id) || rest.length > 0) {
  console.error(`Usage: npm run test:game -- <id>, with one of: ${ids.join(', ')}`);
  process.exit(2);
}

const run = (command, args, env = {}) => new Promise((resolve) => {
  spawn('npx', ['--no-install', command, ...args], { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } }).on('close', (code) => resolve(code ?? 1));
});
const start = Date.now();
const codes = await Promise.all([run('tsc', ['--noEmit']), run('tsc', ['--noEmit', '-p', 'tsconfig.e2e.json']), run('vitest', ['run', ...filesFor(id)], { TEST_GAMES: id })]);
const red = ['types', 'types of e2e/', 'unit tests'].filter((_, i) => codes[i] !== 0);
console.log(red.length > 0 ? `${id}: ${red.join(', ')} failed` : `${id}: types and unit tests pass, in ${Math.round((Date.now() - start) / 1000)} s. The pull request runs the others.`);
process.exit(red.length > 0 ? 1 : 0);
