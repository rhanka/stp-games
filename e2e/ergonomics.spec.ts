// Checks what every game really draws, in several states, with the fonts of the browser. See docs/ERGONOMICS.md.
import type { Page } from '@playwright/test';
import { boardShrink, type Size } from '../src/ergo/page';
import { isNew, type Observation, summarise } from '../src/ergo/summary';
import { KNOWN, played, type View } from './catalogue';
import { FILM } from './cost';
import { Driver, frameReport, settled, within } from './driver';
import { type Attached, ATTACHMENT, titleOf } from './ergonomics-reporter';
import { expect, test } from './fixtures';
import { drafts, fullRounds, phone, roundOf } from './games';
import { decodePng, drawnShare } from './pixels';

/** Set it to true once the known list is complete: a new defect, or a state that could not be checked, then fails the build. */
const BLOCKING = false;

/** Right after each key, the cursor lies over what the key has just changed: a chosen tile, its badge. */
const KEYS = ['ArrowRight', 'Enter', 'ArrowDown', 'Enter', 'ArrowLeft', 'Space', 'ArrowUp', 'KeyX', 'ArrowRight', 'Enter'];
const INPUTS = 8;
const SECONDS_TO_END = 15;
const SECONDS_FOR_OPTIONS = 25;

// Reduced motion draws the end state of the animations: a tile halfway behind a panel is not a defect.
test.use({ ...phone, contextOptions: { reducedMotion: 'reduce' } });

