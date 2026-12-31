// Input files are made by export_descent.py in the Blender studio directory.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const input = process.argv[2] ?? 'tmp/ski-descent';
const assets = 'src/games/poudre-d-escampette/descent/assets';
mkdirSync(assets, { recursive: true });
for (const equipment of ['ski', 'board']) for (const lod of ['near', 'far']) {
  const name = `sacha-${equipment}-${lod}`;
  writeFileSync(join(assets, name + '.car'), gzipSync(readFileSync(join(input, name + '.raw')), { level: 9 }));
}
for (const layer of ['ridges', 'near']) {
  // The image bytes are a texture inside the game pack, with the other binary models.
  const output = join(assets, `alpine-${layer}.webp`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-threads', '2', '-i', join(input, layer + '.png'),
    '-vf', 'scale=1536:-2', '-c:v', 'libwebp', '-quality', '87', '-compression_level', '6', '-threads', '2', '-f', 'webp', output]);
  if (readFileSync(output).byteLength >= 250_000) throw new Error(`${layer} exceeds the panorama budget`);
}
