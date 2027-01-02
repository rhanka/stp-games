// Daytime races, choices and slides use an existing production build. Night lighting is local only.
// KART_ONLY=choice takes the start-screen stills (KART_LOCALE=en-CA for English).
// KART_ONLY=slide takes only the Cookout close-up. --studio, --scout and --film use the workshop.
import { execFile } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';
import { createServer, preview } from 'vite';
import { showKartChoice, startKartCarousel } from './kart-choices.mjs';

const out = 'tmp/kart-machines';
const work = 'tmp/.kart-machines-work';
const args = process.argv.slice(2);
const studioOnly = args.includes('--studio');
const scoutOnly = args.includes('--scout');
const filmOnly = args.includes('--film');
const baseline = args.find(arg => arg.startsWith('--baseline='))?.split('=')[1];
await mkdir(out, { recursive: true });
await mkdir(work, { recursive: true });

const names = [
  ['frelon', 'Bras-en-l’Air', 'Hands Up', 'croc', 'Air-filled sleeves'],
  ['bulldog', 'Haltère', 'Deadlift', 'bison', 'Barbell wing'],
  ['lame', 'Essorage', 'Spin Cycle', 'nox', 'Laundry drum'],
  ['comete', 'Flambée', 'Cookout', 'remi', 'Kettle barbecue'],
];

async function gameGzip(root) {
  const assets = await readdir(`${root}/assets`);
  const shares = await Promise.all(assets.filter(name => /^packs-.*\.json$/.test(name)).map(async name =>
    JSON.parse(await readFile(`${root}/assets/${name}`, 'utf8'))));
  const paths = new Set(shares.flatMap(share => share.games
    .filter(({ id }) => /^degringolade(?:[/,]|$)/.test(id)).flatMap(({ files }) => files.map(index => share.files[index][0])))
    .filter(path => path.endsWith('.js')));
  if (!paths.size) throw new Error(`No JavaScript in the kart packs in ${root}`);
  const bytes = await Promise.all([...paths].map(async path => gzipSync(await readFile(`${root}/${path}`)).length));
  return bytes.reduce((total, size) => total + size, 0);
}

const circuits = { frelon: 'paris', bulldog: 'col', lame: 'jungle', comete: 'plage' };
const screens = [
  { name: 'phone-upright', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'phone-flat', viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true },
  { name: 'desktop', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
];

const gameURL = (base, night = false) => {
  const address = new URL(base);
  if (night) address.searchParams.set('debug', 'kart-race-night');
  address.hash = '#/jeu/degringolade';
  return address.href;
};

async function select(page, values) {
  for (const [option, value] of Object.entries(values)) {
    const radio = page.locator(`form input[type="radio"][name="${option}"][value="${value}"]`);
    // Race settings are further down the page. Activate their native radios without scrolling.
    await radio.evaluate(input => input.click());
    if (!await radio.isChecked()) throw new Error(`Could not select ${option}=${value}`);
  }
}

async function openRace(page, base, kart, pilot, night, elapsed = 6_200) {
  await page.clock.install();
  await page.goto(gameURL(base, night));
  await select(page, { tours: '1', vitesse: 'normal', conduite: 'pouce' });
  await page.clock.runFor(450);
  await page.getByRole('button', { name: 'Jouer', exact: true }).click();
  await startKartCarousel(page, { circuit: circuits[kart], bolide: kart, pilote: pilot });
  await page.locator('.stage.stage-solid canvas').waitFor();
  await page.clock.runFor(elapsed);
  await page.locator('.play .status').filter({ hasText: 'Tour 1 sur 1' }).waitFor({ state: 'attached' });
}

async function captureRaces(browser, base, nightBase) {
  for (const [kart, , , pilot] of names) {
    for (const light of ['day', 'night']) {
      for (const { name, ...screen } of screens.filter(({ name }) => !process.env.KART_SCREEN || name === process.env.KART_SCREEN)) {
        const page = await browser.newPage({
          ...screen, locale: 'fr-CA', colorScheme: light === 'night' ? 'dark' : 'light', serviceWorkers: 'block',
        });
        let pageError;
        page.on('pageerror', error => { pageError ??= error; });
        try {
          await openRace(page, light === 'night' ? nightBase : base, kart, pilot, light === 'night');
          if (pageError) throw pageError;
          await page.screenshot({ path: `${out}/race-${kart}-${circuits[kart]}-${light}-${name}.png` });
        } catch (error) {
          throw pageError ?? error;
        } finally {
          await page.close();
        }
      }
    }
  }
}

async function captureChoices(browser, base) {
  const locale = process.env.KART_LOCALE ?? 'fr-CA';
  const lang = locale.startsWith('fr') ? 'fr' : 'en';
  for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }]) {
    for (const light of ['day', 'night']) {
      const page = await browser.newPage({
        viewport, locale, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
        colorScheme: light === 'night' ? 'dark' : 'light', reducedMotion: 'reduce', serviceWorkers: 'block',
      });
      let pageError;
      page.on('pageerror', error => { pageError ??= error; });
      try {
        await page.clock.install();
        await page.goto(gameURL(base));
        const play = page.getByRole('button', { name: lang === 'fr' ? 'Jouer' : 'Play', exact: true });
        await play.click();
        await page.locator('.kart-turntable').waitFor();
        for (const [id] of names) {
          const panel = await showKartChoice(page, 'vehicle', id);
          await page.clock.runFor(250);
          const choices = await panel.locator('.carousel__stage').boundingBox();
          const button = await panel.locator('.kart-confirm').boundingBox();
          if (!choices || !button || choices.y + choices.height > button.y || button.y + button.height > viewport.height) {
            throw new Error(`The selector and Play must fit at ${viewport.width}x${viewport.height}`);
          }
          if (pageError) throw pageError;
          await page.screenshot({ path: `${out}/choice-${lang}-${id}-${viewport.width}x${viewport.height}-${light}.png` });
        }
      } catch (error) {
        throw pageError ?? error;
      } finally {
        await page.close();
      }
    }
  }
}

