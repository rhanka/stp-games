/** Capture and compare the debug trial in Chromium. */
import { execFileSync } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { runnerImport } from 'vite';
import { withPilot, work } from './city-tiles-browser.mjs';

const { MAX_CALLS, VIEWS } = (await runnerImport('src/cities/tiles/stream.ts', { configFile: false })).module;
const output = work + '/paris-drive-3';
const viewport = { width: 1280, height: 720 };
const fps = 20, seconds = 12, seed = 7;
const replay = '?race=1&record=1&seed=' + seed;
const kind = process.argv[2] ?? 'pictures';
const filmLook = process.argv[3];
const filmPart = process.argv[4] === undefined ? undefined : Number(process.argv[4]);
const palettes = [['day', 'day'], ['night', 'cyberpunk']].filter(([look]) => !filmLook || look === filmLook);
if (!['pictures', 'films', 'horizon', 'compare'].includes(kind)) throw new Error('Choose pictures, films, horizon or compare');
if (!palettes.length || filmLook && kind !== 'films') throw new Error('A look can only be selected for a film');
if (filmPart !== undefined && (!filmLook || ![1, 2].includes(filmPart))) throw new Error('Select a film look and part 1 or 2');
const shots = [
  { place: 'italiens-grid', station: 62, pan: 0, fov: 62 },
  { place: 'palais-garnier', station: 384, pan: -40, fov: 83, pitch: 2 },
  { place: 'scribe-rail', station: 565, pan: 0, fov: 62 },
  { place: 'auber-rail', station: 739, pan: -16, fov: 69 },
  { place: 'garnier-stage-house', station: 744, pan: 29, fov: 75, pitch: 0 },
  { place: 'halevy', station: 905, pan: 17, fov: 68 },
  { place: 'drouot-approach', station: 1475, pan: 0, fov: 62 },
  { place: 'richelieu-drouot-corner', station: 1556, pan: 9, fov: 58, pitch: 4 },
  { place: 'richelieu-drouot-exit', station: 1586, pan: 0, fov: 65 },
];
const pairStations = [55, 155, 255, 384, 470, 565, 650, 739, 801, 877, 970, 1050, 1170, 1290, 1385, 1455, 1525, 1565, 1600, 1700];
const { module: grid } = await runnerImport('src/cities/tiles/grid.ts', { configFile: false });
const { module: { pilotAddresses, VIEWS } } = await runnerImport('src/cities/tiles/stream.ts', { configFile: false });
const { module: { worldBounds } } = await runnerImport('src/cities/tiles/tile.ts', { configFile: false });
const ground = [...pilotAddresses, ...grid.DROUOT_NEIGHBOURS].map(worldBounds);

