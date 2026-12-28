/** Capture the same seeded debug race in daylight and at night. */
import { execFileSync } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { withPilot, work } from './city-tiles-browser.mjs';

const output = work + '/paris-drive-2';
const viewport = { width: 1280, height: 720 };
const fps = 20, seconds = 24, seed = 7;
const replay = '?race=1&record=1&seed=' + seed + '&look=';
const kind = process.argv[2] ?? 'pictures';
if (!['pictures', 'films'].includes(kind)) throw new Error('Choose pictures or films');
const shots = [
  { place: 'italiens-grid', station: 62, pan: 0, fov: 62 },
  { place: 'palais-garnier', station: 384, pan: -48, fov: 83, pitch: 0 },
  { place: 'scribe', station: 665, pan: 0, fov: 62 },
  { place: 'auber-west', station: 739, pan: -16, fov: 69 },
  { place: 'garnier-stage-house', station: 744, pan: 40, fov: 75, pitch: -8 },
  { place: 'halevy-south', station: 905, pan: 17, fov: 68 },
  { place: 'halevy-north', station: 969, pan: -8, fov: 65 },
  { place: 'haussmann', station: 1170, pan: 0, fov: 62 },
  { place: 'richelieu-drouot-corner', station: 1556, pan: 17, fov: 56, pitch: -4 },
  { place: 'richelieu-drouot-exit', station: 1586, pan: 0, fov: 65 },
];
await mkdir(output, { recursive: true });
const report = [];
await withPilot(async ({ page, open, renderer, chromium }) => {
  for (const [look, palette] of [['day', 'day'], ['night', 'cyberpunk']]) {
    if (look !== 'day') await open(replay + palette);
    await page.addStyleTag({ content: 'header { display: none } footer { font-size: 10px; opacity: .82; }' });
    if (kind === 'pictures') {
      await page.addStyleTag({ content: '#race-hud { display: none }' });
      for (const [i, shot] of shots.entries()) {
        await page.evaluate(({ station, pan, fov, pitch }) => {
          const city = window.cityTiles;
          let race = city.raceState();
          while ((race.karts[race.player].s < 0 || race.station < station) && race.time < 80) {
            city.advanceReplay(6, false);
            race = city.raceState();
          }
          city.frameReplay(pan, fov, pitch);
        }, shot);
        await page.waitForFunction(() => window.cityTiles.ready() && window.cityTiles.coverage().missing === 0 && window.cityTiles.coverage().nearStreet);
        const info = await page.evaluate(() => ({ ...window.cityTiles.stats(), ...window.cityTiles.raceState(), coverage: window.cityTiles.coverage() }));
        const image = String(i + 1).padStart(2, '0') + '-' + shot.place + '-' + look + '.jpg';
        await page.screenshot({ path: output + '/' + image, type: 'jpeg', quality: 94 });
        report.push({ image, look, ...shot, ...info, requestedStation: shot.station });
        console.log(image, info.triangles, info.drawCalls);
      }
    } else {
      const frames = output + '/frames-' + look;
      await mkdir(frames, { recursive: true });
      const sample = { look, film: look + '.webm', triangles: 0, drawCalls: 0, maxMissing: 0,
        nearStreetMisses: 0, aheadStreetMisses: 0, nearbyBuildingDrops: 0, cutFrames: 0, nearby: [] };
      // Start just ahead of the green light. Both palettes use the same 60 Hz ticks.
      const start = await page.evaluate((step) => {
        window.cityTiles.advanceReplay(255);
        window.cityTiles.manualReplay();
        const canvas = document.createElement('canvas');
        canvas.width = 1280;
        canvas.height = 720;
        const ctx = canvas.getContext('2d');
        window.captureGrandFrame = () => {
          ctx.drawImage(document.querySelector('canvas'), 0, 0);
          const hud = ['#race-lap', '#race-place', '#race-speed'].map((id) => document.querySelector(id).textContent).join('   ·   ');
          const credit = 'IGN BD TOPO® · Licence Ouverte 2.0 · 27 Dec 2026 · modified data';
          ctx.font = '600 17px system-ui';
          const width = ctx.measureText(hud).width + 28;
          ctx.fillStyle = 'rgba(16,22,32,0.84)';
          ctx.fillRect(canvas.width - width - 20, 20, width, 35);
          ctx.fillStyle = '#f4efe5';
          ctx.fillText(hud, canvas.width - width - 6, 43);
          const count = document.querySelector('#race-count').textContent;
          if (count) {
            ctx.textAlign = 'center';
            ctx.font = '700 36px system-ui';
            ctx.fillText(count, canvas.width / 2, 112);
            ctx.textAlign = 'start';
          }
          ctx.font = '11px system-ui';
          ctx.fillStyle = 'rgba(16,22,32,0.84)';
          ctx.fillRect(16, 682, ctx.measureText(credit).width + 16, 23);
          ctx.fillStyle = '#f4efe5';
          ctx.fillText(credit, 24, 697);
          return canvas.toDataURL('image/jpeg', 0.93).split(',')[1];
        };
        return window.cityTiles.raceState().time + step;
      }, 1 / fps);
      for (let i = 0; i < fps * seconds; i++) {
        const frame = await page.evaluate((ticks) => {
          const city = window.cityTiles;
          city.advanceReplay(ticks);
          const [{ karts, player, cuts }, stats] = [city.raceState(), city.stats()];
          return { image: window.captureGrandFrame(),
            coverage: city.coverage(), cuts: cuts.length, nearby: karts.filter(({ s, d }, seat) =>
              seat !== player && Math.abs(s - karts[player].s) < 25 && Math.abs(d - karts[player].d) < 10).length, ...stats };
        }, 60 / fps);
        await writeFile(frames + '/' + String(i).padStart(4, '0') + '.jpg', Buffer.from(frame.image, 'base64'));
        sample.triangles = Math.max(sample.triangles, frame.triangles);
        sample.drawCalls = Math.max(sample.drawCalls, frame.drawCalls);
        sample.maxMissing = Math.max(sample.maxMissing, frame.coverage.missing);
        if (!frame.coverage.nearStreet) sample.nearStreetMisses++;
        if (!frame.coverage.aheadStreet) sample.aheadStreetMisses++;
        if (frame.coverage.droppedNearBuildings) sample.nearbyBuildingDrops++;
        if (frame.cuts) sample.cutFrames++;
        sample.nearby.push(frame.nearby);
        if (i % 80 === 0) console.log(look, i, '/' , fps * seconds);
      }
      const { pcm, rate, cues } = await page.evaluate(({ start, seconds }) => window.cityTiles.replayAudio(start, seconds), { start, seconds });
      const audio = frames + '/contacts.pcm';
      await writeFile(audio, Buffer.from(pcm, 'base64'));
      sample.contactCues = cues;
      execFileSync('rtk', ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(fps),
        '-i', frames + '/%04d.jpg', '-f', 's16le', '-ar', String(rate), '-ac', '1', '-i', audio,
        '-c:v', 'libvpx-vp9', '-threads', '2', '-row-mt', '1', '-deadline', 'realtime',
        '-cpu-used', '5', '-crf', '24', '-b:v', '0', '-pix_fmt', 'yuv420p', '-c:a', 'libvorbis', '-q:a', '4', output + '/' + sample.film], { stdio: 'inherit' });
      await rm(frames, { recursive: true });
      report.push(sample);
    }
  }
  if (report.some(({ triangles, drawCalls }) => triangles > 60_000 || drawCalls > 15)) throw new Error('Race view exceeds the High budget');
  if (kind === 'pictures') {
    if (report.some(({ coverage }) => !coverage.aheadStreet || coverage.droppedNearBuildings)) {
      throw new Error('A review picture lost the detailed street or a nearby building');
    }
    await open('?race=1&quality=low');
    await page.waitForFunction(() => window.cityTiles.raceState().time > 1, undefined, { timeout: 20_000 });
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => {
      const race = window.cityTiles.raceState();
      return race.karts.length === 8 && race.karts[race.player].curve > 0.012 && window.cityTiles.stats().triangles <= 25_000;
    });
    await page.keyboard.up('ArrowRight');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !window.cityTiles.raceState());
    console.log('Light keyboard trial passed');
  } else if (report.some(({ maxMissing, nearStreetMisses, aheadStreetMisses, nearbyBuildingDrops, contactCues }) =>
    maxMissing || nearStreetMisses || aheadStreetMisses || nearbyBuildingDrops || !contactCues)) {
    throw new Error('A film lost street detail, nearby buildings or its contact audio');
  }
  await writeFile(output + '/' + kind + '.json', JSON.stringify({ viewport, seed, fps, seconds, renderer, chromium, report }, null, 2) + '\n');
}, viewport, replay + 'day');
