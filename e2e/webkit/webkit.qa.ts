// A look at the site in WebKit on Linux, at the sizes of an iPhone and of an iPad: playwright.webkit.config.ts. It is not Safari on a true iPhone.
// The other tests drive the finger through the DevTools of Chromium: here a tap is a touch, and a slide is one of the mouse.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join } from 'node:path';
import { test as base, expect, type Page } from '@playwright/test';
import { AGES } from '../../src/core/ages';
import { securityHeaders } from '../../src/pwa/headers';
import { ids } from '../catalogue';
import { settled } from '../driver';
import { hear, listen } from '../ear';
import { changedPixels, decodePng, drawnShare } from '../pixels';

const OUT = 'e2e-output/webkit';
const root = join(import.meta.dirname, '../..');

/** What the browser itself can do, without a line of the site: it tells a lack of the runner from a fault of ours. */
interface Able { webgl2: string | null; drawn: string; frames: number; worker: boolean; secure: boolean; sound: string; agent: string }

/** WebKit says it of every page that gets its files ahead: true of ours by design, and no fault. */
const AHEAD = /^The resource \S+ was preloaded using link preload but not used within a few seconds from the window's load event\. Please make sure it wasn't preloaded for nothing\.$/;
/** Playwright hides the caret with a style of its own for each picture, which our rules for the content refuse in WebKit. At any other time this message is ours. */
const OF_A_PICTURE = "Refused to apply a stylesheet because its hash, its nonce, or 'unsafe-inline' does not appear in the style-src directive of the Content Security Policy.";

