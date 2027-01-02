// Drives the shell the way a player does: by touch alone on the phone, by keyboard alone on the desktop.
import { expect, type CDPSession, type Locator, type Page } from '@playwright/test';
import { gameClock } from './pace';
import { changedPixels, decodePng, drawnShare, type Pixels } from './pixels';
import type { Direction, ShortHold } from './play';
import type { FrameReport } from '../src/ergo/ergo';
import { TWO_LINES } from '../src/shell/message';
import { SETTLE_MS } from '../src/shell/settle';
import type { GameMeta } from '../src/core/contract';
import { placeWide, uprightFor } from '../src/shell/placeBoard';
import { type Box, pauseRound, playUntilEnd, touchCanvas, touchOnly, unlessEnded } from './touch';

export type Device = 'phone' | 'desktop';

const SCREENSHOTS = 'e2e-output/screenshots';

/** Fewer changed pixels than this is noise, not a move. */
const VISIBLE_CHANGE = 50;
/** CSS pixels of a side of a part that expectPartsDrawn looks at. */
const PART = 64;

const TAPS = [[0.5, 0.5], [0.2, 0.3], [0.8, 0.3], [0.35, 0.65], [0.65, 0.65], [0.2, 0.8], [0.5, 0.8], [0.8, 0.8]] as const;
const SWIPES: readonly Direction[] = ['right', 'down', 'left', 'up'];
/**
 * Les quatre escaliers in 2D: at the deal only the stock answers, in the top row where none of the generic taps goes, and each input takes long on a
 * runner. One tap out of two goes to the stock.
 */
const tapsOf = (id: string, view?: string | null) => (id === 'les-quatre-escaliers' && view === '2D' ? TAPS.map((tap, i) => (i % 2 ? tap : ([0.8, 0.08] as const))) : TAPS);
/**
 * Height at the bottom of the phone screen where the buttons of a finished round appear, on two rows. They lie over the canvas, so a
 * generic tap aimed at a round in progress could press one of them: it stays above.
 */
const END_BUTTONS = 140;
/** CSS pixels that the message and the buttons of the view can take over and under the box. */
const AROUND_BOARD = 130;
/** Milliseconds between two positions of a swipe, then between the last one and the release. */
const SWIPE_STEP = 16;
const SWIPE_HOLD = 100;
/** Milliseconds for one generic input and the look at its effect. Slow CI runners were measured at 2 to 3 seconds. */
const INPUT_LIMIT = 4000;
/** The longest time that expectDrawn can take, in milliseconds. A slow runner took 6.2 s for one look: there is room for three. */
export const DRAWN_LIMIT = 24_000;
/** Milliseconds. A look at the canvas that took longer is written in the log, even when the canvas is drawn. */
const SLOW_LOOK = 10_000;
/** Milliseconds for one DevTools command, as for the actions of Playwright. */
const DEVTOOLS_LIMIT = 10_000;
/** Milliseconds for the pause to show after its press: many frames, even drawn in software. */
const PAUSE_LIMIT = 10_000;
const KEYS = ['ArrowRight', 'Enter', 'ArrowDown', 'Space', 'ArrowLeft', 'ArrowLeft', 'Enter', 'ArrowUp', 'KeyX', 'Space'];

const SWEEP_KEYS = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];
/** Every key that a player who knows nothing of the game presses: none of them may change the view. */
export const GENERIC_KEYS: readonly string[] = [...KEYS, ...SWEEP_KEYS];

/** The buttons beside the board of a game whose view turns: src/shell/ViewControls.tsx. The generic inputs never press them. */
const VIEW_BUTTONS = {
  left: '.view-controls [aria-label="Tourner la vue à gauche"]',
  right: '.view-controls [aria-label="Tourner la vue à droite"]',
  base: '.view-controls .view-base',
  switch: '.view-controls .view-switch',
} as const;

const VECTORS: Record<Direction, readonly [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

interface Look {
  status: string | null;
  pixels: Pixels;
}

interface Input {
  label: string;
  /** A swipe or a tap on the phone, a key on the desktop. */
  kind: 'tap' | 'swipe' | 'key';
  run(): Promise<void>;
}

/** Evenly spread positions, always the same ones (Halton sequence). */
function spread(index: number, base: number): number {
  let result = 0;
  for (let i = index, share = 1 / base; i > 0; i = Math.floor(i / base), share /= base) result += (i % base) * share;
  return result;
}

const percent = (share: number) => `${Math.round(share * 100)} %`;

/** What `within` has stopped waiting for, and that still runs. */
const left = new Set<Promise<unknown>>();
/** Milliseconds for the last call of what was left: longer than one action, see actionTimeout in playwright.config.ts. */
export const LAST_CALL = 12_000;

/**
 * Playwright sets no time limit on touches, keys and DevTools commands: a frozen page would hold them until the test times out.
 * The limit ends the wait and not the work, which goes on with the page: `endLeft` ends it.
 */
export async function within<T>(milliseconds: number, work: Promise<T>, message: () => string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const done = () => void left.delete(work);
      left.add(work);
      work.then(done, done);
      reject(new Error(message()));
    }, milliseconds);
  });
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * To call before the page closes. Ends what `within` has left: its next call of the page is refused, and the one that runs is waited for.
 *
 * Without it, a script that was cut goes on taking pictures while the page closes. Playwright then answers a picture with the handle of an
 * element that it has just thrown away: "Object with guid handle@... was not bound in the connection", an error that nothing can catch, and
 * that fails the test. Every loop of a script comes back to one of these four calls. A page that is frozen has no answer to give: the wait
 * stops at LAST_CALL.
 */
