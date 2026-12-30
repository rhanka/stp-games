/** Build the production site with its normal budgets and audit the emitted files. */
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from 'vite';

const result = await build({ configLoader: 'runner' });
const outputs = Array.isArray(result) ? result : [result];
const pilotPath = /(^|\/)(debug|city-data|city-tiles|route-audit)(\/|\.|$)|\/src\/cities\/tiles\//i;
for (const output of outputs) {
  for (const item of output.output) {
    const names = item.type === 'chunk' ? [item.fileName, ...item.moduleIds] : [item.fileName, ...item.originalFileNames];
    const leak = names.find((name) => pilotPath.test(name));
    if (leak) throw new Error('The production build contains debug input ' + leak);
  }
}

const files = await readdir('dist', { recursive: true, withFileTypes: true });
const markers = /\/debug\/city-tiles|\/city-data\/17\/|Where the kart leaves the carriageway|tiles-cyberpunk|BATIMENT0000000253245873/;
let count = 0, bytes = 0;
for (const file of files) {
  if (!file.isFile()) continue;
  const path = join(file.parentPath, file.name);
  if (pilotPath.test(path)) throw new Error('The production build contains debug output ' + path);
  if (/\.(html|js|css|txt|json|map)$/i.test(file.name) && markers.test(await readFile(path, 'utf8'))) {
    throw new Error('The production build contains debug content in ' + path);
  }
  count++;
  bytes += (await stat(path)).size;
}
console.log(`Production audit passed for ${count} files, ${bytes} bytes on disk. No city tiles pilot modules, assets or markers.`);