async function captureSlide(browser, base) {
  const { viewport, isMobile, hasTouch } = screens[0];
  const page = await browser.newPage({
    viewport, isMobile, hasTouch, deviceScaleFactor: 2, locale: 'fr-CA', colorScheme: 'light', serviceWorkers: 'block',
  });
  let pageError;
  page.on('pageerror', error => { pageError ??= error; });
  try {
    await openRace(page, base, 'comete', 'remi', false, 5_730);
    await page.evaluate(() => document.activeElement?.blur());
    const charging = page.locator('.play .hint').filter({ hasText: 'Lâche Espace' });
    for (const side of ['ArrowLeft', 'ArrowRight', 'ArrowLeft']) {
      await page.keyboard.down('Space');
      await page.keyboard.down(side);
      await page.clock.runFor(160);
      await page.keyboard.up(side);
      for (let i = 0; i < 14; i++) {
        await page.clock.runFor(85);
        if (await charging.count()) {
          if (pageError) throw pageError;
          await page.screenshot({
            path: `${out}/race-comete-plage-slide-close.png`,
            clip: { x: 20, y: 274, width: viewport.width - 40, height: 330 },
          });
          return;
        }
      }
      await page.keyboard.up('Space');
      await page.clock.runFor(170);
    }
    throw new Error('Cookout did not charge a slide in the beach race');
  } catch (error) {
    throw pageError ?? error;
  } finally {
    await page.close();
  }
}