for (const { width, height } of [{ width: 640, height: 360 }, { width: 568, height: 320 }]) {
  test(`the racing garage keeps model credits reachable without covering the choices at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('./#/jeu/quai-sillage');
    await page.getByRole('button', { name: 'Jouer', exact: true }).tap();
    const credits = page.locator('details.wake-credits');
    const summary = credits.locator('summary');
    const confirm = page.locator('[data-round-confirm]');
    await expect(summary).toBeVisible();
    await expect(credits).toHaveJSProperty('open', false);
    expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const car = page.locator('.wake-car-name h2');
    const name = await car.innerText();
    await summary.press('ArrowRight');
    await expect(car).toHaveText(name);
    await summary.press('Enter');
    await expect(credits).toHaveJSProperty('open', true);
    const list = await credits.locator('.wake-credit-list').evaluate(element => {
      const { top, left, right, bottom } = element.getBoundingClientRect();
      return { top, left, right, bottom, whole: element.scrollHeight <= element.clientHeight || getComputedStyle(element).overflowY === 'auto',
        linkHeight: element.querySelector('a')!.getBoundingClientRect().height };
    });
    expect(list.whole).toBe(true);
    expect(list.linkHeight).toBeGreaterThanOrEqual(44);
    expect(list.top).toBeGreaterThanOrEqual(0);
    expect(list.left).toBeGreaterThanOrEqual(0);
    expect(list.right).toBeLessThanOrEqual(width);
    const start = (await confirm.boundingBox())!;
    expect(list.bottom).toBeLessThanOrEqual(start.y);
    expect(start.y + start.height).toBeLessThanOrEqual(height);
    await summary.press('Space');
    await expect(credits).toHaveJSProperty('open', false);
  });
}

test('flipper table chooser keeps its controls in reach on phones and wide screens', async ({ page }) => {
  test.skip(!played.ergonomics.some(({ id }) => id === 'flipper'), 'Flipper is checked in another job.');
  await page.addInitScript(() => {
    localStorage.setItem('stp-games.view', JSON.stringify({ version: 1, views: { flipper: '2d' } }));
    localStorage.setItem('stp-games.results', JSON.stringify({
      version: 2, results: { flipper: { 'vingt-mille-lieues/': { best: 12500, won: true, stars: 2 } } },
    }));
  });
  await page.setViewportSize({ width: 412, height: 860 });
  await page.goto('./#/jeu/flipper');
  await settled(page);
  await page.getByRole('button', { name: 'Jouer', exact: true }).tap();
  const track = page.locator('.flipper-carousel .carousel__track');
  const dots = page.locator('.flipper-carousel .carousel__dots button');
  const title = page.locator('.flipper-selection-foot h2');
  await expect(title).toHaveText('L’Île au trésor');
  const tableCount = await track.locator(':scope > *').count();
  await expect(page.locator('.flipper-preview')).toHaveCount(0);
  await expect(page.locator('.flipper-flat-picture img').first()).toBeVisible();
  await track.press('ArrowRight');
  await expect(title).toHaveText('Vingt mille lieues sous les mers');
  await expect(page.locator('.flipper-result')).toContainText(/12\s500/);
  await expect(page.getByRole('img', { name: '2 étoiles sur 3' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('stp-games.view')!).views['flipper/table'] ?? null)).toBeNull();

  for (const { width, height } of [320, 360, 390, 412, 568, 1280].map(width => ({ width, height: width === 568 ? 320 : 800 }))) {
    await page.setViewportSize({ width, height });
    const buttons = await page.locator('.flipper-selection button').evaluateAll(elements => elements.map(element => {
      const { left, top, right, bottom, width, height } = element.getBoundingClientRect();
      return { left, top, right, bottom, width, height, dot: !!element.closest('.carousel__dots') };
    }));
    // Back, both arrows and start must stay on screen even if the dots overflow.
    expect(buttons.filter(({ dot }) => !dot)).toHaveLength(4);
    expect(buttons.filter(({ dot }) => dot)).toHaveLength(tableCount);
    for (const button of buttons) {
      expect(button.width).toBeGreaterThanOrEqual(44);
      expect(button.height).toBeGreaterThanOrEqual(44);
      if (button.dot) continue;
      expect(button.left).toBeGreaterThanOrEqual(0);
      expect(button.top).toBeGreaterThanOrEqual(0);
      expect(button.right).toBeLessThanOrEqual(width);
      expect(button.bottom).toBeLessThanOrEqual(height);
    }
  }

  await page.setViewportSize({ width: 320, height: 640 });
  const dotArea = (await page.locator('.flipper-carousel .carousel__dots').boundingBox())!;
  const columns = Math.max(1, Math.floor(dotArea.width / 44));
  const rowCount = Math.ceil(tableCount / columns);
  const rowSize = Math.ceil(tableCount / rowCount);
  const rows = await dots.evaluateAll(elements => {
    const counts = new Map<number, number>();
    for (const element of elements) {
      const top = element.getBoundingClientRect().top;
      counts.set(top, (counts.get(top) ?? 0) + 1);
    }
    return [...counts.values()];
  });
  expect(rows).toEqual(Array.from({ length: rowCount }, (_, row) => Math.min(rowSize, tableCount - row * rowSize)));
  for (const dot of await dots.all()) {
    await dot.tap();
    await expect(dot).toHaveAttribute('aria-current', 'true');
  }
  await track.press('Home');
  await expect(dots.first()).toHaveAttribute('aria-current', 'true');
  await page.setViewportSize({ width: 1280, height: 800 });

  const next = page.getByRole('button', { name: 'Suivante' });
  const last = (await dots.last().getAttribute('aria-label'))!.replace(/, \d+ sur \d+$/, '');
  await track.press('End');
  await track.press('ArrowLeft');
  await next.press('Enter');
  await expect(title).toHaveText(last);
  await expect(next).toBeDisabled();
  await expect(next).toBeFocused();
  const back = page.getByRole('button', { name: 'Retour', exact: true });
  const confirm = page.locator('[data-round-confirm="table"]');
  await confirm.press('Tab');
  await expect(back).toBeFocused();
  await back.press('Shift+Tab');
  await expect(confirm).toBeFocused();
  await confirm.press('Escape');
  const play = page.getByRole('button', { name: 'Jouer', exact: true });
  await expect(play).toBeFocused();
  await play.press('Enter');
  await track.press('End');
  await expect(title).toHaveText(last);
  await page.getByRole('button', { name: `Vingt mille lieues sous les mers, 2 sur ${tableCount}`, exact: true }).tap();
  await expect(title).toHaveText('Vingt mille lieues sous les mers');
  await page.locator('[data-round-confirm="table"]').tap();
  await expect(page.locator('.g-capsule')).toContainText('Le monstre des mers');
});

test('flipper 3D chooser draws a table, rests and recovers after context loss', async ({ page }, info) => {
  test.skip(!played.ergonomics.some(({ id }) => id === 'flipper'), 'Flipper is checked in another job.');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const draw = gl.drawElementsInstanced;
    gl.drawElementsInstanced = function (...args) {
      if (this.canvas instanceof HTMLCanvasElement && this.canvas.matches('.flipper-preview')) {
        this.canvas.dataset.draws = String(Number(this.canvas.dataset.draws ?? 0) + 1);
      }
      return draw.apply(this, args);
    };
  });
  await page.setViewportSize({ width: 412, height: 860 });
  await page.goto('./#/jeu/flipper');
  await settled(page);
  await page.getByRole('button', { name: 'Jouer', exact: true }).tap();
  const canvas = page.locator('.flipper-preview');
  const draws = () => canvas.evaluate(node => Number(node.dataset.draws ?? 0));
  const shown = async () => drawnShare(decodePng(await canvas.screenshot()));
  await expect.poll(shown).toBeGreaterThan(0.08);
  const title = page.locator('.flipper-selection-foot h2');
  const tableCount = await page.locator('.flipper-carousel .carousel__track > *').count();
  const choose = async (name: string, position: number) => {
    await page.getByRole('button', { name: `${name}, ${position} sur ${tableCount}`, exact: true }).tap();
    await expect(title).toHaveText(name);
  };
  const rests = () => expect.poll(async () => {
    const before = await draws();
    await settled(page);
    return await draws() - before;
  }).toBe(0);

  await choose('Vingt mille lieues sous les mers', 2);
  for (const [width, height] of [[412, 860], [568, 320], [1280, 800]]) {
    const before = await draws();
    await page.setViewportSize({ width, height });
    if (width !== 412) await expect.poll(draws).toBeGreaterThan(before);
    await expect.poll(shown).toBeGreaterThan(0.08);
    await rests();
    await expect(title).toHaveText('Vingt mille lieues sous les mers');
    await page.screenshot({ path: info.outputPath(`flipper-${width}x${height}.png`) });
  }
  const before = await draws();
  const loss = await canvas.evaluateHandle(node =>
    (node as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!);
  await canvas.evaluate((node, extension) => new Promise<void>((resolve, reject) => {
    node.addEventListener('webglcontextlost', event => {
      if (event.defaultPrevented) resolve();
      else reject(new Error('The chooser did not request restoration'));
    }, { once: true });
    extension.loseContext();
  }), loss);
  await settled(page);
  expect(await draws()).toBe(before);
  await loss.evaluate(extension => extension.restoreContext());
  await loss.dispose();
  await expect.poll(draws).toBeGreaterThan(before);
  await expect.poll(shown).toBeGreaterThan(0.08);
  await expect(title).toHaveText('Vingt mille lieues sous les mers');

  await page.setViewportSize({ width: 412, height: 860 });
  for (const [name, index, file] of [['Le Tour du monde en 80 jours', 3, 'tour-du-monde'], ['L’Odyssée', 4, 'odyssee']] as const) {
    await choose(name, index);
    await rests();
    await page.screenshot({ path: info.outputPath(`flipper-${file}.png`) });
  }
});

test('flipper confirms the visible title when the table is still sliding', async ({ page }) => {
  test.skip(!played.ergonomics.some(({ id }) => id === 'flipper'), 'Flipper is checked in another job.');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const NativeObserver = ResizeObserver;
    window.ResizeObserver = class extends NativeObserver {
      constructor(callback: ResizeObserverCallback) {
        let first = true;
        super((entries, observer) => {
          const target = entries[0].target;
          if (!first || !target.matches('.flipper-carousel .carousel__track')) return callback(entries, observer);
          first = false;
          // Deliver the initial size report only after navigation has started.
          target.setAttribute('data-initial-size-ready', '');
          target.addEventListener('test-initial-size', () => callback(entries, observer), { once: true });
        });
      }
    };
  });
  await page.goto('./#/jeu/flipper');
  await settled(page);
  await page.getByRole('button', { name: 'Jouer', exact: true }).tap();
  const track = page.locator('.flipper-carousel .carousel__track');
  const title = page.locator('.flipper-selection-foot h2');
  await expect(title).toHaveText('L’Île au trésor');
  await expect(page.locator('.flipper-preview')).toBeVisible();
  await expect(track).toHaveAttribute('data-initial-size-ready', '');
  await track.evaluate(node => {
    document.querySelector<HTMLButtonElement>('.flipper-carousel .carousel__dots button:nth-child(2)')!.click();
    node.dispatchEvent(new Event('test-initial-size'));
  });
  await expect(title).toHaveText('Vingt mille lieues sous les mers');
  await track.press('Home');
  await expect(title).toHaveText('L’Île au trésor');
  await settled(page);
  const confirmed = await track.evaluate(node => new Promise<{ title: string | null; offset: number; destination: number }>(resolve => {
    const [first, next] = node.children;
    const destination = next.getBoundingClientRect().left - first.getBoundingClientRect().left;
    node.addEventListener('scroll', function confirmDuringScroll() {
      const offset = node.scrollLeft;
      if (offset <= 0) return;
      node.removeEventListener('scroll', confirmDuringScroll);
      const title = document.querySelector('.flipper-selection-foot h2')!.textContent;
      document.querySelector<HTMLButtonElement>('[data-round-confirm="table"]')!.click();
      resolve({ title, offset, destination });
    });
    // The neighbour, not the last one: across ten tables a slow machine jumps over several titles in one frame.
    document.querySelector<HTMLButtonElement>('.flipper-carousel .carousel__dots button:nth-child(2)')!.click();
  }));
  expect(confirmed.offset).toBeLessThan(confirmed.destination);
  expect(confirmed.title).toBe('L’Île au trésor');
  await expect(page.locator('.g-capsule')).toContainText('Le coffre du marin');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('stp-games.view')!).views['flipper/table'])).toBe('ile-au-tresor');
});

async function observe(page: Page, driver: Driver, id: string, view: View | null, observations: Observation[], notCovered: string[]) {
  /** The board during a round, to compare it with the one of the end. */
  let playing: Size | null = null;
  /** Checks the state on screen in both colour modes; the theme change draws the frame again, even during a pause. */
  const look = async (state: string) => {
    for (const mode of ['dark', 'light'] as const) {
      await driver.useColourMode(mode);
      const report = await frameReport(page);
      const { around, board } = await page.evaluate(() => ({ around: window.stpErgo!.page(), board: window.stpErgo!.board() }));
      const shrink = state === 'end' && playing && board ? boardShrink(playing, board) : null;
      if (state === 'start') playing = board;
      observations.push({ state, mode: report.mode, defects: [...report.defects, ...around, ...(shrink ? [shrink] : [])] });
    }
  };
  const end = Date.now() + FILM.limitMs;
  /** One part that fails does not hide the others. A slow game is cut before the limit of Playwright, which would fail the job. */
  const part = async (state: string, run: () => Promise<void>) => {
    const cut = () => `stopped at the limit of ${FILM.limitMs / 1000} s for one game`;
    try {
      const left = end - Date.now();
      if (left <= 0) throw new Error(cut());
      await within(left, run(), cut);
    } catch (error) {
      if (BLOCKING) throw error;
      notCovered.push(`${state}: ${String(error).split('\n')[0].slice(0, 160)}`);
    }
  };
  let ended = false;
  const lookAfter = async (state: string) => {
    if (await driver.hasEnded()) {
      if (!ended) await look('end');
      ended = true;
    } else {
      await look(state);
    }
  };

  await driver.open(drafts, './?debug=ergo-data');
  observations.push({ state: 'page', mode: 'light', defects: await page.evaluate(() => window.stpErgo!.page()) });
  await driver.start();
  await look('start');

  await part('input', async () => {
    for (let i = 0; i < INPUTS; i++) {
      await driver.nextInput();
      await page.waitForTimeout(250);
      await lookAfter('input');
    }
  });

  await part('keyboard', async () => {
    for (const key of KEYS) {
      await driver.replayIfEnded();
      await page.keyboard.press(key, { delay: 40 });
      await page.waitForTimeout(150);
      await lookAfter('keyboard');
    }
    // One picture for people: the boxes and the reasons over the game.
    await page.evaluate(() => window.stpErgo!.show(true));
    await driver.screenshot('ergonomics');
    await page.evaluate(() => window.stpErgo!.show(false));
  });

  await part('pause', async () => {
    await driver.pause();
    await look('pause');
    await driver.resume();
  });

  await part('options', async () => {
    await driver.leaveRound();
    const limit = Date.now() + SECONDS_FOR_OPTIONS * 1000;
    const seen = new Set<string>();
    // The list is read again after each round: a choice can show other options, or hide them.
    for (;;) {
      const choices = await page.locator('.g-choice input').evaluateAll((inputs) =>
        (inputs as HTMLInputElement[]).map(({ name, value, checked }) => ({ name, value, checked })));
      for (const { name, value, checked } of choices) if (checked) seen.add(`${name}=${value}`);
      // Each view has its own test.
      const next = choices.find(({ name, value }) => name !== 'vue' && !seen.has(`${name}=${value}`));
      if (!next) break;
      if (Date.now() > limit) throw new Error(`stopped after ${SECONDS_FOR_OPTIONS} s, before ${next.name}=${next.value}`);
      const { name, value } = next;
      await settled(page);
      await page.locator(`.g-choice input[name="${name}"][value="${value}"]`).tap();
      await driver.start();
      await driver.nextInput();
      await page.waitForTimeout(250);
      await lookAfter(`${name}=${value}`);
      await driver.replayIfEnded();
      await driver.leaveRound();
    }
  });

  if (ended) return;
  // Many games do not end within the time of a test: the end panel is the same for all, so its place is computed.
  await part('board at the end', async () => {
    if (!(await page.locator('.stage canvas').isVisible())) await driver.start();
    await driver.replayIfEnded();
    const { before, after } = await page.evaluate(() => ({ before: window.stpErgo!.board(), after: window.stpErgo!.boardAtEnd() }));
    if (!before || !after) throw new Error('no board on screen');
    const shrink = boardShrink(before, after);
    observations.push({ state: 'end, computed', mode: 'light', defects: shrink ? [shrink] : [] });
  });
  await part('end', async () => {
    const play = fullRounds.get(id);
    if (play) {
      await driver.open(drafts, './?debug=ergo-data');
      await play(roundOf(page, driver, view));
      await driver.expectEnded();
    } else {
      if (!(await page.locator('.stage canvas').isVisible())) await driver.start();
      const limit = Date.now() + SECONDS_TO_END * 1000;
      while (!(await driver.hasEnded()) && Date.now() < limit) await driver.nextInput();
      if (!(await driver.hasEnded())) throw new Error(`not reached in ${SECONDS_TO_END} s of generic inputs, and no play.e2e.ts`);
    }
    await look('end');
  });
}

test.describe('ergonomics report', () => {
  test.setTimeout(FILM.testMs);
  for (const { id, view } of played.ergonomics) {
    test(titleOf(id, view), async ({ page }, testInfo) => {
      const observations: Observation[] = [];
      const notCovered: string[] = [];
      try {
        await observe(page, new Driver(page, 'phone', id, view), id, view, observations, notCovered);
      } finally {
        const attached: Attached = { blocking: BLOCKING, summary: summarise(id, observations, notCovered, { view, known: KNOWN }) };
        await testInfo.attach(ATTACHMENT, { body: JSON.stringify(attached), contentType: 'application/json' });
      }
      expect(observations.length).toBeGreaterThan(0);
      if (!BLOCKING) return;
      const found = summarise(id, observations, [], { view, known: KNOWN }).defects.filter(isNew);
      expect(found.map(({ kind, text, detail, states }) => `${kind}: ${text} (${detail}) in ${states.join(', ')}`)).toEqual([]);
    });
  }
});