const test = base.extend<{ said: (text: string) => void; name: string; errors: string[] }>({
  name: async ({}, use, info) => use(`${info.project.name}-${info.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`),
  said: async ({}, use, info) => {
    mkdirSync(OUT, { recursive: true });
    await use((text) => {
      const line = `${info.project.name}, ${info.title}: ${text}`;
      console.log(`  ${line}`);
      appendFileSync(join(OUT, `${info.project.name}.txt`), `${line}\n`);
      if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `- ${line}\n`);
    });
  },
  errors: [async ({ page, said }, use) => {
    const errors: string[] = [];
    let [taking, ahead, refused] = [0, 0, 0];
    const take = page.screenshot.bind(page);
    page.screenshot = async (options) => {
      taking++;
      try { return await take(options); } finally { setTimeout(() => { taking--; }, 200); }
    };
    page.on('console', (message) => {
      if (AHEAD.test(message.text())) ahead++;
      else if (taking > 0 && message.text() === OF_A_PICTURE) refused++;
      else if (['error', 'warning'].includes(message.type())) errors.push(`console ${message.type()}: ${message.text()} (${message.location().url})`);
    });
    page.on('pageerror', (error) => errors.push(`error: ${error.stack ?? error.message}`));
    page.on('crash', () => errors.push('the page crashed'));
    page.on('requestfailed', (request) => errors.push(`request: ${request.url()} ${request.failure()?.errorText}`));
    await use(errors);
    said(`left out: ${ahead} files got ahead, ${refused} styles of the pictures of Playwright`);
    for (const error of new Set(errors)) said(`CONSOLE ${error}`);
    // Without a connection, or while the server changes its site, the failed requests are expected.
    expect.soft(errors.filter((error) => /^(console error|error|the page)/.test(error) && !/Failed to load resource|network connection was lost|Could not connect/i.test(error)), 'errors of the console').toEqual([]);
  }, { auto: true }],
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const picture = (page: Page, name: string) => page.screenshot({ path: join(OUT, `${name}.png`) });
const go = (page: Page, hash: string) => page.evaluate((next) => { location.hash = next; }, hash);

async function firstPage(page: Page, address = './') {
  await page.goto(address);
  await expect(page.locator('a.card').first()).toBeVisible();
  await expect(page.locator('.g-row[aria-busy]')).toHaveCount(0);
}

const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** To call before the page is opened: the view of a game, as the player's last choice. */
const prefer = (page: Page, id: string, view: '2D' | '3D') => page.addInitScript(([game, value]) => {
  if (!localStorage.getItem('stp-games.view')) localStorage.setItem('stp-games.view', JSON.stringify({ version: 1, views: { [game]: value } }));
}, [id, view.toLowerCase()]);

/** Opens the page of a game and starts it, by the button of this name. */
async function start(page: Page, id: string, name = 'Jouer') {
  await go(page, `#/jeu/${id}`);
  await expect(button(page, name)).toBeVisible();
  await settled(page);
  await button(page, name).tap();
  await expect(button(page, 'Pause')).toBeVisible();
}

const stage = async (page: Page) => (await page.locator('.stage .board').first().boundingBox())!;
const POINTS = [[0.5, 0.5], [0.2, 0.3], [0.8, 0.3], [0.35, 0.65], [0.65, 0.65], [0.5, 0.25]] as const;

/** Some touches, some slides, the buttons of a story: what someone who does not know the game does. */
async function playSome(page: Page, seconds: number) {
  const end = Date.now() + seconds * 1000;
  for (let turn = 0; Date.now() < end; turn++) {
    const choices = page.locator('.n-panel button:visible');
    const count = await choices.count();
    if (count > 0) await choices.nth(turn % count).tap({ timeout: 2000 }).catch(() => {});
    else {
      const box = await stage(page);
      const [x, y] = POINTS[turn % POINTS.length];
      const at = [box.x + box.width * x, box.y + box.height * y] as const;
      if (turn % 3 < 2) await page.touchscreen.tap(...at);
      else {
        await page.mouse.move(...at);
        await page.mouse.down();
        await page.mouse.move(at[0] + 60, at[1], { steps: 4 });
        await page.mouse.up();
      }
    }
    await page.waitForTimeout(300);
  }
}

const kept = (page: Page, id: string) => page.evaluate((game) => {
  const entry = localStorage.getItem('stp-games.saved');
  return (entry ? JSON.parse(entry).games?.[game]?.round?.position ?? null : null) as string | null;
}, id);

/** Plays until the round is kept, then goes back to the first page. */
async function leaveRound(page: Page, id: string): Promise<string> {
  for (let i = 0; i < 12 && !(await kept(page, id)); i++) await playSome(page, 2);
  await page.waitForTimeout(2500);
  await go(page, '#/');
  await expect(page.locator('a.card').first()).toBeVisible();
  const position = await kept(page, id);
  expect(position, 'the round is kept').toBeTruthy();
  return position!;
}

test('what the browser can do', async ({ page, said, name }) => {
  await firstPage(page);
  await picture(page, name);
  // A touch first: a sound needs it.
  await page.evaluate(() => {
    addEventListener('pointerup', () => {
      const context = new AudioContext();
      const tone = context.createOscillator();
      tone.connect(context.destination);
      tone.start();
      void context.resume();
      setTimeout(() => { document.documentElement.dataset.sound = `${context.state}, clock at ${context.currentTime.toFixed(2)} s after 2 s`; void context.close(); }, 2000);
    }, { once: true, capture: true });
  });
  await page.touchscreen.tap(5, 5);
  const able = await page.evaluate(async (): Promise<Able> => {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    let drawn = 'nothing: no WebGL2';
    let webgl2: string | null = null;
    if (gl) {
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      webgl2 = `${gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)}; ${gl.getSupportedExtensions()!.length} extensions; textures of ${gl.getParameter(gl.MAX_TEXTURE_SIZE)}`;
      const shader = (type: number, text: string) => { const one = gl.createShader(type)!; gl.shaderSource(one, text); gl.compileShader(one); return one; };
      const program = gl.createProgram()!;
      gl.attachShader(program, shader(gl.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0, 1); }'));
      gl.attachShader(program, shader(gl.FRAGMENT_SHADER, '#version 300 es\nprecision mediump float; out vec4 c; void main() { c = vec4(1, 0.5, 0, 1); }'));
      gl.linkProgram(program);
      gl.useProgram(program);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const pixel = new Uint8Array(4);
      gl.readPixels(9, 9, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      drawn = `a triangle gives ${pixel.join(' ')}, error ${gl.getError()}`;
    }
    let frames = 0;
    const from = performance.now();
    await new Promise<void>((resolve) => {
      const step = () => { frames++; if (performance.now() - from < 2000) requestAnimationFrame(step); else resolve(); };
      requestAnimationFrame(step);
    });
    await new Promise((resolve) => setTimeout(resolve, 500));
    return { webgl2, drawn, frames: Math.round(frames / 2), worker: 'serviceWorker' in navigator, secure: isSecureContext, sound: document.documentElement.dataset.sound ?? 'no answer', agent: navigator.userAgent };
  });
  for (const [key, value] of Object.entries(able)) said(`${key}: ${value}`);
  expect.soft(able.webgl2, 'WebGL2 in the browser of the runner, without the site').not.toBeNull();
});

test('the first page', async ({ page, said, name }) => {
  const from = Date.now();
  await firstPage(page);
  said(`shelves complete after ${Date.now() - from} ms`);
  await expect.soft(page.locator('.cover .cover-drawn').first(), 'the pictures of the boxes').toBeVisible();
  await page.waitForTimeout(3000);
  await picture(page, name);
  expect.soft(await wide(page), 'pixels wider than the screen').toBeLessThanOrEqual(0);
  await page.screenshot({ path: join(OUT, `${name}-whole.png`), fullPage: true });
  const cards = page.locator('a.card');
  said(`${await cards.count()} boxes, ${await page.locator('.cover .cover-drawn').count()} pictures drawn`);
});

test('the four ages', async ({ page, said, name }) => {
  await firstPage(page);
  const choices = page.locator('.g-age label');
  await expect(choices).toHaveCount(AGES.length + 1); // the first one is « Tous »
  for (const [i, age] of AGES.entries()) {
    const radio = choices.nth(i + 1).locator('input');
    await settled(page);
    await choices.nth(i + 1).tap();
    await expect.soft(radio, age).toBeChecked();
    await page.waitForTimeout(1500);
    await picture(page, `${name}-${age}`);
    const titles = await page.locator('.shelf').first().locator('a.card h3').allTextContents();
    said(`${age}: first shelf ${titles.slice(0, 4).join(', ')}`);
    expect.soft(titles.length, age).toBeGreaterThan(0);
    expect.soft(await wide(page), `${age}: pixels wider than the screen`).toBeLessThanOrEqual(0);
  }
});

const GAMES: readonly [id: string, view: '2D' | '3D' | null][] = [
  ['petit-saut', '3D'], ['petit-saut', '2D'], ['course', '3D'], ['course', '2D'], ['flipper', '3D'], ['flipper', '2D'], ['echecs', '3D'], ['echecs', '2D'], ['bac-endormi', null],
];
for (const [id, view] of GAMES) {
  test(`${id}${view ? ` in ${view}` : ''}`, async ({ page, said, name }) => {
    if (view) await prefer(page, id, view);
    await page.goto(`./#/jeu/${id}`);
    await expect(button(page, 'Jouer')).toBeVisible();
    await page.waitForTimeout(1000);
    await picture(page, `${name}-page`);
    const from = Date.now();
    await start(page, id);
    said(`started after ${Date.now() - from} ms`);
    await page.waitForTimeout(2000);
    await picture(page, `${name}-start`);
    const clip = async () => decodePng(await page.screenshot({ clip: await stage(page) }));
    const before = await clip();
    const frames = page.evaluate(() => new Promise<number>((resolve) => {
      let count = 0;
      const start = performance.now();
      const step = () => { count++; if (performance.now() - start < 3000) requestAnimationFrame(step); else resolve(count / 3); };
      requestAnimationFrame(step);
    }));
    await playSome(page, 6);
    said(`${(await frames).toFixed(0)} frames a second, without a graphics card`);
    const after = await clip();
    await picture(page, `${name}-played`);
    said(`${(drawnShare(before) * 100).toFixed(0)} % drawn, ${changedPixels(before, after)} pixels changed by the play`);
    // The other games have this choice in their settings.
    if (['flipper', 'echecs'].includes(id)) expect.soft(await page.locator(`.view-switch, .view-controls`).count(), 'the buttons of the view').toBeGreaterThan(0);
    expect.soft(await page.getByText('WebGL2 n’est pas disponible').count(), 'the game says that WebGL2 is missing').toBe(0);
    expect.soft(drawnShare(before), 'the share of the box that is drawn').toBeGreaterThan(0.05);
    expect.soft(changedPixels(before, after), 'the play changes the picture').toBeGreaterThan(50);
    expect.soft(await wide(page), 'pixels wider than the screen').toBeLessThanOrEqual(0);
    // An end of round has no pause.
    if (await button(page, 'Pause').isVisible()) {
      await button(page, 'Pause').tap();
      await expect.soft(page.getByRole('dialog', { name: 'Pause' }).or(page.locator('.end')).first(), 'Pause answers').toBeVisible();
      await page.waitForTimeout(700);
      await picture(page, `${name}-pause`);
    }
  });
}

/** Every game, once and in the view that it opens with: `--grep @every`. Pictures of the red ones only, by playwright.webkit.config.ts. */
test.describe('every game', { tag: '@every' }, () => {
  for (const id of ids) {
    test(`opens ${id}`, async ({ page, said }) => {
      await page.goto(`./#/jeu/${id}`);
      await start(page, id);
      await page.waitForTimeout(1500);
      const drawn = drawnShare(decodePng(await page.screenshot({ clip: await stage(page) })));
      said(`${(drawn * 100).toFixed(0)} % drawn`);
      expect.soft(await page.getByText('WebGL2 n’est pas disponible').count(), 'the game says that WebGL2 is missing').toBe(0);
      expect.soft(drawn, 'the share of the box that is drawn').toBeGreaterThan(0.05);
      await playSome(page, 3);
      expect.soft(await wide(page), 'pixels wider than the screen').toBeLessThanOrEqual(0);
      await expect.soft(button(page, 'Pause').or(page.locator('.end')).first(), 'the round goes on, or has ended').toBeVisible();
    });
  }
});

test('sound after a touch', async ({ page, said, name }) => {
  await listen(page);
  await page.addInitScript(() => localStorage.setItem('stp-games.sound', JSON.stringify({ version: 1, muted: false, music: true, effects: true })));
  await prefer(page, 'echecs', '2D');
  await firstPage(page);
  expect.soft(await page.evaluate(() => window.ear.contexts.length), 'a sound before any touch').toBe(0);
  await start(page, 'echecs');
  let best = { level: -120, peak: 0, states: [] as string[] };
  for (let i = 0; i < 20 && best.level < -50; i++) best = await hear(page, 1);
  said(`${best.level.toFixed(1)} dB, peak ${best.peak.toFixed(2)}, contexts ${best.states.join(', ') || 'none'}`);
  await picture(page, name);
  expect.soft(best.states, 'the sound runs').toEqual(['running']);
  expect(best.level, 'the music').toBeGreaterThan(-50);
  await button(page, 'Pause').tap();
  await expect(page.getByRole('dialog', { name: 'Pause' })).toBeVisible();
  await page.waitForTimeout(500);
  expect((await hear(page, 1.5)).level, 'silence during a pause').toBeLessThan(-100);
});

test('a round left and taken up again', async ({ page, said, name }) => {
  await prefer(page, 'moulin', '2D');
  await firstPage(page);
  await start(page, 'moulin');
  const position = await leaveRound(page, 'moulin');
  said(`kept: ${position}`);
  await page.reload();
  await expect(page.locator('a.card').first()).toBeVisible();
  await start(page, 'moulin', 'Reprendre');
  await page.waitForTimeout(1500);
  await picture(page, name);
  expect((await kept(page, 'moulin'))?.startsWith(position), 'the same place').toBe(true);
});

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2',
};
/** A site that can change its version, or be cut: `site.folder` null. The emulated loss of the connection of a browser is not trusted here. */
const served = test.extend<{ site: { folder: string | null; address: string; asked: string[] } }>({
  site: async ({}, use) => {
    const site = { folder: null as string | null, address: '', asked: [] as string[] };
    const server: Server = createServer((request, response) => {
      if (!site.folder) return void request.socket.destroy();
      const { pathname } = new URL(request.url!, 'http://site');
      site.asked.push(pathname);
      const file = join(site.folder, pathname.endsWith('/') ? `${pathname}index.html` : pathname);
      if (!file.startsWith(site.folder) || !existsSync(file)) return void response.writeHead(404).end();
      response.writeHead(200, {
        ...securityHeaders, 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
        'Cache-Control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      }).end(readFileSync(file));
    });
    await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve); });
    site.address = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
    await use(site);
    server.closeAllConnections();
    server.close();
  },
});

