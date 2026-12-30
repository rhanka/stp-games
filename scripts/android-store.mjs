// Makes the store pictures of each app of android/games.json from the game's own pictures, without
// a browser and without a hand: `node scripts/android-store.mjs`, on the runner (the Android
// workflow). Needs sharp to read the painted webp pictures and to rasterize the prints of a drawn
// box, as scripts/boxes.mjs does: SHARP_FROM=<folder with sharp in its node_modules>.
//
// The sources, for each game:
// - its box picture: the painted src/shell/theme/pictures/box-<id>.webp when it exists, otherwise
//   the box the game draws itself, through src/shell/build/boxSheet.ts as scripts/boxes.mjs does;
// - its game pictures: the painted src/shell/theme/pictures/part-<id>-*.webp, when they exist.
// A game without painted game pictures gets compositions of its box alone.
//
// The outputs, none of them committed:
// - android/store/<id>/icon-512.png         the store icon, 512 x 512, the box filling the square;
// - android/store/<id>/feature-1024x500.png the feature graphic, the box and two game pictures on
//   the colour of the game;
// - android/store/<id>/phone-1.png, phone-2.png   phone pictures, 1080 x 1920;
// - android/app/generated/<id>/res/drawable-<density>/ic_launcher_foreground.png   the adaptive icon
//   foreground at five densities, the box inside the safe square; the background stays the colour
//   of games.json and the house pawn of main stays the default when this script has not run.
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { GENERATED, readGames } from './android-games.mjs';

const root = join(import.meta.dirname, '..');
const PICTURES = join(root, 'src/shell/theme/pictures');
const STORE = 'android/store';

// ---------- The pure geometry, tested in scripts/android-store.test.ts ----------

/** The launcher layer is 108dp; each density bucket gets its pixel size. */
export const DENSITIES = [['mdpi', 108], ['hdpi', 162], ['xhdpi', 216], ['xxhdpi', 324], ['xxxhdpi', 432]];
/** The adaptive icon safe zone is a circle of 66dp diameter on the 108dp layer. */
export const SAFE = 66 / 108;
/** The side of the largest square inside the safe circle of a layer of `layer` pixels. */
export const safeSide = (layer) => Math.floor((layer * SAFE) / Math.SQRT2);

/** What the script has to work with for a game: its painted box when there is one, its painted game pictures. */
export function sourcesOf(id, pictures = PICTURES) {
  const painted = join(pictures, `box-${id}.webp`);
  const parts = readdirSync(pictures)
    .filter((name) => name.startsWith(`part-${id}-`) && name.endsWith('.webp'))
    .sort()
    .map((name) => join(pictures, name));
  return { box: existsSync(painted) ? painted : null, parts };
}

/**
 * The pictures to make for one game, as pure geometry: which file, how big, on what background,
 * and which source goes in which rectangle. `crop` is 'cover' (the source fills the rectangle,
 * cropped centred) or 'contain' (the source fits inside, centred, on transparency).
 */