export async function endLeft(page: Pick<Page, 'evaluate' | 'waitForTimeout'> & { touchscreen: Pick<Page['touchscreen'], 'tap'>; keyboard: Pick<Page['keyboard'], 'press'> }) {
  if (left.size === 0) return;
  const { evaluate, waitForTimeout, touchscreen, keyboard } = page;
  const { tap } = touchscreen;
  const { press } = keyboard;
  const refuse = () => Promise.reject(new Error('The test has ended: what its time limit has cut goes no further'));
  Object.assign(page, { evaluate: refuse, waitForTimeout: refuse });
  touchscreen.tap = refuse;
  keyboard.press = refuse;
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<void>((resolve) => { timer = setTimeout(resolve, LAST_CALL); });
  // What was left can itself leave something.
  const ended = async () => { while (left.size > 0) await Promise.allSettled(left); };
  await Promise.race([ended(), limit]);
  clearTimeout(timer);
  // The last measures of the test still ask the page.
  Object.assign(page, { evaluate, waitForTimeout });
  touchscreen.tap = tap;
  keyboard.press = press;
}

/**
 * Waits until the screen on show answers to a press, as a player who reads it does: see src/shell/settle.ts. It knows nothing of a screen that comes later: a game that
 * opens after its page guards itself again, but for the link, the sound and the pin of its bar. Wait for "Jouer" before a press on anything else.
 */
export async function settled(page: Page) {
  // The shell counts from a frame that is asked before this one.
  await page.evaluate((delay) => new Promise<void>((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, delay));
  }), SETTLE_MS + 20);
}

/** The last frame that the ergonomics debugger has recorded. */
export async function frameReport(page: Page): Promise<FrameReport> {
  const report = await page.evaluate(() => window.stpErgo?.report() ?? null);
  if (!report) throw new Error('the ergonomics debugger recorded no frame');
  return report;
}