/** Waits until the worker answers for the page, with every small game kept. */
async function keepAll(page: Page) {
  await expect.poll(() => page.evaluate(() => 'serviceWorker' in navigator && navigator.serviceWorker.controller !== null), { message: 'the worker answers for the page', timeout: 90_000 }).toBe(true);
  await page.waitForTimeout(3000);
}
const versionOf = (page: Page) => page.evaluate(() => document.querySelector<HTMLMetaElement>('meta[name="version"]')?.content ?? null).catch(() => null);

served.describe('without a worker', () => {
  served.use({ serviceWorkers: 'block' });
  // Some scripts are asked for again in every browser, with no-cache: a server that knows them answers 304, without a byte. This one does not.
  served('no font is asked for twice', async ({ page, site, said }) => {
    site.folder = join(root, 'dist');
    await firstPage(page, site.address);
    await page.waitForTimeout(5000);
    const again = [...new Set(site.asked.filter((path, i) => site.asked.indexOf(path) !== i))];
    said(`${site.asked.length} requests, asked for again: ${again.join(', ') || 'none'}`);
    expect.soft(again.filter((path) => path.endsWith('.woff2')), 'fonts asked for again').toEqual([]);
  });
});

served('without a connection', async ({ page, site, said, name }) => {
  site.folder = join(root, 'dist');
  await firstPage(page, site.address);
  await keepAll(page);
  site.folder = null;
  await page.reload();
  await expect(page.locator('a.card').first(), 'the first page without a connection').toBeVisible();
  await page.waitForTimeout(1500);
  await picture(page, `${name}-first`);
  for (const id of ['serpent', 'echecs', 'bac-endormi']) {
    const from = Date.now();
    const started = await start(page, id).then(() => true, (error: Error) => { said(`${id}: ${error.message.split('\n')[0]}`); return false; });
    said(`${id} ${started ? 'starts' : 'DOES NOT START'} without a connection, ${Date.now() - from} ms`);
    await page.waitForTimeout(1500);
    await picture(page, `${name}-${id}`);
    expect.soft(started, id).toBe(true);
    await go(page, '#/');
    await expect(page.locator('a.card').first()).toBeVisible();
  }
});

