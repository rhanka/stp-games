// Runs a file of src/ in Node, for the makers of grids: node scripts/grids.mjs src/games/<id>/make.ts [words...]
import { rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';

const out = join(import.meta.dirname, '../e2e-output/grids', String(process.pid));
const bundle = await rolldown({ input: resolve(process.argv[2]), platform: 'node', logLevel: 'silent' });
await bundle.write({ dir: out, format: 'esm', entryFileNames: 'made.js' });
try {
  await import(pathToFileURL(join(out, 'made.js')).href);
} finally {
  rmSync(out, { recursive: true, force: true });
}
