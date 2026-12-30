/** One locked capture per invocation. Run with Chromium and FFmpeg on the review machine. */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { runnerImport } from 'vite';
import { withPilot, work } from './city-tiles-browser.mjs';

const { MAX_CALLS, VIEWS } = (await runnerImport('src/cities/tiles/stream.ts', { configFile: false })).module;
const [mode, filmLook, ...rest] = process.argv.slice(2);
if (rest.length || !(['pictures', 'vistas'].includes(mode) && !filmLook || mode === 'film' && ['day', 'night'].includes(filmLook))) {
  throw new Error('Use pictures, vistas, film day, or film night');
}
const output = work + '/paris-boulevards';
const seed = 7;
const desktop = { width: 1280, height: 720 };
const phone = { width: 390, height: 844 };
const video = { width: 640, height: 360 };
const fps = 12, seconds = 40, ticks = 60 / fps;
const deadline = performance.now() + 153_000;
const scenes = [
  ['start-grid', null], ['boulevard-des-italiens', 228], ['scribe-bend', 565],
  ['auber-garnier', 856], ['boulevard-haussmann', 1200], ['richelieu-drouot', 1548],
  ['capucines-garnier', 402], ['capucines-turn-garnier', 478],
];
const query = (look, quality) => '?race=1&record=1&seed=' + seed + '&quality=' + quality +
  (look === 'night' ? '&look=cyberpunk&level=night' : '&look=day&level=normal');

function checkTime() {
  if (performance.now() > deadline) throw new Error('Capture exceeded the 153 s working deadline');
}

async function settled(page) {
  // Manual replay must repaint while tiles load and bake. Never advance race time here.
  await page.evaluate(async () => {
    const city = window.cityTiles;
    const end = performance.now() + 5000;
    do {
      await new Promise(requestAnimationFrame);
      city.advanceReplay(0);
      const coverage = city.coverage();
      if (city.ready() && !coverage.missing && coverage.nearStreet && coverage.aheadStreet) return;
    } while (performance.now() < end);
    throw new Error('Tiles did not settle ' + JSON.stringify(city.coverage()));
  });
}

function overBudget({ quality, triangles, drawCalls }) {
  return triangles > VIEWS[quality].budget || drawCalls > MAX_CALLS;
}

async function pictures(page, open) {
  const shots = [];
  for (const look of ['day', 'night']) {
    const pairs = new Map();
    for (const [name, viewport, quality] of [['desktop', desktop, 'high'], ['phone', phone, 'low']]) {
      checkTime();
      await page.setViewportSize(viewport);
      await open(query(look, quality));
      await page.addStyleTag({ content: 'header, #race-hud { display:none } footer { font-size:10px }' });
      await page.evaluate(() => window.cityTiles.manualReplay());
      const frames = await page.evaluate((scenes) => {
        const city = window.cityTiles;
        const best = scenes.map(() => ({ tick: 0, score: -Infinity }));
        city.seekReplay(0);
        for (let tick = 0; tick < 60 * 70; tick += 4) {
          const { time, station, player, karts } = city.raceState();
          if (time > 0 && station > 1590) break;
          if (time > 0 && karts[player].s > 0) {
            for (const [index, [place, target]] of scenes.entries()) {
              if (target === null || Math.abs(station - target) > (place.endsWith('garnier') ? 4 : 20)) continue;
              const rivals = city.visibleRivals();
              const gap = Math.min(...karts.filter((_, i) => i !== player).map((kart) => Math.abs(kart.s - karts[player].s)));
              const score = rivals.length * 100 - Math.abs(station - target) * 2 - Math.min(60, gap) * 0.30;
              if (score > best[index].score) best[index] = { tick, score };
            }
          }
          city.advanceReplay(4, false);
        }
        if (best.slice(1).some(({ tick }) => tick === 0)) throw new Error('Could not find every review station');
        return best.map(({ tick }) => tick);
      }, scenes);
      for (const [index, [place, target]] of scenes.entries()) {
        checkTime();
        await page.evaluate((tick) => window.cityTiles.seekReplay(tick), frames[index]);
        await settled(page);
        const metrics = await page.evaluate(() => {
          const city = window.cityTiles;
          const { station, time, eye } = city.raceState();
          return { ...city.stats(), station, time, ...eye, visibleRivals: city.visibleRivals(), coverage: city.coverage() };
        });
        const image = (await page.screenshot({ type: 'jpeg', quality: 91, timeout: 5000 })).toString('base64');
        if (name === 'desktop') pairs.set(place, image);
        else {
          const pair = await page.evaluate(async ({ left, right, desktop, phone }) => {
            const decode = async (jpeg) => {
              const img = new Image();
              img.src = 'data:image/jpeg;base64,' + jpeg;
              await img.decode();
              return img;
            };
            const canvas = document.createElement('canvas');
            canvas.width = desktop.width + phone.width;
            canvas.height = phone.height;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#151822';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            const [wide, tall] = await Promise.all([decode(left), decode(right)]);
            ctx.drawImage(wide, 0, (phone.height - desktop.height) / 2);
            ctx.drawImage(tall, desktop.width, 0);
            return canvas.toDataURL('image/jpeg', 0.94).split(',')[1];
          }, { left: pairs.get(place), right: image, desktop, phone });
          await writeFile(output + '/' + place + '-' + look + '.jpg', Buffer.from(pair, 'base64'));
        }
        shots.push({ place, target, tick: frames[index], look, viewport, quality, ...metrics });
      }
    }
  }
  checkTime();
  await page.setViewportSize(desktop);
  await open(query('day', 'medium'));
  await page.evaluate(() => window.cityTiles.manualReplay());
  for (const { place, tick } of shots.filter(({ look, quality }) => look === 'day' && quality === 'high')) {
    checkTime();
    await page.evaluate((tick) => window.cityTiles.seekReplay(tick), tick);
    await settled(page);
    const metrics = await page.evaluate(() => ({
      ...window.cityTiles.stats(), coverage: window.cityTiles.coverage(), visibleRivals: window.cityTiles.visibleRivals(),
    }));
    shots.push({ place, tick, look: 'day', viewport: desktop, quality: 'medium', ...metrics });
  }
  return shots;
}