export function plan(game, sources) {
  const band = game.colours.background;
  const outputs = [];
  const piece = (source, index, x, y, width, height, crop) => ({ source, index, x, y, width, height, crop });
  // The store icon: the box fills the square.
  outputs.push({ file: join(STORE, game.id, 'icon-512.png'), width: 512, height: 512, background: band,
    pieces: [piece('box', 0, 0, 0, 512, 512, 'cover')] });
  // The adaptive icon foreground, at each density: the box inside the safe square, on transparency.
  for (const [density, layer] of DENSITIES) {
    const side = safeSide(layer);
    const at = Math.round((layer - side) / 2);
    outputs.push({ file: join(GENERATED, game.id, 'res', `drawable-${density}`, 'ic_launcher_foreground.png'),
      width: layer, height: layer, background: null, pieces: [piece('box', 0, at, at, side, side, 'contain')] });
  }
  // The feature graphic: the box on the left, two game pictures stacked on the right; without game
  // pictures, the box alone, centred.
  const feature = { file: join(STORE, game.id, 'feature-1024x500.png'), width: 1024, height: 500, background: band, pieces: [] };
  if (sources.parts.length > 0) {
    feature.pieces.push(piece('box', 0, 40, 40, 336, 420, 'contain'));
    sources.parts.slice(0, 2).forEach((_, index) => feature.pieces.push(piece('part', index, 396, 40 + index * 220, 588, 200, 'contain')));
  } else {
    feature.pieces.push(piece('box', 0, 40, 40, 944, 420, 'contain'));
  }
  outputs.push(feature);
  // The phone pictures: the box above a game picture; without game pictures, the box alone, then a
  // closer look at it.
  const phone = (name, pieces) => outputs.push({ file: join(STORE, game.id, name), width: 1080, height: 1920, background: band, pieces });
  if (sources.parts.length > 0) {
    sources.parts.slice(0, 2).forEach((_, index) => phone(`phone-${index + 1}.png`, [
      piece('box', 0, 60, 60, 960, 800, 'contain'),
      piece('part', index, 60, 900, 960, 960, 'contain'),
    ]));
  } else {
    phone('phone-1.png', [piece('box', 0, 60, 60, 960, 1800, 'contain')]);
    phone('phone-2.png', [piece('box', 0, 0, 0, 1080, 1920, 'cover')]);
  }
  return outputs;
}

// ---------- The execution, with sharp ----------

/** The box of a game as a sharp input: the painted picture, or the box the game draws itself. */
async function loadBox(game, sources, sharp) {
  if (sources.box) return { buffer: readFileSync(sources.box) };
  // As scripts/boxes.mjs: the sheet of the boxes, without its style sheets, and sharp for the prints.
  const { runnerImport } = await import('vite');
  const noStyle = { name: 'no-style', enforce: 'pre', resolveId: (id) => (id.endsWith('.css') ? '\0no-style' : null), load: (id) => (id === '\0no-style' ? '' : null) };
  const { module } = await runnerImport(join(root, 'src/shell/build/boxSheet.ts'), { root, configFile: false, logLevel: 'error', plugins: [noStyle] });
  const pixels = async (svg) => {
    const { data, info } = await sharp(Buffer.from(svg)).flatten().removeAlpha().raw().toBuffer({ resolveWithObject: true });
    return { width: info.width, height: info.height, data: Float32Array.from(data, (value) => value / 255) };
  };
  const { width, height, data } = await module.drawBox(game.id, 1024, pixels);
  return { buffer: Buffer.from(data), raw: { width, height, channels: 3 } };
}

async function make(game, sharp) {
  const sources = sourcesOf(game.id);
  const inputs = {
    box: await loadBox(game, sources, sharp),
    parts: await Promise.all(sources.parts.map(async (path) => ({ buffer: readFileSync(path) }))),
  };
  const open = (input) => (input.raw ? sharp(input.buffer, { raw: input.raw }) : sharp(input.buffer));
  const outputs = plan(game, sources);
  for (const output of outputs) {
    const composites = [];
    for (const piece of output.pieces) {
      const input = piece.source === 'box' ? inputs.box : inputs.parts[piece.index];
      if (!input) throw new Error(`${game.id}: no source for ${piece.source} ${piece.index}`);
      const resized = await open(input)
        .resize(piece.width, piece.height, { fit: piece.crop, position: 'centre', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png().toBuffer();
      composites.push({ input: resized, left: piece.x, top: piece.y });
    }
    const base = output.background ?? { r: 0, g: 0, b: 0, alpha: 0 };
    const file = join(root, output.file);
    mkdirSync(dirname(file), { recursive: true });
    await sharp({ create: { width: output.width, height: output.height, channels: 4, background: base } })
      .composite(composites).png().toFile(file);
    console.log(`${output.file} (${output.width}x${output.height})`);
  }
  return outputs.length;
}

if (process.argv[1] === import.meta.filename) {
  const sharp = createRequire(`${resolve(process.env.SHARP_FROM ?? '.')}/package.json`)('sharp');
  const { games } = readGames(readFileSync(join(root, 'android/games.json'), 'utf8'));
  for (const game of games) console.log(`${game.id}: ${await make(game, sharp)} pictures`);
}
