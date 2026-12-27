/** Match the first review's five cameras at street height, in each look. */
import { mkdir, writeFile } from 'node:fs/promises';
import { diskCheck, viewport, withPilot, work } from './city-tiles-browser.mjs';

const out = work + '/review2';
const spots = [
  ['avenue-opera', 2.33316, 48.86865, 343, -1],
  ['palais-garnier', 2.332155, 48.87092, 347, -8],
  ['rue-de-la-paix', 2.331251, 48.86929, 34, -3],
  ['rue-gomboust', 2.333025, 48.867308, 289, -4],
  ['rivoli-echelle', 2.333865, 48.863304, 26, -4],
];

diskCheck();
await mkdir(out, { recursive: true });
await withPilot(async ({ page, open, renderer, chromium }) => {
  const views = [];
  for (const look of ['day', '1900', 'cyberpunk']) {
    await open('?look=' + look);
    await page.addStyleTag({ content: 'header { visibility: hidden }' });
    for (const [place, ...pose] of spots) {
      diskCheck();
      await page.evaluate(async (pose) => {
        window.cityTiles.jump(...pose);
        await new Promise(requestAnimationFrame);
      }, pose);
      await page.waitForFunction(() => window.cityTiles.ready());
      const stats = await page.evaluate(() => window.cityTiles.stats());
      const image = place + '-' + look + '.jpg';
      await page.screenshot({ path: out + '/' + image, type: 'jpeg', quality: 92 });
      views.push({ look, place, pose, image, ...stats });
      console.log(image, stats.triangles, 'triangles,', stats.drawCalls, 'calls');
    }
  }
  await writeFile(work + '/review2.json', JSON.stringify({ chromium, renderer, viewport, cameraHeight: 1.7, views }, null, 2) + '\n');
});
