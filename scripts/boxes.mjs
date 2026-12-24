// Draws the boxes that games make themselves (`cover.box`), without a browser, beside painted ones:
//   SHARP_FROM=<folder with sharp in its node_modules> npm run boxes -- sheet.png my-game =cube =serpent
// `=` before the id of a game: its painted box.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { runnerImport } from 'vite';

const [out, ...ids] = process.argv.slice(2);
if (!out || ids.length === 0) throw new Error('Usage: npm run boxes -- sheet.png <id> [=<id of a painted box>]…');
const sharp = createRequire(`${resolve(process.env.SHARP_FROM ?? '.')}/package.json`)('sharp');
const root = new URL('..', import.meta.url).pathname;
/** As in src/shell/build/plugin.ts: a sheet of styles says nothing here. */
const noStyle = { name: 'no-style', enforce: 'pre', resolveId: (id) => (id.endsWith('.css') ? '\0no-style' : null), load: (id) => (id === '\0no-style' ? '' : null) };
const { module } = await runnerImport(`${root}src/shell/build/boxSheet.ts`, { root, configFile: false, logLevel: 'error', plugins: [noStyle] });

const [WIDTH, HEIGHT, GAP] = [264, 330, 10];
async function pixels(svg) {
  const { data, info } = await sharp(Buffer.from(svg)).flatten().removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: Float32Array.from(data, (value) => value / 255) };
}
async function boxOf(id) {
  const painting = `${root}src/shell/theme/pictures/box-${id.replace('=', '')}.webp`;
  if (id.startsWith('=')) {
    if (!existsSync(painting)) throw new Error(`Nobody has painted ${id.slice(1)}`);
    return sharp(painting).resize(WIDTH, HEIGHT, { fit: 'contain', position: 'top' }).png().toBuffer();
  }
  const { width, height, data, solid } = await module.drawBox(id, WIDTH, pixels);
  console.log(`${id}: ${solid.parts.length} things, ${solid.prints.length} prints, ${gzipSync(JSON.stringify(solid)).length} bytes`);
  return sharp(Buffer.from(data), { raw: { width, height, channels: 3 } }).png().toBuffer();
}
const boxes = [];
for (const id of ids) boxes.push(await boxOf(id));
const ROW = 7;
await sharp({ create: { width: Math.min(ROW, boxes.length) * (WIDTH + GAP) + GAP, height: Math.ceil(boxes.length / ROW) * (HEIGHT + GAP) + GAP, channels: 3, background: '#7a5232' } })
  .composite(boxes.map((input, i) => ({ input, left: GAP + (i % ROW) * (WIDTH + GAP), top: GAP + Math.floor(i / ROW) * (HEIGHT + GAP) }))).png().toFile(out);