async function vistas(page) {
  await page.addStyleTag({ content: 'header, #race-hud { display:none } footer { font-size:10px }' });
  await page.evaluate(() => {
    const city = window.cityTiles;
    city.manualReplay();
  });
  const strips = [];
  for (const [place, stations] of [['capucines-garnier', [342, 365, 388, 412, 437, 461, 478, 499]],
    ['auber-garnier', [779, 803, 830, 852, 874, 894, 914]]]) {
    const stops = await page.evaluate((targets) => {
      const city = window.cityTiles;
      city.seekReplay(0);
      const ticks = [];
      for (let t = 0; t < 60 * 65 && ticks.length < targets.length; t += 2) {
        const { station, player, karts } = city.raceState();
        if (karts[player].s > 0 && station >= targets[ticks.length]) ticks.push(t);
        city.advanceReplay(2, false);
      }
      if (ticks.length !== targets.length) throw new Error('Replay did not reach all Garnier stops');
      return ticks;
    }, stations);
    const frames = [];
    for (const tick of stops) {
      checkTime();
      await page.evaluate((tick) => window.cityTiles.seekReplay(tick), tick);
      await settled(page);
      const { time, station } = await page.evaluate(() => window.cityTiles.raceState());
      const data = (await page.screenshot({ type: 'jpeg', quality: 85, timeout: 5000 })).toString('base64');
      frames.push({ time, station, data });
    }
    const strip = await page.evaluate(async (frames) => {
      const canvas = document.createElement('canvas');
      canvas.width = 230 * frames.length;
      canvas.height = 520;
      const ctx = canvas.getContext('2d');
      for (const [i, { time, station, data }] of frames.entries()) {
        const img = new Image();
        img.src = 'data:image/jpeg;base64,' + data;
        await img.decode();
        ctx.drawImage(img, i * 230, 0, 230, 497);
        ctx.fillStyle = '#151822';
        ctx.fillRect(i * 230, 497, 230, 23);
        ctx.fillStyle = '#fff';
        ctx.font = '12px system-ui';
        ctx.fillText(time.toFixed(2) + ' s   ·   ' + Math.round(station) + ' m', i * 230 + 8, 513);
      }
      return canvas.toDataURL('image/jpeg', 0.94).split(',')[1];
    }, frames);
    const image = place + '-sequence.jpg';
    await writeFile(output + '/' + image, Buffer.from(strip, 'base64'));
    strips.push({ image, samples: frames.map(({ time, station }) => ({ time, station })) });
  }
  return strips;
}

function ffmpeg(args) {
  const encoder = spawn('rtk', ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', ...args],
    { stdio: ['pipe', 'ignore', 'inherit'] });
  const done = once(encoder, 'close').then(([code]) => {
    if (code !== 0) throw new Error('FFmpeg exited with ' + code);
  });
  return { encoder, done };
}