served('the update from the version before', async ({ page, site, said, name }) => {
  const [before, now] = [process.env.BEFORE ?? join(root, 'before'), join(root, 'dist')];
  site.folder = before;
  await firstPage(page, site.address);
  await keepAll(page);
  const old = await versionOf(page);
  await start(page, 'moulin');
  const position = await leaveRound(page, 'moulin');
  const wanted = /<meta name="version" content="([^"]*)"/.exec(readFileSync(join(now, 'index.html'), 'utf8'))?.[1];
  said(`from ${old} to ${wanted}`);
  expect(wanted, 'two versions to compare').not.toBe(old);
  site.folder = now;
  const from = Date.now();
  let version = old;
  for (let i = 0; i < 40 && version !== wanted; i++) {
    if (i % 8 === 0) await page.reload().catch(() => {});
    await page.waitForTimeout(1500);
    version = await versionOf(page);
  }
  said(version === wanted ? `the new version after ${Math.round((Date.now() - from) / 1000)} s` : `still ${version} after a minute`);
  await picture(page, name);
  expect(version, 'the version on the page').toBe(wanted);
  await expect(page.locator('a.card').first()).toBeVisible();
  expect(await kept(page, 'moulin'), 'the round kept by the version before').toBe(position);
  await start(page, 'moulin', 'Reprendre');
  await page.waitForTimeout(1500);
  await picture(page, `${name}-round`);
});
