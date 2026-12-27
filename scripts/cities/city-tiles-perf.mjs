/** Measure a settled Avenue de l'Opéra view at all three quality settings. */
import { writeFile } from 'node:fs/promises';
import { diskCheck, statistics, viewport, withPilot, work } from './city-tiles-browser.mjs';

await withPilot(async ({ page, open, renderer, software, chromium }) => {
  const measurements = [];
  for (const quality of ['high', 'medium', 'low']) {
    diskCheck();
    await open('?measure=1&quality=' + quality);
    const sample = await page.evaluate(async () => {
      const pilot = window.cityTiles;
      const frame = () => new Promise(requestAnimationFrame);
      for (let i = 0; i < 30; i++) await frame();
      pilot.resetTimings();
      const triangles = [], calls = [];
      for (let i = 0; i < 120; i++) {
        pilot.jump(2.33316, 48.86865, 343 + 0.12 * Math.sin(i / 6), -1);
        await frame();
        const stats = pilot.stats();
        triangles.push(stats.triangles);
        calls.push(stats.drawCalls);
      }
      const canvas = document.querySelector('canvas');
      return { triangles, calls, buffer: [canvas.width, canvas.height], ...pilot.timings() };
    });
    const { frames, submit, gpu, fetch, mesh, triangles, calls, ...memory } = sample;
    measurements.push({ quality, ...memory, frames: statistics(frames), submit: statistics(submit), gpu: statistics(gpu),
      fetch: statistics(fetch), bake: statistics(mesh), triangles: statistics(triangles), calls: statistics(calls) });
  }
  const report = { chromium, renderer, software, viewport, measurements };
  console.log(JSON.stringify(report, null, 2));
  await writeFile(work + '/measurements3.json', JSON.stringify(report, null, 2) + '\n');
});
