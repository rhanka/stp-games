// Checks what every game really draws, in several states, with the fonts of the browser. See docs/ERGONOMICS.md.
import type { Page } from '@playwright/test';
import type { FrameReport } from '../src/ergo/ergo';
import { boardShrink, type Size } from '../src/ergo/page';
import { isNew, type Observation, summarise } from '../src/ergo/summary';
import { ids, type View, viewsOf } from './catalogue';
import { FILM } from './cost';
import { Driver, settled, within } from './driver';
import { type Attached, ATTACHMENT, titleOf } from './ergonomics-reporter';
import { expect, test } from './fixtures';
import { fullRounds, phone, roundOf } from './games';
import { KNOWN } from './known-defects';
import { FIXED, requested, runsOnce } from './selection';

/** The same games as the game check: see selection.ts. */
const played = requested(process.env.E2E_GAMES, ids) ?? ids;

/** Set it to true once the known list is complete: a new defect, or a state that could not be checked, then fails the build. */
const BLOCKING = false;

/** Right after each key, the cursor lies over what the key has just changed: a chosen tile, its badge. */
const KEYS = ['ArrowRight', 'Enter', 'ArrowDown', 'Enter', 'ArrowLeft', 'Space', 'ArrowUp', 'KeyX', 'ArrowRight', 'Enter'];
const INPUTS = 8;
const SECONDS_TO_END = 15;
const SECONDS_FOR_OPTIONS = 25;

// Reduced motion draws the end state of the animations: a tile halfway behind a panel is not a defect.
test.use({ ...phone, contextOptions: { reducedMotion: 'reduce' } });

async function frameReport(page: Page): Promise<FrameReport> {
  const report = await page.evaluate(() => window.stpErgo?.report() ?? null);
  if (!report) throw new Error('the ergonomics debugger recorded no frame');
  return report;
}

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

  await driver.openFromCatalogue('./?debug=ergo-data');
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
      await driver.openFromCatalogue('./?debug=ergo-data');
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
  for (const { id, view } of played.flatMap((game) => viewsOf(game).map((own) => ({ id: game, view: own })))) {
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

// The tool itself. These tests always count: a broken tool would report nothing.
test.describe('ergonomics debugger', () => {
  const [id] = FIXED;
  test.skip(!runsOnce(played), 'Needed once: the job that plays this game runs it.');
  const debuggerChunk = /\/ergo-[^/]*\.js$/;

  test('is not loaded without the address parameter', async ({ page }) => {
    const scripts: string[] = [];
    page.on('request', (request) => scripts.push(new URL(request.url()).pathname));
    const driver = new Driver(page, 'phone', id);
    await driver.openFromCatalogue();
    await driver.start();
    expect(scripts.filter((path) => debuggerChunk.test(path))).toEqual([]);
    expect(await page.evaluate(() => 'stpErgo' in window)).toBe(false);
    // Nor does the service worker download it for offline play.
    const stored = await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      const files = await Promise.all((await caches.keys()).map(async (name) => (await caches.open(name)).keys()));
      return files.flat().map((request) => new URL(request.url).pathname);
    });
    expect(stored.some((path) => path.endsWith('.js'))).toBe(true);
    expect(stored.filter((path) => debuggerChunk.test(path))).toEqual([]);
  });

  test('shows the overlay, copies the report and knows the size of the phone stage', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const chunk = page.waitForRequest(debuggerChunk);
    const driver = new Driver(page, 'phone', id);
    await driver.openFromCatalogue('./?debug=ergo');
    await chunk; // the same pattern proves nothing in the first test unless it matches here
    await driver.start();
    await expect(page.locator('.ergo-marks')).toBeVisible();
    const report = await frameReport(page);
    expect(report.game).toBe(id);
    // PHONE_STAGE in src/ergo/check.ts must follow the layout of the shell.
    expect(Math.abs(report.scale / report.phoneScale - 1), 'scale on the page against PHONE_STAGE').toBeLessThan(0.02);

    const panel = page.locator('.ergo-panel');
    await expect(panel.locator('summary')).toContainText(/^Ergo : \d+ défaut/);
    await panel.locator('summary').tap();
    await panel.getByRole('button', { name: 'Copier le rapport' }).tap();
    await expect(panel.getByRole('button')).toHaveText('Rapport copié');
    const copied = JSON.parse(await page.evaluate(() => navigator.clipboard.readText())) as FrameReport;
    expect(copied.game).toBe(id);
    await driver.screenshot('overlay');
    // The panel leaves the focus to the game.
    await expect(page.locator('.stage canvas')).toBeFocused();
  });
});