/** Large games ask before downloading. The checks then use the same play button as for small games. */
export async function downloadGame(page: Page, ready: Locator) {
  const download = page.getByRole('button', { name: /^(Télécharger|Reprendre|Download|Resume) \(/ });
  await expect(ready.or(download).first()).toBeVisible();
  if (await download.isVisible()) await download.press('Enter');
  await expect(ready).toBeVisible();
}

export class Driver {
  /** The longest time that expectInputHasEffect can take, in milliseconds. */
  readonly effectLimit: number;
  /** What the player did, in order. The visual QA reads and empties it. */
  readonly actions: string[] = [];
  readonly page: Page;
  readonly status: Locator;
  private readonly device: Device;
  private readonly id: string;
  private readonly view: string | null;
  private readonly canvas: Locator;
  /** The box of the game. In 3D the canvas is larger: it covers the screen. */
  private readonly board: Locator;
  private readonly pauseButton: Locator;
  private readonly pausePanel: Locator;
  private readonly endPanel: Locator;
  private readonly inputs: Input[];
  private turn = 0;
  /** Opened by its address: no list shows it. */
  private draft = false;

  /** The list that led to the game, by its heading: the first page, or the search. */
  private list: 'Jeux en famille' | 'Rechercher' = 'Jeux en famille';

  /** `view` is the label of the view to choose before the round, for a game that offers several. */
  constructor(page: Page, device: Device, id: string, view: string | null = null) {
    this.page = page;
    this.device = device;
    this.id = id;
    this.view = view;
    this.status = page.locator('.status');
    this.canvas = page.locator('.stage canvas');
    this.board = page.locator('.stage .board');
    this.pauseButton = page.getByRole('button', { name: 'Pause', exact: true });
    this.pausePanel = page.getByRole('dialog', { name: 'Pause' });
    this.endPanel = page.locator('.end, .end-rung');
    this.inputs = device === 'phone'
      ? tapsOf(id, view).flatMap(([x, y], i) => [this.tapInput(x, y), ...(i % 2 ? [this.swipeInput(SWIPES[(i - 1) / 2])] : [])])
      : KEYS.map((key) => this.keyInput(key));
    this.effectLimit = this.inputs.length * INPUT_LIMIT;
  }

  /** The page of the game, from its card or, for a draft, by its address. */
  async open(drafts: ReadonlySet<string>, address = './') {
    if (!drafts.has(this.id)) return this.openFromCatalogue(address);
    this.draft = true;
    // Going to the address of the open page loads nothing, and a round would go on.
    await this.page.goto('about:blank');
    await this.page.goto(`${address}#/jeu/${this.id}`);
    await this.expectPage();
  }

  /** Opens the catalogue, then the page of the game from its card, on a shelf or in the search. */
  async openFromCatalogue(address = './') {
    await this.openCatalogue(address);
    await this.openPage();
  }

  get card() {
    // A game can be on several shelves.
    return this.page.locator(`a.card[href="#/jeu/${this.id}"]`).first();
  }

  async openCatalogue(address = './') {
    await this.page.goto(address);
    await expect(this.page.locator('a.card').first()).toBeVisible();
    this.list = 'Jeux en famille';
    // The other cards come after the first display. Only then does a missing one mean that it is behind a link "Tout voir".
    await expect(this.page.locator('.g-row[aria-busy]')).toHaveCount(0);
    if (await this.card.count() === 0) await this.openShelf();
    await expect(this.card).toBeVisible();
    await this.expectNoOverflow('catalogue');
  }

  /**
   * A shelf shows the first games of a large category, `ROW_LIMIT` in src/shell/catalogue/organise.ts: the others are behind its link "Tout voir".
   * That link lists the games of its category only, so the one that shows the game is the link of its own shelf.
   */
  private async openShelf() {
    const links = this.page.getByRole('link', { name: /^Tout voir/ });
    await expect(links.first()).toBeVisible();
    const count = await links.count();
    for (let i = 0; i < count; i++) {
      await links.nth(i).click();
      await this.expectList('Rechercher');
      if (await this.card.count() > 0) {
        this.list = 'Rechercher';
        return;
      }
      await this.page.goBack();
      await this.expectList('Jeux en famille');
      await settled(this.page);
    }
    throw new Error(`${this.id} is on no shelf of the first page, nor behind one of its ${count} links "Tout voir"`);
  }

  private async expectList(name: string) {
    await expect(this.page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
  }

  async openPage() {
    // With hundreds of games, the Tab key alone would need seconds to reach a card, which is a plain link.
    if (this.device === 'desktop') await this.card.focus();
    await this.activate(this.card);
    await this.expectPage();
  }

  private async expectPage() {
    const play = this.page.locator('form button[type=submit]').filter({ hasText: /Jouer|Reprendre|Recommencer au début/ });
    const confirm = this.page.locator('[data-round-confirm]');
    await downloadGame(this.page, play.or(confirm).first());
    const choosing = await confirm.isVisible();
    // The view setting lives on the game page, even when the chooser opens directly.
    if (choosing && this.view) {
      await this.activate(this.button('Retour'));
      await expect(play).toBeVisible();
    }
    await this.expectNoOverflow(choosing && !this.view ? 'chooser' : 'game page');
    if (this.view) await this.choose(this.view);
  }

  /** Selects a choice of the game by its label. */
  async choose(label: string) {
    this.actions.push(`“${label}”`);
    const choice = this.page.getByRole('radio', { name: label, exact: true });
    await expect(choice).toBeVisible();
    if (this.device === 'phone') {
      await settled(this.page);
      await choice.tap();
    } else {
      // Tab reaches the selected radio of the group, then the arrows go from one to the next.
      const group = await choice.getAttribute('name');
      await this.tabTo(() => this.page.evaluate((name) => document.activeElement?.getAttribute('name') === name, group), label);
      const count = await this.page.locator(`input[name="${group}"]`).count();
      for (let i = 0; i < count && !(await choice.isChecked()); i++) await this.page.keyboard.press('ArrowRight');
    }
    await expect(choice).toBeChecked();
  }

  async start() {
    // A round that was left can be started over after the options are chosen.
    if (!(await this.page.locator('[data-round-confirm]').isVisible())) {
      const start = this.page.getByRole('button', { name: /^(Jouer|Recommencer au début)$/ });
      this.actions.push(`“${(await start.innerText()).trim()}”`);
      await this.activate(start);
    }
    await this.passChooser();
    await this.expectReady();
  }

  /** A game with its own chooser asks for one or more confirmations before the round: takes what it offers. */
  private async passChooser() {
    const confirm = this.page.locator('[data-round-confirm]');
    for (let i = 0; i < 5; i++) {
      await expect(this.canvas.or(confirm).first()).toBeVisible();
      if (!(await confirm.isVisible())) return;
      const step = await confirm.getAttribute('data-round-confirm');
      await this.activate(confirm);
      await expect(this.page.locator(`[data-round-confirm="${step}"]`)).toHaveCount(0);
    }
  }

  /** Generic inputs for some seconds, starting a new round when one ends. */
  async playFor(seconds: number) {
    const end = Date.now() + seconds * 1000;
    while (Date.now() < end) {
      await this.nextInput();
      await this.page.waitForTimeout(100);
    }
  }

  /**
   * Looks until something is drawn, within DRAWN_LIMIT. The end of the time can cut the last look. When that one lasted more than every
   * look before it, it was stuck, which says nothing about the canvas, and the failure says so. If not, the canvas is blank.
   */
  async expectDrawn() {
    const start = Date.now();
    const inSeconds = (milliseconds: number) => `${(milliseconds / 1000).toFixed(1)} s`;
    let looks = 0;
    let longest = 0;
    for (;;) {
      const asked = Date.now();
      const failure = () => {
        const last = Date.now() - asked;
        if (last > longest) return `the look at the canvas is too slow: not done after ${inSeconds(last)}, with ${looks} done before it`;
        return `the canvas is blank: seen ${looks} times in ${inSeconds(asked - start)}`;
      };
      const left = start + DRAWN_LIMIT - asked;
      if (left <= 0) throw new Error(failure());
      // Without the message: its shadow on a blank canvas is not a drawing. No other limit: that of Playwright would not say what was slow.
      const { pixels } = await within(left, this.look('without the message', 0), failure);
      longest = Math.max(longest, Date.now() - asked);
      // A share of 0.5 % is already a few small shapes.
      if (drawnShare(pixels) > 0.005) break;
      looks++;
      await this.page.waitForTimeout(250);
    }
    const name = `${this.device} › ${this.id}${this.view ? ` in ${this.view}` : ''}`;
    if (longest > SLOW_LOOK) console.log(`${name}: slow look at the canvas ${inSeconds(longest)}`);
  }

  /**
   * A few small parts of the box, until one of them is drawn: on a tablet, a look at the whole canvas costs four times as much as on a phone, and reading its
   * pixels most of the time of the check. Blank everywhere: the game did not draw at its new size.
   */
  async expectPartsDrawn(where: string) {
    const { x, y, width, height } = (await this.board.boundingBox())!;
    const spots = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.75], [0.75, 0.25], [0.25, 0.75], [0.5, 0.15], [0.5, 0.85], [0.15, 0.5], [0.85, 0.5]];
    for (const [across, down] of spots) {
      const clip = { x: x + across * width - PART / 2, y: y + down * height - PART / 2, width: PART, height: PART };
      if (drawnShare(decodePng(await this.page.screenshot({ clip }))) > 0.005) return;
    }
    throw new Error(`${where}: the canvas is blank in ${spots.length} parts of ${PART} px`);
  }

  /** One full cycle of the generic inputs at most. The time limit leaves room for all of them on a slow runner. */
  async expectInputHasEffect(held?: ShortHold) {
    const start = Date.now();
    const cycle = this.inputs.length + (held ? 1 : 0);
    let tried = 0;
    const failure = () => {
      const seconds = Math.round((Date.now() - start) / 1000);
      return `No change seen on the canvas or in the status after ${tried} of the ${cycle} different inputs, in ${seconds} s`;
    };
    const step = <T>(work: Promise<T>) => within(start + this.effectLimit - Date.now(), work, failure);

    const devtools = await step(this.page.context().newCDPSession(this.page));
    let before: Look | undefined;
    const changed = async () => {
      const after = await this.effectLook(devtools, before?.status);
      if (!after) return true; // the status already changed
      if (before) return after.status !== before.status || changedPixels(before.pixels, after.pixels) > VISIBLE_CHANGE;
      before = after;
      return false;
    };
    try {
      await step(changed());
      for (let i = 0; i <= cycle; i++) {
        if (i < cycle) {
          if (held && i === 0) {
            await step(this.replayIfEnded());
            await step(unlessEnded(this.hold(held.x, held.y, () => this.page.waitForTimeout((held.frames ?? 3) * 100))));
          } else await step(this.nextInput());
          tried++;
        } else {
          await step(this.page.waitForTimeout(1000)); // a late answer to the last inputs
        }
        if (await step(changed())) return;
      }
      throw new Error(failure());
    } finally {
      // A timed-out capture may still be in flight. Detaching cancels it without
      // extending the check's deadline, and endLeft waits for its cleanup.
      void devtools.detach().catch(() => {});
    }
  }

  /** A lossless screenshot of the whole board at device resolution, unless the status already answers. */
  private async effectLook(devtools: CDPSession, previous?: string | null): Promise<Look | null> {
    const seen = await this.page.evaluate(async (previous) => {
      const statuses = document.querySelectorAll('.status');
      if (statuses.length !== 1) return {};
      const status = statuses[0].textContent;
      if (previous !== undefined && status !== previous) return null;
      await document.fonts.ready;
      const box = document.querySelector('.stage .board')?.getBoundingClientRect();
      if (!box?.width || !box.height || box.left < 0 || box.top < 0 ||
          box.right > innerWidth || box.bottom > innerHeight || window.visualViewport?.scale !== 1) return {};
      const x = Math.floor(box.left + scrollX + 1e-3);
      const y = Math.floor(box.top + scrollY + 1e-3);
      const right = Math.ceil(box.right + scrollX - 1e-3);
      const bottom = Math.ceil(box.bottom + scrollY - 1e-3);
      // The message or its shadow may disappear on its own.
      const message = document.querySelector<HTMLElement>('.stage-message');
      if (!message) return {};
      const visibility = message.style.visibility;
      message.style.visibility = 'hidden';
      return { status, visibility, clip: { x, y, width: right - x, height: bottom - y, scale: 1 } };
    }, previous);
    if (!seen) return null;
    // Let Playwright bring a board that is out of view into view as usual.
    if (!seen.clip) return this.look('without the message');
    try {
      // The board is already on screen. Skip the element screenshot's stability
      // and scroll checks and ask Chromium for the same clip.
      const capture = devtools.send('Page.captureScreenshot', {
        format: 'png', clip: seen.clip, captureBeyondViewport: false, optimizeForSpeed: true,
      });
      const { data } = await within(DEVTOOLS_LIMIT, capture, () => 'The page did not send a board screenshot in time');
      return { status: seen.status, pixels: decodePng(Buffer.from(data, 'base64')) };
    } finally {
      await this.page.evaluate((visibility) => {
        document.querySelector<HTMLElement>('.stage-message')?.style.setProperty('visibility', visibility);
      }, seen.visibility);
    }
  }

  /** Pauses the round, or a new one when it ends first. */
  async pause() {
    await pauseRound({
      isPaused: () => this.pausePanel.isVisible(),
      hasEnded: () => this.hasEnded(),
      replayIfEnded: () => this.replayIfEnded(),
      press: () => this.pressPause(),
      answer: () => this.pausePanel.or(this.endPanel).first().waitFor({ timeout: PAUSE_LIMIT }).catch(() => {}),
      wait: (milliseconds) => this.page.waitForTimeout(milliseconds),
      timeout: 15_000,
    });
  }

  /**
   * `Locator.tap` asks the page many questions before its touch, one of them over several frames, and starts again from the first
   * one after its time limit. While a 3D game is drawn in software, each answer waits for a frame, and one second was not enough.
   * Here the page is asked once, and the shield says whether something else was under the finger.
   */
  private async pressPause() {
    this.actions.push(this.device === 'phone' ? '“Pause”' : 'Escape');
    if (this.device === 'desktop') return this.page.keyboard.press('Escape');
    await touchOnly(this.page, '.play-bar button', 'the Pause button', ({ x, y, width, height }) =>
      within(DEVTOOLS_LIMIT, this.page.touchscreen.tap(x + width / 2, y + height / 2), () =>
        `The page did not take the tap on Pause within ${DEVTOOLS_LIMIT / 1000} s`));
  }

  /** Nothing moves during a pause, the message included, and inputs go nowhere. */
  async expectPaused() {
    await this.page.waitForTimeout(600); // the sheet has come up
    const before = await this.look();
    if (this.device === 'desktop') await this.page.keyboard.press('ArrowRight');
    await this.page.waitForTimeout(700);
    const after = await this.look();
    expect(after.status, 'the status changed during a pause').toBe(before.status);
    expect(changedPixels(before.pixels, after.pixels), 'pixels that changed during a pause').toBeLessThanOrEqual(VISIBLE_CHANGE);
    await this.expectNoOverflow('pause');
  }

  async resume() {
    this.actions.push('“Reprendre”');
    await this.activate(this.button('Reprendre'));
    await expect(this.pausePanel).toBeHidden();
  }

  /** Leaves the round from the pause panel, back to the page of the game. */
  async leaveRound() {
    await this.pause();
    await this.activate(this.button('Quitter la partie'));
    await expect(this.canvas).toHaveCount(0);
  }

  /** Leaves the round, then goes back to the catalogue. */
  async quit() {
    await this.leaveRound();
    await this.activate(this.page.getByRole('link', { name: 'Tous les jeux', exact: true }));
    // A game leads back to the list that the player came from.
    await this.expectList(this.list);
    if (this.draft) await expect(this.card).toHaveCount(0);
    else await expect(this.card).toBeVisible();
  }

  async useColourMode(mode: 'light' | 'dark') {
    await this.page.emulateMedia({ colorScheme: mode });
    await expect(this.page.locator('html')).toHaveAttribute('data-color-mode', mode);
  }

  /** Takes a screenshot during a round, on the phone with the latest message, which has to leave the box of the game alone. */
  async screenshotInPlay(mode: 'light' | 'dark') {
    await expect(async () => {
      await this.replayIfEnded();
      if (this.device === 'phone') {
        await touchOnly(this.page, '.g-capsule', 'the capsule', ({ x, y, width, height }) => this.page.touchscreen.tap(x + width / 2, y + height / 2));
        await this.expectMessageBesideBoard();
      }
      await this.screenshot(mode);
      await expect(this.pauseButton).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 15_000 });
  }

  /** The message on screen, if any, then one of two full lines: neither lies over the box of the game, nor under the bar or over the buttons. */
  private async expectMessageBesideBoard() {
    const found = await this.page.evaluate(async (letters) => {
      const band = document.querySelector('.stage-message')!;
      const full = document.createElement('div');
      full.className = 'g-toast g-long';
      full.style.animation = 'none';
      full.textContent = 'Une phrase longue '.repeat(9).slice(0, letters - 1) + '.';
      const over: string[] = [];
      const look = (what: string, toast: Element) => {
        const { left, right, top, bottom: foot } = toast.getBoundingClientRect();
        const bottom = foot + 4; // the edge of the piece
        for (const other of ['.stage .board', '.play-bar .g-capsule', '.view-controls > *']) {
          for (const element of document.querySelectorAll(other)) {
            const box = element.getBoundingClientRect();
            const [across, down] = [Math.min(right, box.right) - Math.max(left, box.left), Math.min(bottom, box.bottom) - Math.max(top, box.top)];
            if (across > 0.5 && down > 0.5) over.push(`${what}: ${down.toFixed(1)} px over ${other}`);
          }
        }
      };
      const shown = [...band.querySelectorAll('.g-toast')];
      await Promise.all(shown.flatMap((toast) => toast.getAnimations()).map((animation) => animation.finished));
      for (const toast of shown) look(`“${toast.textContent}”`, toast);
      const hidden = shown.map((toast) => toast.parentElement === band ? toast as HTMLElement : null);
      for (const toast of hidden) if (toast) toast.style.display = 'none';
      band.append(full);
      look('two lines', full);
      full.remove();
      for (const toast of hidden) if (toast) toast.style.display = '';
      return over;
    }, TWO_LINES);
    expect(found, 'the message lies over something else').toEqual([]);
  }

  async expectEnded() {
    await expect(this.endPanel).toBeVisible();
    await this.expectNoOverflow('end of the round');
  }

  async screenshot(name: string) {
    await this.page.screenshot({ path: `${SCREENSHOTS}/${[this.id, this.view, this.device, name].filter(Boolean).join('-')}.png` });
  }

  /** Taps the canvas and nothing else: throws `RoundEnded` when the round ended before the tap. */
  async tap(x: number, y: number) {
    this.actions.push(`tap ${percent(x)}, ${percent(y)}`);
    await touchCanvas(this.page, (box) => this.page.touchscreen.tap(box.x + x * box.width, box.y + y * box.height));
  }

  /** Presses a button of the view on the phone, with a single touch: throws when it is not the one under the finger. */
  async pressView(button: keyof typeof VIEW_BUTTONS) {
    this.actions.push(`view: ${button}`);
    await touchOnly(this.page, VIEW_BUTTONS[button], `the button "${button}" of the view`, ({ x, y, width, height }) =>
      this.page.touchscreen.tap(x + width / 2, y + height / 2));
  }

  viewButton(button: keyof typeof VIEW_BUTTONS): Locator {
    return this.page.locator(VIEW_BUTTONS[button]);
  }

  /** What the player sees of the game: its box, without the buttons around it. view.spec.ts compares two of them, so without the message. */
  async picture(): Promise<Pixels> {
    return (await this.look('without the message')).pixels;
  }

  /** Repeats a move until the round ends. */
  async untilEnd(move: (turn: number) => Promise<void>, times: { timeout: number; interval: number }) {
    const clock = await gameClock(this.page);
    await playUntilEnd(move, { ...times, clock, hasEnded: () => this.hasEnded(), wait: (milliseconds) => this.page.waitForTimeout(milliseconds) });
  }

  /**
   * Playwright only offers taps, so the gesture goes through the DevTools protocol. Like a tap, it only ever touches the canvas.
   *
   * By default the finger rests before it leaves the screen: Chromium takes it as stopped after 80 ms, and starts no fling.
   * Lifted in movement, it would start one that takes the next tap, if src/core/input.ts did not consume the moves: a test of
   * e2e/games.spec.ts checks that. The events carry their own times: a slow runner cannot turn the gesture into a longer one.
   */
  async swipe(direction: Direction, lift: 'at rest' | 'in movement' = 'at rest') {
    this.actions.push(`swipe ${direction}`);
    await touchCanvas(this.page, (box) => this.swipeOver(box, direction, lift));
  }

  private async swipeOver(box: Box, direction: Direction, lift: 'at rest' | 'in movement') {
    const [dx, dy] = VECTORS[direction];
    const reach = Math.min(box.width, box.height) * 0.25;
    const at = (t: number) => [{ x: box.x + box.width / 2 + dx * reach * t, y: box.y + box.height / 2 + dy * reach * t }];
    const devtools = await this.page.context().newCDPSession(this.page);
    let time = Date.now();
    const send = async (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number }[], after: number) => {
      time += after;
      await this.page.waitForTimeout(Math.max(0, time - Date.now())); // never a time in the future
      const sent = devtools.send('Input.dispatchTouchEvent', { type, touchPoints, timestamp: time / 1000 });
      await within(DEVTOOLS_LIMIT, sent, () => `The page did not take the ${type} of a swipe within ${DEVTOOLS_LIMIT / 1000} s`);
    };
    await send('touchStart', at(-1), 0);
    for (const t of [-0.5, 0, 0.5, 1]) await send('touchMove', at(t), SWIPE_STEP);
    await send('touchEnd', [], lift === 'at rest' ? SWIPE_HOLD : 0);
    await devtools.detach();
  }

  /** True when the Pause button answers to a single tap, without a second try. */
  async pauseAnswersOneTap() {
    await this.pauseButton.tap();
    return this.pausePanel.waitFor({ timeout: 2000 }).then(() => true, () => false);
  }

  /** A generic tap, given up when the round ends first. It stays above END_BUTTONS. */
  private async probe(x: number, y: number) {
    this.actions.push(`tap ${percent(x)}, ${percent(y)}`);
    const lowest = this.page.viewportSize()!.height - END_BUTTONS;
    await unlessEnded(touchCanvas(this.page, (box) =>
      this.page.touchscreen.tap(box.x + x * box.width, Math.min(box.y + y * box.height, lowest))));
  }

  /**
   * Nothing passes the edge of the screen but what is in a shelf, in a line of the search or in the row of the parts of a game, which scroll sideways: those must fit
   * themselves. Nothing runs under its neighbour either, and every word is whole, inside its own piece.
   */
  async expectNoOverflow(where: string) {
    const width = this.page.viewportSize()!.width;
    const { content, outside, over, cut } = await this.page.evaluate((limit) => {
      const strips = [...document.querySelectorAll('.g-row, .g-strip, .g-parts')].filter((element) => /auto|scroll/.test(getComputedStyle(element).overflowX));
      const name = (element: Element) => `${element.tagName.toLowerCase()} ${element.textContent?.trim().slice(0, 40) ?? ''}`;
      const shown = (element: Element) => element.getBoundingClientRect().width > 1 && !element.closest('.visually-hidden');
      const pieces = '.g-choice, .g-spot, .g-chip, .g-round, .g-play, .g-brand, .g-heading, .button, .choice-item, .play-bar > *';
      const over: string[] = [];
      for (const parent of new Set([...document.querySelectorAll(pieces)].filter(shown).map((element) => element.parentElement!))) {
        const near = [...parent.children].filter((element) => element.matches(pieces) && shown(element));
        near.forEach((one, index) => {
          const a = one.getBoundingClientRect();
          for (const other of near.slice(index + 1)) {
            const b = other.getBoundingClientRect();
            if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) over.push(`${name(one)} | ${name(other)}`);
          }
        });
      }
      const cut = [...document.querySelectorAll('h1, h2, h3, legend, .g-title, .g-chip, .g-plate, .g-play, .button, .choice-item')].filter(shown).filter((element) => {
        const box = element.getBoundingClientRect();
        const words = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        while (words.nextNode()) {
          if (words.currentNode.parentElement!.closest('.visually-hidden')) continue;
          const range = document.createRange();
          range.selectNodeContents(words.currentNode);
          for (const line of range.getClientRects()) if (line.left < box.left - 1 || line.right > box.right + 1) return true;
        }
        return false;
      });
      return {
        content: document.documentElement.scrollWidth,
        outside: [...document.querySelectorAll('h1, h2, p, li, a, button, label, canvas'), ...strips]
          .filter((element) => {
            const box = element.getBoundingClientRect();
            if (box.width === 0 || (box.left >= -1 && box.right <= limit + 1)) return false;
            return !strips.some((strip) => strip !== element && strip.contains(element));
          })
          .map(name),
        over,
        cut: cut.map(name),
      };
    }, width);
    expect.soft(content, `${where}: width of the content`).toBeLessThanOrEqual(width);
    expect.soft(outside, `${where}: elements outside the screen`).toEqual([]);
    expect.soft(over, `${where}: elements over their neighbour`).toEqual([]);
    expect.soft(cut, `${where}: words cut, or out of their piece`).toEqual([]);
  }

  /**
   * The box of the game has its proportions, is whole on the screen, and takes the room that the page gives it: its width, or its height without what
   * the message and the buttons of the view need (placeBoard.ts). The proportions are those of the shape really given on this screen:
   * `meta.view`, the wide stage when held flat, or the usable upright stage under the message. That shape is computed here from `meta`
   * and the stage (held flat or not, then `placeWide` / `uprightFor` as GameCanvas decides) — `data-shape` on the stage, written by
   * GameCanvas, must agree with it, and is not trusted alone — within the same 2 % as before, for every game.
   */
  async expectBoardFits(where: string, meta: GameMeta) {
    const { board, stage, kind, controls, flat } = await this.page.evaluate(() => {
      const box = (selector: string) => {
        const { left, top, right, bottom, width, height } = document.querySelector(selector)!.getBoundingClientRect();
        return { left, top, right, bottom, width, height };
      };
      const row = document.querySelector('.stage-controls')!.getBoundingClientRect();
      return {
        board: box('.stage .board'),
        stage: box('.stage'),
        kind: document.querySelector('.stage')!.getAttribute('data-shape') ?? '',
        controls: row.width > 0 && row.height > 0 ? { width: row.width, height: row.height } : null,
        flat: window.matchMedia('(min-aspect-ratio: 6/5)').matches,
      };
    });
    const { width, height } = this.page.viewportSize()!;
    const stageSize = { width: stage.width, height: stage.height };
    const upright = meta.upright && !flat && meta.fingers !== 2 ? uprightFor(stageSize, meta, controls, true) : null;
    const expected = meta.wide && flat ? 'wide' : upright ? 'upright' : '';
    const view = expected === 'wide'
      ? placeWide(stageSize, meta.wide!.height, null, true, meta.wide!.paper).shape
      : upright?.shape ?? meta.view;
    expect(kind, `${where}: data-shape`).toBe(expected);
    const shown = `${where}: the box of ${Math.round(board.width)} x ${Math.round(board.height)} on a stage of ${Math.round(stage.width)} x ${Math.round(stage.height)}`;
    expect(board.left >= -1 && board.top >= -1 && board.right <= width + 1 && board.bottom <= height + 1, `${shown} is whole on the screen`).toBe(true);
    expect(Math.abs((board.width / board.height) * (view.height / view.width) - 1), `${shown} has the proportions of the game`).toBeLessThan(0.02);
    expect(board.width >= stage.width * 0.9 || board.height >= stage.height - AROUND_BOARD, `${shown} is as large as it can be`).toBe(true);
  }

  /**
   * The same for a story. Its picture is whole across the screen and covers its stage, which can cut a little of its height; its texts have all the rest,
   * under it on an upright screen.
   */
  async expectStoryFits(where: string, view: { width: number; height: number }) {
    const { board, stage, panel } = await this.page.evaluate(() => {
      const box = (selector: string) => {
        const { left, top, right, bottom, width, height } = document.querySelector(selector)!.getBoundingClientRect();
        return { left, top, right, bottom, width, height };
      };
      return { board: box('.stage .board'), stage: box('.stage'), panel: box('.n-panel') };
    });
    const { width, height } = this.page.viewportSize()!;
    const told = (box: { width: number; height: number }) => `${Math.round(box.width)} x ${Math.round(box.height)}`;
    const shown = `${where}: the picture of ${told(board)} on a stage of ${told(stage)}, with texts on ${told(panel)}`;
    for (const [name, box] of [['stage', stage], ['panel of the texts', panel]] as const) {
      expect(box.left >= -1 && box.top >= -1 && box.right <= width + 1 && box.bottom <= height + 1, `${shown}: the ${name} is whole on the screen`).toBe(true);
      expect(box.width, `${shown}: the ${name} is as wide as the screen`).toBeGreaterThanOrEqual(width * 0.9);
    }
    expect(Math.abs((board.width / board.height) * (view.height / view.width) - 1), `${shown}: the picture has its proportions`).toBeLessThan(0.02);
    expect(board.left <= stage.left + 1 && board.right >= stage.right - 1 && board.top <= stage.top + 1 && board.bottom >= stage.bottom - 1, `${shown}: the picture covers its stage`).toBe(true);
    expect(stage.height >= board.height * 0.75, `${shown}: most of the picture shows`).toBe(true);
    expect(panel.top >= stage.bottom - 1, `${shown}: the texts are under the picture`).toBe(true);
    expect(panel.height, `${shown}: the texts have their room`).toBeGreaterThanOrEqual(height * 0.4);
  }

  /**
   * The picture of a story is drawn, without what the page writes over it, which would pass for a drawing. Three questions and no more: on a slow runner that
   * draws in software, each one waits for the frame that goes on, up to five seconds.
   */
  async expectSceneDrawn(where: string) {
    const over = (visibility: '' | 'hidden') => this.page.evaluate((value) => {
      for (const element of document.querySelectorAll<HTMLElement>('.play-bar, .n-panel')) element.style.visibility = value;
      const { x, y, width, height } = document.querySelector('.stage')!.getBoundingClientRect();
      return { x, y, width, height };
    }, visibility);
    const clip = await over('hidden');
    try {
      if (drawnShare(decodePng(await this.page.screenshot({ clip }))) <= 0.005) throw new Error(`${where}: the picture is blank`);
    } finally {
      await over('');
    }
  }

  /** A story tells its first scene, then answers to a touch on the first thing to do: other words, or a sheet. Nothing but the player changes them. */
  async expectStoryAnswers() {
    const words = this.page.locator('.n-panel .n-words');
    const sheet = this.page.locator('.n-panel .n-sheet');
    const step = this.page.locator('.n-panel .n-step.n-open').first();
    await expect(words, 'the first scene has its words').toHaveText(/\S/);
    await expect(step, 'the first scene has something to do').toBeVisible();
    await expect(sheet).toHaveCount(0);
    const before = await words.allInnerTexts();
    this.actions.push(`“${await step.innerText()}”`);
    await settled(this.page);
    await step.tap();
    await expect(async () => {
      if ((await sheet.count()) === 0) expect(await words.allInnerTexts(), 'the story says the same after a touch').not.toEqual(before);
    }).toPass({ timeout: PAUSE_LIMIT });
  }

  async hasEnded() {
    return this.endPanel.isVisible();
  }

  async nextInput() {
    await this.replayIfEnded();
    await this.inputs[this.turn++ % this.inputs.length].run();
  }

  /** Advances the test clock during the input, even when the round has already ended. */
  async nextInputOfRound(advance: () => Promise<void>, shortHold?: ShortHold) {
    if (await this.hasEnded()) return advance();
    const turn = this.turn++;
    if (turn === 0 && shortHold) return this.hold(shortHold.x, shortHold.y, advance);
    await Promise.all([this.inputs[turn % this.inputs.length].run(), advance()]);
  }

  /** The generic inputs whose effect can be timed: a tap or a key, not a swipe. */
  get singleInputs(): readonly Input[] {
    return this.inputs.filter(({ kind }) => kind !== 'swipe');
  }

  /** Input number `index` of a long and varied sequence that covers the whole canvas, to bring a round to its end. */
  async sweep(index: number) {
    if (this.device === 'phone') {
      if (index % 4 === 3) await unlessEnded(this.swipe(SWIPES[Math.floor(spread(index, 5) * 4)]));
      else await this.probe(0.04 + 0.92 * spread(index + 1, 2), 0.04 + 0.92 * spread(index + 1, 3));
      return;
    }
    const key = index % 3 === 2 ? (index % 2 ? 'Enter' : 'Space') : SWEEP_KEYS[Math.floor(spread(index + 1, 2) * 4)];
    await this.keyInput(key).run();
  }

  async replayIfEnded() {
    if (!(await this.endPanel.isVisible())) return;
    this.actions.push('“Rejouer”');
    await this.expectNoOverflow('end of the round');
    await this.activate(this.button('Rejouer'));
    await expect(this.endPanel).toBeHidden();
    await this.expectReady();
  }

  private tapInput(x: number, y: number): Input {
    return { label: `tap ${percent(x)}, ${percent(y)}`, kind: 'tap', run: () => this.probe(x, y) };
  }

  private swipeInput(direction: Direction): Input {
    return { label: `swipe ${direction}`, kind: 'swipe', run: () => unlessEnded(this.swipe(direction)) };
  }

  async hold(x: number, y: number, whileHeld: () => Promise<void>) {
    this.actions.push(`hold ${percent(x)}, ${percent(y)}`);
    await touchCanvas(this.page, async (box) => {
      const devtools = await this.page.context().newCDPSession(this.page);
      const send = (type: 'touchStart' | 'touchEnd', touchPoints: { x: number; y: number }[]) =>
        within(DEVTOOLS_LIMIT, devtools.send('Input.dispatchTouchEvent', { type, touchPoints }), () => `The page did not take the ${type} of a hold`);
      try {
        await send('touchStart', [{ x: box.x + x * box.width, y: box.y + y * box.height }]);
        try {
          await whileHeld();
        } finally {
          await send('touchEnd', []);
        }
      } finally {
        await devtools.detach();
      }
    });
  }

  private keyInput(key: string): Input {
    return {
      label: key,
      kind: 'key',
      run: async () => {
        this.actions.push(key);
        await this.page.keyboard.press(key, { delay: 40 });
      },
    };
  }

  /** The canvas takes the focus when a round starts, so the keyboard works at once. */
  private async expectReady() {
    await expect(this.page.getByRole('alert')).toHaveCount(0);
    await expect(this.canvas).toBeFocused();
  }

  private button(name: string) {
    return this.page.getByRole('button', { name, exact: true });
  }

  private async activate(target: Locator) {
    if (this.device === 'phone') {
      await expect(target).toBeVisible();
      await settled(this.page);
      await target.tap();
      return;
    }
    await expect(target).toBeVisible();
    await this.tabTo(() => target.evaluate((element) => element === document.activeElement), String(target));
    await this.page.keyboard.press('Enter');
  }

  private async tabTo(reached: () => Promise<boolean>, what: string) {
    // Two stops per game in the catalogue: enough for a hundred games.
    for (let i = 0; i < 250; i++) {
      if (await reached()) return;
      await this.page.keyboard.press('Tab');
    }
    throw new Error(`Not reachable with the Tab key: ${what}`);
  }

  /**
   * The status and the box of the game. The message lies beside the box on a phone, but its shadow falls on it, and it goes over it on a wide
   * screen: the comparisons of pixels that it would disturb ask for a box without it, and say why. All else sees it.
   * `timeout` is for each step, in milliseconds, 0 for none: that of the configuration by default.
   */
  private async look(message: 'as it is' | 'without the message' = 'as it is', timeout?: number): Promise<Look> {
    if (message === 'as it is') return { status: await this.status.textContent(), pixels: decodePng(await this.board.screenshot()) };
    const showMessage = (shown: boolean) => this.status.evaluate((status, visibility) => {
      document.querySelector<HTMLElement>('.stage-message')!.style.visibility = visibility;
      return status.textContent;
    }, shown ? '' : 'hidden', { timeout });
    const status = await showMessage(false);
    const pixels = decodePng(await this.board.screenshot({ timeout }));
    await showMessage(true);
    return { status, pixels };
  }
}