async function captureWorkshop(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, serviceWorkers: 'block' });
  page.setDefaultTimeout(30_000);
  page.on('pageerror', error => process.stderr.write(`${error.stack}\n`));
  page.on('console', message => {
    if (message.type() === 'error') process.stderr.write(`${message.text()}\n`);
  });
  await page.goto(new URL('/debug/kart-machines.html', base).href);
  await page.waitForFunction(() => window.kartMachines);
  const save = async (name, data) => writeFile(`${out}/${name}`, Buffer.from(data.split(',')[1], 'base64'));
  const raceStill = (time, start, group) => page.evaluate(({ time, start, group }) => {
    window.kartMachines.raceFrame(time, 1600, 900, start, group);
    return document.querySelector('.kart-workshop canvas').toDataURL();
  }, { time, start, group });

  if (scoutOnly) {
    for (const start of [16, 54, 90, 120, 180, 260]) {
      const data = await raceStill(1.93, start, 0);
      await writeFile(`${work}/scout-${start}.png`, Buffer.from(data.split(',')[1], 'base64'));
    }
  } else if (!filmOnly) {
    const report = await page.evaluate(() => window.kartMachines.measure());
    if (baseline) {
      const [gameBefore, gameAfter] = await Promise.all([gameGzip(baseline), gameGzip('dist')]);
      report.gzip = { gameBefore, gameAfter, gameGrowth: gameAfter - gameBefore };
    }
    await writeFile(`${out}/measurements.json`, `${JSON.stringify(report, null, 2)}\n`);

    for (const light of ['day', 'night']) {
      const data = await page.evaluate(({ names, light }) => {
        const art = document.querySelector('.kart-workshop canvas');
        const sheet = document.createElement('canvas');
        sheet.width = 1600;
        sheet.height = 667;
        const ctx = sheet.getContext('2d');
        const dark = light === 'night';
        const colors = dark ? ['#101721', '#e7edf2', '#a4b1c2', '#dbab76', '#364252'] : ['#f1eee6', '#1c2430', '#4e5966', '#9d4d2a', '#c1bcb0'];
        const [paper, ink, muted, accent, rules] = colors;
        const text = (value, x, y, size, color = ink, weight = 400) => {
          ctx.fillStyle = color;
          ctx.font = `${weight} ${size}px system-ui`;
          ctx.fillText(value, x, y);
        };
        const rule = (y) => {
          ctx.fillStyle = rules;
          ctx.fillRect(44, y, 1512, 1);
        };
        ctx.fillStyle = paper;
        ctx.fillRect(0, 0, 1600, 667);
        text('GOMME BRÛLÉE', 44, 40, 14, accent, 800);
        text('Kart machines', 42, 92, 52, ink, 720);
        ctx.textAlign = 'right';
        text(dark ? 'NIGHT LIGHT' : 'DAYLIGHT', 1556, 83, 17, accent, 760);
        ctx.textAlign = 'left';
        rule(115);
        text('REAR · 20 M FROM THE LENS', 44, 144, 14, muted, 760);
        text('THREE-QUARTER · REAR', 44, 350, 14, muted, 760);
        for (const [i, [id, fr, en, pilot, detail]] of names.entries()) {
          const x = 44 + i * 254;
          window.kartMachines.frame({ id, pilot, view: 'rear', light, width: 241, height: 148 });
          ctx.drawImage(art, x, 156);
          window.kartMachines.frame({ id, pilot, view: 'three-quarter', light, width: 241, height: 191 });
          ctx.drawImage(art, x, 363);
          text(fr, x, 587, 23, ink, 740);
          text(en, x, 611, 16, accent, 620);
          text(detail, x, 637, 14, muted);
        }
        rule(325);
        return sheet.toDataURL();
      }, { names, light });
      await save(`owner-${light}.png`, data);
    }

    const strips = await page.evaluate(names => {
      const choices = [
        [['rest', 0], ['speed', 0.34], ['slide 3', 0.31], ['hit', 0.23], ['podium', 0.53]],
        [['rest', 0], ['slide 3', 0.27], ['boost', 0.32], ['landing', 0.10], ['podium', 0.96]],
        [['rest', 0], ['slide 3', 0.30], ['boost', 0.142], ['hit', 0.14], ['podium', 0.64]],
        [['rest', 0], ['slide 3', 0.28], ['boost', 0.12], ['landing', 0.089], ['podium', 0.69]],
        [['rest', 0], ['slide 3', 0.31], ['jump', 0.29], ['landing', 0.17], ['podium', 1.18]],
        [['rest', 0], ['slide 3', 0.31], ['jump', 0.29], ['hit', 0.19], ['podium', 0.62]],
      ];
      const art = document.querySelector('.kart-workshop canvas');
      const sheet = document.createElement('canvas');
      sheet.width = 1600;
      sheet.height = 1500;
      const ctx = sheet.getContext('2d');
      ctx.fillStyle = '#101721';
      ctx.fillRect(0, 0, sheet.width, sheet.height);
      const label = (value, x, y, size, lit = true) => {
        ctx.fillStyle = lit ? '#edf1f5' : '#e7b37d';
        ctx.font = `650 ${size}px system-ui`;
        ctx.fillText(value, x, y);
      };
      label('GOMME BRÛLÉE', 44, 38, 14, false);
      label('Five moments per machine', 42, 84, 44);
      for (const [row, [id, fr, en, pilot]] of names.entries()) {
        const y = 120 + row * 226;
        ctx.fillStyle = '#394655';
        ctx.fillRect(44, y - 15, 1512, 1);
        label(`${fr} / ${en}`, 44, y + 12, 21);
        for (const [i, [action, time]] of choices[row].entries()) {
          const x = 44 + i * 306;
          window.kartMachines.frame({ id, pilot, action, time, light: 'night', width: 288, height: 155 });
          ctx.drawImage(art, x, y + 26);
          label(action.toUpperCase(), x, y + 203, 13, false);
        }
      }
      return sheet.toDataURL();
    }, names);
    await save('motions.png', strips);

    const outlines = await page.evaluate(names => {
      const pilots = ['nox', 'vesper', 'bison', 'moka', 'suie', 'remi', 'croc'];
      const art = document.querySelector('.kart-workshop canvas');
      const tile = document.createElement('canvas');
      tile.width = 60;
      tile.height = 50;
      const mask = tile.getContext('2d', { willReadFrequently: true });
      const sheet = document.createElement('canvas');
      sheet.width = 1600;
      sheet.height = 620;
      const ctx = sheet.getContext('2d');
      ctx.fillStyle = '#f3efe4';
      ctx.fillRect(0, 0, sheet.width, sheet.height);
      ctx.fillStyle = '#1c2430';
      ctx.font = '720 46px system-ui';
      ctx.fillText('Rear silhouettes at 40 px', 44, 76);
      ctx.font = '500 15px system-ui';
      ctx.fillText('One scale for every kart and pilot. The black profiles are shown at native size.', 47, 110);
      const start = 390, stride = 154;
      for (const [i, name] of pilots.entries()) {
        ctx.font = '700 15px system-ui';
        const text = name === 'remi' ? 'RÉMI' : name.toUpperCase();
        ctx.fillText(text, start + i * stride - ctx.measureText(text).width / 2, 153);
      }
      for (const [row, [id, fr, en]] of names.entries()) {
        const y = 164 + row * 69;
        ctx.fillStyle = '#cbc3b4';
        ctx.fillRect(44, y, 1512, 1);
        ctx.fillStyle = '#1c2430';
        ctx.font = '680 18px system-ui';
        ctx.fillText(fr, 47, y + 27);
        ctx.font = '440 14px system-ui';
        ctx.fillText(en, 47, y + 47);
        for (const [i, pilot] of pilots.entries()) {
          window.kartMachines.frame({ id, pilot, view: 'outline', width: 60, height: 50 });
          mask.drawImage(art, 0, 0);
          const frame = mask.getImageData(0, 0, 60, 50);
          const pixels = frame.data;
          for (let p = 0; p < pixels.length; p += 4) {
            const green = pixels[p + 1] - Math.max(pixels[p], pixels[p + 2]);
            pixels[p + 3] = green > 135 ? 0 : 255;
            pixels[p] = pixels[p + 1] = pixels[p + 2] = 0;
          }
          mask.putImageData(frame, 0, 0);
          ctx.drawImage(tile, start + i * stride - 30, y + 7);
        }
      }
      return sheet.toDataURL();
    }, names);
    await save('outlines-40px.png', outlines);
  }

  if (!scoutOnly && !studioOnly) {
    const film = await page.evaluate(async () => {
      const art = document.querySelector('.kart-workshop canvas');
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      const ctx = canvas.getContext('2d');
      const duration = 17, fps = 24;
      function frame(clock) {
        const group = clock >= 12.6 ? 2 : clock >= 6.3 ? 1 : 0;
        const time = clock - [0, 6.3, 11.1][group];
        window.kartMachines.raceFrame(time, 1280, 720, [53, 172, 190][group], group);
        ctx.drawImage(art, 0, 0);
        if (clock - [0, 6.3, 12.6][group] < 1.2) {
          ctx.fillStyle = '#101721df';
          ctx.fillRect(26, 25, 260, 56);
          ctx.fillStyle = '#f4eadd';
          ctx.font = '700 18px system-ui';
          ctx.fillText(['Gomme brûlée · Paris', 'Essorage / Spin Cycle', 'Flambée / Cookout'][group], 40, 51);
          ctx.fillStyle = '#e5bc8d';
          ctx.font = '600 12px system-ui';
          ctx.fillText(['175 KM/H', 'SPARE A', 'SPARE B'][group], 40, 69);
        }
      }

      const config = { codec: 'vp8', width: canvas.width, height: canvas.height, bitrate: 3_200_000, framerate: fps, latencyMode: 'realtime' };
      const supported = typeof VideoEncoder !== 'undefined' && (await VideoEncoder.isConfigSupported(config)).supported;
      if (!supported) {
        const strip = document.createElement('canvas');
        strip.width = 1600;
        strip.height = 600;
        const tiles = strip.getContext('2d');
        for (const [i, at] of [0.6, 2.45, 4.60, 6.8, 9.85, 11.0, 13.3, 15.65].entries()) {
          frame(at);
          tiles.drawImage(canvas, i % 4 * 400, Math.floor(i / 4) * 300 + 37, 400, 225);
        }
        return { strip: strip.toDataURL() };
      }

      // Use deterministic simulation time even on a software renderer. Chromium encodes the frames in
      // VP8, then an IVF header gives the muxer the timestamps without re-encoding the picture.
      const packets = [];
      let failure;
      const encoder = new VideoEncoder({
        error: error => { failure = error; },
        output: chunk => {
          const packet = new Uint8Array(12 + chunk.byteLength);
          const fields = new DataView(packet.buffer);
          fields.setUint32(0, chunk.byteLength, true);
          fields.setBigUint64(4, BigInt(Math.round(chunk.timestamp * fps / 1_000_000)), true);
          chunk.copyTo(packet.subarray(12));
          packets.push(packet);
        },
      });
      encoder.configure(config);
      for (let i = 0; i < duration * fps; i++) {
        if (failure) throw failure;
        frame(i / fps);
        const videoFrame = new VideoFrame(canvas, { timestamp: Math.round(i * 1_000_000 / fps) });
        encoder.encode(videoFrame, { keyFrame: i % 48 === 0 || i === 152 || i === 303 });
        videoFrame.close();
        if (encoder.encodeQueueSize > 4) await encoder.flush();
      }
      await encoder.flush();
      encoder.close();
      if (packets.length !== duration * fps) throw new Error(`Chromium encoded ${packets.length} frames`);
      const header = new Uint8Array(32);
      header.set(new TextEncoder().encode('DKIF'));
      header.set(new TextEncoder().encode('VP80'), 8);
      const fields = new DataView(header.buffer);
      fields.setUint16(6, header.length, true);
      fields.setUint16(12, canvas.width, true);
      fields.setUint16(14, canvas.height, true);
      fields.setUint32(16, fps, true);
      fields.setUint32(20, 1, true);
      fields.setUint32(24, packets.length, true);
      return new Promise((resolve, reject) => {
        const file = new FileReader();
        file.onerror = () => reject(file.error);
        file.onload = () => resolve({ ivf: file.result });
        file.readAsDataURL(new Blob([header, ...packets]));
      });
    });
    if (film.ivf) {
      const path = `${work}/race.ivf`;
      await writeFile(path, Buffer.from(film.ivf.split(',')[1], 'base64'));
      await promisify(execFile)('ffmpeg', ['-v', 'error', '-y', '-i', path, '-c:v', 'copy', `${out}/race.webm`]);
    } else {
      await save('race-film-frames.png', film.strip);
      process.stderr.write('The browser has no VP8 encoder. Saved the race frame strip.\n');
    }
  }
}

