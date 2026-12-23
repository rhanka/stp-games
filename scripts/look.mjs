// Pictures of a game without a browser: node scripts/look.mjs <id> [shots.json] [ratio]. They go to e2e-output/look/<id>/.
// Without a list of shots: both views, by day and in the evening, on the smallest phone. docs/VISUAL_QA.md keeps the last word, with a real browser.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';

const [id, list, ratio = '1.5'] = process.argv.slice(2);
const root = join(import.meta.dirname, '..'), folder = join(root, 'e2e-output/look', id), out = join(root, 'e2e-output/look', `.code-${id}-${process.pid}`);
const shots = list ? JSON.parse(list.startsWith('[') ? list : readFileSync(list, 'utf8'))
  : ['3d', '2d'].flatMap((vue) => [false, true].map((dark) => ({ name: `${vue}-${dark ? 'evening' : 'day'}`, dark, options: { vue } })));
mkdirSync(folder, { recursive: true });
// Four pictures at a time at the most: the computer is shared.
const PARTS = 4;
if (shots.length > 1 && process.argv[5] !== 'here') {
  const shares = Array.from({ length: Math.min(PARTS, shots.length) }, (_, i) => shots.filter((_shot, at) => at % PARTS === i));
  const codes = await Promise.all(shares.map((share) => new Promise((resolve) => spawn(process.execPath, [import.meta.filename, id, JSON.stringify(share), ratio, 'here'], { stdio: 'inherit' }).on('close', resolve))));
  process.exit(Math.max(...codes));
}
const code = `import { drawAll } from ${JSON.stringify(join(root, 'scripts/look/draw.mjs'))}; await drawAll(async () => (await import(${JSON.stringify(join(root, 'src/games', id, 'index.ts'))})).default, ${JSON.stringify(shots)}, ${JSON.stringify(folder)}, ${Number(ratio)});`;
const bundle = await rolldown({ input: 'look', platform: 'node', logLevel: 'silent', plugins: [{ name: 'look', resolveId: (name) => (name === 'look' ? '\0look' : null), load: (name) => (name === '\0look' ? code : null) }], resolve: { modules: [join(root, 'node_modules')] } });
await bundle.write({ dir: out, format: 'esm', entryFileNames: 'look.js' });
try {
  await import(pathToFileURL(join(out, 'look.js')).href);
} finally {
  rmSync(out, { recursive: true, force: true });
}
