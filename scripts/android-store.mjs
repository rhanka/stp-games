// Frames the browser's 3D models and play scenes for the Android listing and launcher.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { createServer } from 'vite';

/** @type {[string, number][]} */
export const DENSITIES = [
  ['mdpi', 108], ['hdpi', 162], ['xhdpi', 216], ['xxhdpi', 324], ['xxxhdpi', 432],
];
export const FEATURE = { width: 1024, height: 500 };
const clear = { r: 0, g: 0, b: 0, alpha: 0 };

/** The largest square inside the 66dp safe circle of the 108dp adaptive layer. */
export const safeSide = (layer) => Math.floor(layer * 66 / (108 * Math.SQRT2));

export function plan(game) {
  const store = join('android/store', game.id);
  return {
    icon: { file: join(store, 'icon-512.png'), size: 512, subject: 432, background: game.colours.background },
    foregrounds: DENSITIES.map(([density, size]) => ({
      file: join('android/app/generated', game.id, 'res', `drawable-${density}`, 'ic_launcher_foreground.png'),
      size, subject: safeSide(size), background: clear,
    })),
    features: Object.entries(game.titles).map(([language, title]) => ({
      language, title, file: join(store, `feature-1024x500-${language}.png`),
    })),
  };
}

async function writeIcon(sharp, output, model) {
  const { file, size, subject, background } = output;
  const image = await sharp(model).resize(subject, subject, { fit: 'contain', background: clear }).png().toBuffer();
  mkdirSync(dirname(file), { recursive: true });
  await sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: image, gravity: 'centre' }]).png().toFile(file);
  console.log(`${file} (${size}x${size})`);
}

export async function makeStore(browser, games, sceneFor) {
  const sharp = createRequire(`${resolve(process.env.SHARP_FROM ?? 'android/tools')}/package.json`)('sharp');
  // Load the source models and the typeface without adding an artwork route to the published build.
  const server = await createServer({ configFile: false, server: { host: '127.0.0.1', port: 4175, strictPort: true } });
  try {
    await server.listen();
    const page = await browser.newPage({ viewport: FEATURE });
    try {
      await page.goto(new URL('scripts/android-artwork.html', server.resolvedUrls.local[0]).href);
      for (const game of games) {
        const outputs = plan(game);
        const data = await page.evaluate(async (id) => {
          const { icon } = await import('/src/shell/build/androidArtwork.ts');
          return icon(id);
        }, game.id);
        const source = Buffer.from(data.split(',')[1], 'base64');
        const alpha = (await sharp(source).stats()).channels[3];
        if (alpha?.min !== 0 || alpha.max !== 255) throw new Error(`${game.id}: no isolated 3D subject`);
        const model = await sharp(source).trim({ background: '#00000000' }).png().toBuffer();
        for (const output of [outputs.icon, ...outputs.foregrounds]) await writeIcon(sharp, output, model);
        for (const output of outputs.features) {
          const image = await sceneFor(game.id, output.language);
          await page.evaluate(async ({ src, title, language }) => {
            document.documentElement.lang = language;
            const image = document.querySelector('img');
            image.src = src;
            if (!(await document.fonts.load('62px Caprasimo', title)).length) throw new Error('Caprasimo did not load');
            document.querySelector('h1').textContent = title;
            await image.decode();
          }, { src: `data:image/png;base64,${image.toString('base64')}`, title: output.title, language: output.language });
          const png = await page.screenshot({ path: output.file });
          const { width, height } = await sharp(png).metadata();
          if (width !== FEATURE.width || height !== FEATURE.height) throw new Error(`${output.file}: unexpected feature dimensions`);
          console.log(`${output.file} (${FEATURE.width}x${FEATURE.height})`);
        }
      }
    } finally {
      await page.close();
    }
  } finally {
    await server.close();
  }
}