const only = process.env.KART_ONLY;
const useWorkshop = only !== 'choice' && only !== 'slide' && (studioOnly || scoutOnly || filmOnly);
const server = useWorkshop
  ? await createServer({ configFile: 'debug/vite.config.mjs', configLoader: 'native' })
  : await preview({ configFile: false, preview: { host: '127.0.0.1', port: 0 } });
let browser;
try {
  if ('listen' in server) await server.listen(0);
  browser = await chromium.launch({
    executablePath: process.env.KART_CHROMIUM,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
  });
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  if (only === 'choice') await captureChoices(browser, base);
  else if (only === 'slide') await captureSlide(browser, base);
  else if (useWorkshop) await captureWorkshop(browser, base);
  else {
    if (baseline) {
      const [gameBefore, gameAfter] = await Promise.all([gameGzip(baseline), gameGzip('dist')]);
      await writeFile(`${out}/race-gzip.json`, `${JSON.stringify({ gameBefore, gameAfter, gameGrowth: gameAfter - gameBefore }, null, 2)}\n`);
    }
    const night = await createServer({ mode: 'paris-review', configLoader: 'runner', cacheDir: work + '/night',
      server: { host: '127.0.0.1' } });
    try {
      await night.listen();
      await captureRaces(browser, base, night.resolvedUrls.local[0]);
    } finally {
      await night.close();
    }
    await captureSlide(browser, base);
  }
} finally {
  try {
    await browser?.close();
  } finally {
    await server.close();
  }
}
