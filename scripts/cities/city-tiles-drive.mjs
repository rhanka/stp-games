/** Drive the recorded surface corridor at 60 km/h and count late tile frames. */
import { writeFile } from 'node:fs/promises';
import { diskCheck, statistics, withPilot, work } from './city-tiles-browser.mjs';

// Rounded vertices of the checked-in IGN axes, Avenue de l'Opéra to Boulevard des Italiens.
const route = [[2.333552, 48.867765], [2.333146, 48.868698], [2.332909, 48.869244],
  [2.332461, 48.870290], [2.332659, 48.870317], [2.332522, 48.870692], [2.334155, 48.870968],
  [2.335927, 48.871286], [2.337745, 48.871596]];
const speed = 60 / 3.6;

await withPilot(async ({ page, open, renderer, chromium }) => {
  const measurements = [];
  for (const quality of ['high', 'low']) {
    diskCheck();
    await open('?quality=' + quality + '&lon=' + route[0][0] + '&lat=' + route[0][1]);
    await page.selectOption('#mode', 'Drive');
    const row = await page.evaluate(async ({ route, speed }) => {
      const pilot = window.cityTiles;
      const toX = 73_400, toZ = 111_200; // Local east and north metres per degree.
      const cumulative = [0];
      for (let i = 1; i < route.length; i++) {
        const [a, b] = [route[i - 1], route[i]];
        cumulative.push(cumulative.at(-1) + Math.hypot((a[0] - b[0]) * toX, (a[1] - b[1]) * toZ));
      }
      const length = cumulative.at(-1);
      const at = (distance) => {
        const i = cumulative.findIndex((d) => d >= distance && d > 0);
        const t = (distance - cumulative[i - 1]) / (cumulative[i] - cumulative[i - 1]);
        return route[i - 1].map((value, k) => value + (route[i][k] - value) * t);
      };
      const pose = (distance) => {
        const [lon, lat] = at(distance);
        const [a, b] = at(Math.max(0, distance - 5)), [c, d] = at(Math.min(length, distance + 11));
        pilot.jump(lon, lat, Math.atan2((c - a) * toX, (d - b) * toZ) * 180 / Math.PI, -2);
      };
      const frame = () => new Promise(requestAnimationFrame);
      pose(0);
      const warmup = performance.now();
      do {
        await frame();
        if (performance.now() - warmup > 20_000) throw new Error('Drive start did not settle');
      } while (!pilot.ready() || performance.now() - warmup < 750);
      const start = await frame();
      let previous = start;
      let worstMissing = 0, missingFrames = 0, atMetres = 0;
      const triangles = [], calls = [], intervals = [];
      while (atMetres < length) {
        pose(atMetres);
        const now = await frame();
        atMetres = Math.min(length, (now - start) / 1000 * speed);
        const { missing } = pilot.coverage();
        const stats = pilot.stats();
        if (missing) missingFrames++;
        worstMissing = Math.max(worstMissing, missing);
        intervals.push(now - previous);
        previous = now;
        triangles.push(stats.triangles);
        calls.push(stats.drawCalls);
      }
      return { length, triangles, calls, intervals, missingFrames, worstMissing };
    }, { route, speed });
    const { triangles, calls, intervals, ...coverage } = row;
    const result = { quality, ...coverage, triangles: statistics(triangles), calls: statistics(calls), frameIntervals: statistics(intervals) };
    console.log(JSON.stringify(result));
    measurements.push(result);
  }
  await writeFile(work + '/drive3.json', JSON.stringify({ speedKmh: 60, chromium, renderer, measurements }, null, 2) + '\n');
  if (measurements.some(({ missingFrames }) => missingFrames)) throw new Error('A visible tile arrived late during the drive');
});
