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
    const credits = page.locator('details.g-model-credits');
    const summary = credits.locator('summary');
    await expect(summary).toBeVisible();
    await expect(credits).toHaveJSProperty('open', false);
    expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const selected = page.locator('input[name="voiture"]:checked');
    const car = await selected.inputValue();
    await summary.press('ArrowRight');
    await expect(selected).toHaveValue(car);
    await summary.press('Enter');
    await expect(credits).toHaveJSProperty('open', true);
    const sizes = await page.locator('.g-exhibit').evaluate(exhibit => {
      const list = exhibit.querySelector('.g-model-credit-list')!;
      return {
        scrolls: list.scrollHeight > list.clientHeight,
        linkHeight: list.querySelector('a')!.getBoundingClientRect().height,
        choicesBottom: exhibit.querySelector('.g-inspect fieldset:last-child')!.getBoundingClientRect().bottom,
        dockTop: exhibit.querySelector('.g-dock')!.getBoundingClientRect().top,
        itemsBottom: exhibit.querySelector('.g-items')!.getBoundingClientRect().bottom,
        dockWidth: exhibit.querySelector('.g-dock')!.getBoundingClientRect().width,
      };
    });
    expect(sizes.scrolls).toBe(true);
    expect(sizes.linkHeight).toBeGreaterThanOrEqual(44);
    expect(sizes.choicesBottom).toBeLessThanOrEqual(sizes.dockTop);
    expect(sizes.itemsBottom).toBeLessThanOrEqual(height);
    expect(sizes.dockWidth).toBe(260);
    await summary.press('Space');
    await expect(credits).toHaveJSProperty('open', false);
  });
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