await mkdir(output + '/' + kind, { recursive: true });
const report = [];
await withPilot(async ({ page, open, renderer, chromium }) => {
  const decorate = async (palette, extra = '') => {
    await open(replay + '&look=' + palette + extra);
    await page.addStyleTag({ content: 'header { display:none } footer { font-size:10px; opacity:.84 }' +
      (kind === 'films' ? '' : ' #race-hud { display:none }') });
  };
  const settle = () => page.waitForFunction(() => {
    const city = window.cityTiles, coverage = city.coverage();
    return city.ready() && !coverage.missing && coverage.nearStreet && coverage.aheadStreet;
  }, undefined, { timeout: 35_000 });
  const seek = (station) => page.evaluate((station) => {
    const city = window.cityTiles;
    let state = city.raceState();
    while ((state.karts[state.player].s < 0 || state.station < station) && state.time < 90) {
      city.advanceReplay(3, false);
      state = city.raceState();
    }
  }, station);
  const capture = async (image, shot, solo) => {
    await page.evaluate(({ shot: { station, pan, pitch, fov }, solo }) => {
      const city = window.cityTiles;
      city.frameReplay(pan, fov, pitch);
      if (solo) city.poseReplay(station);
    }, { shot, solo });
    await settle();
    const info = await page.evaluate(() => {
      const city = window.cityTiles;
      return { ...city.stats(), ...city.raceState(), coverage: city.coverage() };
    });
    await page.screenshot({ path: output + '/' + kind + '/' + image, type: 'jpeg', quality: 92 });
    return { image, ...info };
  };

  if (kind === 'pictures') {
    for (const [look, palette] of palettes) {
      await decorate(palette);
      for (const shot of shots) {
        await seek(shot.station);
        report.push({ ...shot, look, ...await capture(shot.place + '-' + look + '.jpg', shot, false) });
      }
    }
  } else if (kind === 'horizon') {
    for (const quality of ['high', 'low']) {
      await decorate('day', '&quality=' + quality);
      for (let station = 1385; station <= 1565; station += 10) {
        const shot = { station, pan: 0, fov: 59 };
        const image = await capture(quality + '-' + station + '.jpg', shot, true);
        const { x, z, yaw } = image.eye;
        const end = VIEWS[quality].reach - 15; // Full fog just beyond this point.
        const holes = [];
        for (let d = 10; d <= end; d += 5) {
          const point = [x - d * Math.sin(yaw), z - d * Math.cos(yaw)];
          if (!ground.some((bounds) => grid.contains(point, bounds))) holes.push(d);
        }
        report.push({ ...image, requestedStation: station, quality, holes });
      }
    }
  } else if (kind === 'compare') {
    for (const [look, palette] of palettes) for (const source of ['tiles', 'pack']) {
      await decorate(palette, source === 'pack' ? '&pack=1' : '');
      for (const [i, station] of pairStations.entries()) {
        if (i % 2 !== Number(look === 'night')) continue;
        const shot = { station, pan: station === 384 ? -42 : 0, fov: station === 384 ? 83 : 59 };
        report.push({ ...await capture(station + '-' + source + '.jpg', shot, true), requestedStation: station, source, look });
      }
    }
  } else {
    for (const [look, palette] of palettes) {
      const clips = [];
      for (const [part, station] of [[1, 0], [2, 1385]]) {
        if (filmPart !== undefined && part !== filmPart) continue;
        await decorate(palette);
        if (station) await seek(station);
        else await page.evaluate(() => window.cityTiles.advanceReplay(255));
        await settle();
        const frames = output + '/films/frames-' + look + '-' + part;
        await mkdir(frames, { recursive: true });
        const sample = { look, part, triangles: 0, drawCalls: 0, streetMisses: 0, nearbyBuildingDrops: 0, fadedFrames: 0 };
        const start = await page.evaluate((step) => {
          window.cityTiles.manualReplay();
          const canvas = document.createElement('canvas');
          canvas.width = 1280;
          canvas.height = 720;
          const ctx = canvas.getContext('2d');
          window.captureGrandFrame = () => {
            ctx.drawImage(document.querySelector('canvas'), 0, 0);
            const hud = ['#race-lap', '#race-place', '#race-speed'].map((id) => document.querySelector(id).textContent).join('   ·   ');
            const credit = 'IGN BD TOPO® · Licence Ouverte 2.0 · Modified data';
            ctx.font = '600 17px system-ui';
            const w = ctx.measureText(hud).width + 28;
            ctx.fillStyle = 'rgba(16,22,32,.84)';
            ctx.fillRect(1260 - w, 20, w, 35);
            ctx.fillStyle = '#f4efe5';
            ctx.fillText(hud, 1274 - w, 43);
            const count = document.querySelector('#race-count').textContent;
            if (count) {
              ctx.textAlign = 'center';
              ctx.font = '700 36px system-ui';
              ctx.fillText(count, 640, 112);
              ctx.textAlign = 'start';
            }
            ctx.font = '11px system-ui';
            ctx.fillStyle = 'rgba(16,22,32,.84)';
            ctx.fillRect(16, 682, ctx.measureText(credit).width + 16, 23);
            ctx.fillStyle = '#f4efe5';
            ctx.fillText(credit, 24, 697);
            return canvas.toDataURL('image/jpeg', 0.93).split(',')[1];
          };
          const { time, station } = window.cityTiles.raceState();
          return { time: time + step, station };
        }, 1 / fps);
        sample.from = start.station;
        for (let i = 0; i < fps * seconds; i++) {
          const frame = await page.evaluate(async (ticks) => {
            const city = window.cityTiles;
            city.advanceReplay(ticks);
            const complete = ({ missing, nearStreet, aheadStreet, droppedNearBuildings }) =>
              !missing && nearStreet && aheadStreet && !droppedNearBuildings;
            for (let retry = 0; retry < 24 && !complete(city.coverage()); retry++) {
              await new Promise(requestAnimationFrame);
              city.advanceReplay(0);
            }
            const { veils, station } = city.raceState();
            return { image: window.captureGrandFrame(), coverage: city.coverage(), veils: veils.length, station, ...city.stats() };
          }, 60 / fps);
          await writeFile(frames + '/' + String(i).padStart(4, '0') + '.jpg', Buffer.from(frame.image, 'base64'));
          sample.triangles = Math.max(sample.triangles, frame.triangles);
          sample.drawCalls = Math.max(sample.drawCalls, frame.drawCalls);
          sample.streetMisses += Number(frame.coverage.missing > 0 || !frame.coverage.nearStreet || !frame.coverage.aheadStreet);
          sample.nearbyBuildingDrops += Number(frame.coverage.droppedNearBuildings > 0);
          sample.fadedFrames += Number(frame.veils > 0);
          sample.to = frame.station;
          if (i % 80 === 0) console.log(look, part, i, '/', fps * seconds);
        }
        const { pcm, rate, cues, peak, playerCueTimes } = await page.evaluate(({ start, seconds }) => window.cityTiles.replayAudio(start, seconds),
          { start: start.time, seconds });
        const audio = frames + '/contacts.pcm';
        await writeFile(audio, Buffer.from(pcm, 'base64'));
        sample.contactCues = cues;
        sample.playerCueTimes = playerCueTimes;
        sample.audioPeakDbfs = peak > 0 ? 20 * Math.log10(peak) : null;
        const clip = look + '-' + part + '.webm';
        execFileSync('rtk', ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(fps),
          '-i', frames + '/%04d.jpg', '-f', 's16le', '-ar', String(rate), '-ac', '1', '-i', audio,
          '-c:v', 'libvpx-vp9', '-threads', '2', '-row-mt', '1', '-deadline', 'realtime',
          '-cpu-used', '5', '-crf', '24', '-b:v', '0', '-pix_fmt', 'yuv420p', '-c:a', 'libvorbis', '-q:a', '5',
          output + '/films/' + clip], { stdio: 'inherit' });
        await rm(frames, { recursive: true });
        clips.push(clip);
        report.push(sample);
        await writeFile(output + '/films/' + look + '-' + part + '.json',
          JSON.stringify({ viewport, fps, seconds, renderer, chromium, ...sample }, null, 2) + '\n');
      }
      if (filmPart !== undefined) continue;
      const concat = output + '/films/' + look + '.txt';
      await writeFile(concat, clips.map((file) => "file '" + file + "'").join('\n') + '\n');
      execFileSync('rtk', ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '1',
        '-i', concat, '-c', 'copy', output + '/films/' + look + '.webm'], { stdio: 'inherit' });
      await rm(concat);
      for (const clip of clips) await rm(output + '/films/' + clip);
    }
  }
  const manifest = kind + (filmLook ? '-' + filmLook : '') + (filmPart ? '-' + filmPart : '');
  await writeFile(output + '/' + manifest + '.json', JSON.stringify({ viewport, seed, fps, seconds, renderer, chromium, report }, null, 2) + '\n');
  if (report.some(({ triangles, drawCalls, quality }) => triangles > VIEWS[quality].budget || drawCalls > MAX_CALLS)) {
    throw new Error('Race view exceeds the selected budget');
  }
  if (report.some(({ holes, coverage, streetMisses, nearbyBuildingDrops }) =>
    holes?.length || coverage?.droppedNearBuildings || streetMisses || nearbyBuildingDrops)) {
    throw new Error('A view lost street coverage or nearby buildings');
  }
  if (kind === 'films' && filmPart === undefined && palettes.some(([look]) =>
    !report.some((sample) => sample.look === look && sample.playerCueTimes.length && sample.audioPeakDbfs > -29 && sample.audioPeakDbfs < -9))) {
    throw new Error('A film lacks a player contact cue at the review level');
  }
}, viewport, replay + '&look=day');