async function film(page) {
  const silent = output + '/film-' + filmLook + '-video.mp4';
  const pcm = output + '/film-' + filmLook + '-contacts.pcm';
  await page.evaluate((startTick) => {
    const city = window.cityTiles;
    city.manualReplay();
    city.seekReplay(startTick);
  }, (filmLook === 'night' ? 11 : 8) * 60);
  await settled(page);
  const begin = await page.evaluate(() => {
    const city = window.cityTiles;
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    window.reviewFrame = () => {
      const source = document.querySelector('canvas');
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      const hud = ['#race-lap', '#race-place', '#race-speed'].map((id) => document.querySelector(id).textContent).join('  ·  ');
      ctx.font = 'bold 13px system-ui';
      const width = ctx.measureText(hud).width + 16;
      ctx.fillStyle = '#141923';
      ctx.fillRect(629 - width, 9, width, 22);
      ctx.fillRect(9, 333, 246, 19);
      ctx.fillStyle = '#faf2e1';
      ctx.fillText(hud, 637 - width, 24);
      ctx.font = '10px system-ui';
      ctx.fillText('IGN BD TOPO® · Licence Ouverte 2.0 · Modified data', 15, 346);
      return canvas.toDataURL('image/jpeg', 0.87).split(',')[1];
    };
    const { time, station } = city.raceState();
    return { time, station };
  });
  const report = { look: filmLook, quality: 'low', from: begin.station, to: begin.station,
    triangles: 0, drawCalls: 0, streetMisses: 0, nearbyDrops: 0, contestedFrames: 0,
    maxCameraLift: 0, drouotFrames: 0 };
  async function* frames() {
    for (let i = 0; i < fps * seconds; i++) {
      checkTime();
      const frame = await page.evaluate(async (ticks) => {
        const city = window.cityTiles;
        city.advanceReplay(ticks);
        let view = city.coverage();
        for (let retry = 0; retry < 4 && (view.missing || !view.nearStreet || !view.aheadStreet); retry++) {
          await new Promise(requestAnimationFrame);
          city.advanceReplay(0);
          view = city.coverage();
        }
        const { player, karts, station, lift } = city.raceState();
        return { image: window.reviewFrame(), ...city.stats(), ...view, station, lift,
          contested: karts.some(({ s }, i) => i !== player && Math.abs(s - karts[player].s) <= 60) };
      }, i ? ticks : 0);
      report.to = frame.station;
      report.triangles = Math.max(report.triangles, frame.triangles);
      report.drawCalls = Math.max(report.drawCalls, frame.drawCalls);
      report.contestedFrames += Number(frame.contested);
      report.maxCameraLift = Math.max(report.maxCameraLift, frame.lift);
      report.drouotFrames += Number(frame.station >= 1538 && frame.station <= 1645);
      report.streetMisses += Number(frame.missing > 0 || !frame.nearStreet || !frame.aheadStreet);
      report.nearbyDrops += frame.droppedNearBuildings;
      yield Buffer.from(frame.image, 'base64');
    }
  }
  try {
    const { encoder, done } = ffmpeg(['-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', 'pipe:0',
      '-an', '-c:v', 'libx264', '-threads', '2', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', silent]);
    try {
      await Promise.all([pipeline(Readable.from(frames()), encoder.stdin), done]);
    } finally {
      if (encoder.exitCode === null && encoder.signalCode === null) encoder.kill();
    }
    checkTime();
    const audio = await page.evaluate(({ from, seconds }) => window.cityTiles.replayAudio(from, seconds), { from: begin.time, seconds });
    await writeFile(pcm, Buffer.from(audio.pcm, 'base64'));
    const mux = ffmpeg(['-i', silent, '-f', 's16le', '-ar', String(audio.rate), '-ac', '1', '-i', pcm,
      '-c:v', 'copy', '-c:a', 'aac', '-movflags', '+faststart', output + '/film-' + filmLook + '.mp4']);
    mux.encoder.stdin.end();
    await mux.done;
    return { ...report, maxCameraLift: Number(report.maxCameraLift.toFixed(2)), viewport: video, fps, seconds,
      contactCues: audio.cues, playerContactCues: audio.playerCueTimes.length };
  } finally {
    await Promise.all([rm(silent, { force: true }), rm(pcm, { force: true })]);
  }
}

await mkdir(output, { recursive: true });
await withPilot(async ({ page, open, renderer, chromium }) => {
  const report = mode === 'pictures' ? await pictures(page, open) : mode === 'vistas' ? await vistas(page) : await film(page);
  await writeFile(output + '/' + (filmLook ? 'film-' + filmLook : mode) + '.json',
    JSON.stringify({ seed, renderer, chromium, report }, null, 2) + '\n');
  const bad = mode === 'pictures' ? report.some((shot) => overBudget(shot) || shot.coverage.droppedNearBuildings ||
    shot.place === 'start-grid' && shot.visibleRivals.length !== 7) : mode === 'film' &&
    (overBudget(report) || report.streetMisses || report.nearbyDrops || !report.drouotFrames || report.contestedFrames < fps * seconds * 0.75);
  if (bad) {
    throw new Error('See the capture manifest for budget, coverage or pack proximity failures');
  }
}, mode === 'pictures' ? desktop : mode === 'vistas' ? phone : video, query(filmLook ?? 'day', mode === 'pictures' ? 'high' : 'low'));
