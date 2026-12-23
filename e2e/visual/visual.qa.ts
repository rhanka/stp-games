// Films one round of every game on three screens, and measures how it plays. See docs/VISUAL_QA.md.
// It reports and does not judge: a game that measures badly passes, and a film that is slow or cut says what it does not cover.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Page } from '@playwright/test';
import { ids, scriptOf, type View, viewsOf } from '../catalogue';
import { FILM } from '../cost';
import { Driver, type Device, within } from '../driver';
import { expect, test } from '../fixtures';
import { drafts, phone as smallest, roundOf } from '../games';
import type { PlayFullRound } from '../play';
import { requested } from '../selection';
import { installObserver } from './observer';
import { type GameRecord, type Mode, type Reactions, type Screen, type State, WAIT_MS } from './record';

const OUTPUT = 'e2e-output/visual';
/** Time without input before each timed input, to see what moves by itself. */
const REST_MS = 400;
const TIMED_INPUTS = 6;
/** Generic play during which the frames are counted. */
const PLAY_MS = 2000;
/** After this moment, no film starts: set by playwright.visual.config.ts for the whole step. */
const LAST_START = Number(process.env.VISUAL_LAST_START);

interface Setup {
  device: Device;
  use: Parameters<typeof test.use>[0];
  modes: Mode[];
  /** Limit of the search for the end of the round. */
  finishSeconds: number;
  /** The smallest screen only shows the layout: timing it again would cost more than it tells. */
  timed: boolean;
}

const screens: Record<Screen, Setup> = {
  phone: { device: 'phone', use: { ...smallest, viewport: { width: 390, height: 844 } }, modes: ['light', 'dark'], finishSeconds: 10, timed: true },
  desktop: { device: 'desktop', use: { viewport: { width: 1280, height: 800 } }, modes: ['light', 'dark'], finishSeconds: 10, timed: true },
  small: { device: 'phone', use: smallest, modes: ['light'], finishSeconds: 6, timed: false },
};

type Script = { default: PlayFullRound; byKeyboard?: PlayFullRound };

/** The script that ends a round on this screen, if the game has one. */
async function scriptFor(id: string, device: Device): Promise<PlayFullRound | undefined> {
  const file = scriptOf(id);
  if (!existsSync(file)) return undefined;
  const script = (await import(pathToFileURL(file).href)) as Script;
  return device === 'phone' ? script.default : script.byKeyboard;
}

/** First line of an error, without the colours of the terminal. */
const reason = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).replace(/\u001b\[\d+m/g, '').split('\n')[0].slice(0, 200);

class Film {
  readonly record: GameRecord;
  private readonly page: Page;
  private readonly driver: Driver;
  private readonly directory: string;
  private readonly setup: Setup;
  private readonly end = Date.now() + FILM.limitMs;

  constructor(page: Page, driver: Driver, game: string, view: View | null, screen: Screen) {
    this.page = page;
    this.driver = driver;
    this.setup = screens[screen];
    this.directory = join(OUTPUT, game);
    mkdirSync(this.directory, { recursive: true });
    this.record = {
      game, view, title: game, screen, viewport: page.viewportSize()!, pictures: [], measures: {}, notCovered: [], seconds: 0,
    };
  }

  /** Start of the names of the files: the views of a game share its directory. */
  private get prefix() {
    const { screen, view } = this.record;
    return view ? `${screen}-${view.toLowerCase()}` : screen;
  }

  /** False for a part that fails or lasts too long. It is reported, and does not hide the following ones. */
  async part(name: string, run: () => Promise<void>): Promise<boolean> {
    const cut = () => `the film was stopped at its limit of ${FILM.limitMs / 1000} s`;
    try {
      const left = this.end - Date.now();
      if (left <= 0) throw new Error(cut());
      await within(left, run(), cut);
      return true;
    } catch (error) {
      this.record.notCovered.push(`${name}: ${reason(error)}`);
      return false;
    }
  }

  /** A box that its game draws comes after its shelf and its painter: a picture taken before shows a plain ground. */
  private async boxDrawn(mode: string) {
    const box = this.driver.card.locator('.cover canvas');
    if (await box.count() === 0) return;
    await box.first().scrollIntoViewIfNeeded(); // far from the screen, nothing is drawn
    await expect(box.first()).toHaveClass(/cover-drawn/, { timeout: 20_000 }).catch(() => this.record.notCovered.push(`card, ${mode}: its box was not drawn in 20 s`));
  }

  /** Pictures of the present state in each colour mode, then back to light. */
  async take(state: State) {
    const actions = this.driver.actions.splice(0);
    const width = state === 'card' ? (await this.driver.card.boundingBox())!.width : this.record.viewport.width;
    for (const mode of this.setup.modes) {
      await this.driver.useColourMode(mode);
      const file = `${this.prefix}-${state.replace(' ', '-')}-${mode}.jpg`;
      const options = { path: join(this.directory, file), type: 'jpeg', quality: 75, animations: 'disabled' } as const;
      if (state === 'card') {
        await this.boxDrawn(mode);
        await this.driver.card.screenshot(options);
      }
      else await this.page.screenshot(options);
      const { status, over } = await this.page.evaluate(() => ({
        status: document.querySelector('.status')?.textContent ?? '',
        over: [...document.querySelectorAll('.end h2, .end p')].map((element) => element.textContent).join('. ') || null,
      }));
      this.record.pictures.push({ state, mode, file, width, status, over, actions });
    }
    if (this.setup.modes.length > 1) await this.driver.useColourMode('light');
    await this.measureTargets(state);
  }

  /** Times single inputs one by one, and takes the picture of the first one that shows. */
  async timeInputs() {
    const times: number[] = [];
    const reactions: Reactions = { judged: 0, without: 0, unknown: 0, labels: [], median: null, worst: null };
    let shown = false;
    const inputs = this.driver.singleInputs.slice(0, TIMED_INPUTS);
    for (const input of inputs) {
      await this.driver.replayIfEnded();
      await this.page.evaluate(() => window.visualQa.rest());
      await this.page.waitForTimeout(REST_MS);
      await this.page.evaluate(() => window.visualQa.arm());
      await input.run();
      await this.page.waitForFunction(() => window.visualQa.reaction().ms !== null, null, { timeout: WAIT_MS }).catch(() => {});
      const { ms, moving } = await this.page.evaluate(() => window.visualQa.reaction());
      await this.page.evaluate(() => window.visualQa.stop());
      if (ms !== null) {
        reactions.judged++;
        times.push(ms);
      } else if (moving || (await this.driver.hasEnded())) {
        reactions.unknown++;
      } else {
        reactions.judged++;
        reactions.without++;
        reactions.labels.push(input.label);
      }
      if (ms !== null && !shown) {
        shown = true;
        await this.take('first action');
        if (!this.setup.timed) return;
      }
    }
    if (!shown) {
      await this.take('first action');
      this.record.notCovered.push(`first action: none of ${inputs.length} inputs had an effect that could be told from the game itself`);
    }
    if (!this.setup.timed) return;
    times.sort((a, b) => a - b);
    reactions.median = times.length > 0 ? times[Math.floor((times.length - 1) / 2)] : null;
    reactions.worst = times.at(-1) ?? null;
    this.record.measures.reactions = reactions;
  }

  /** Plays for a while. On the timed screens, counts the frames meanwhile. */
  async play() {
    await this.driver.replayIfEnded();
    if (this.setup.timed) await this.page.evaluate(() => window.visualQa.startFrames());
    const end = Date.now() + PLAY_MS;
    while (Date.now() < end) await this.driver.nextInput();
    if (this.setup.timed) this.record.measures.frames = await this.page.evaluate(() => window.visualQa.stopFrames());
    await this.driver.replayIfEnded();
  }

  async measurePlayArea() {
    this.record.measures.playArea = await this.page.locator('.stage .board').evaluate((board) => {
      const { width, height } = board.getBoundingClientRect();
      return (width * height) / (innerWidth * innerHeight);
    });
  }

  /** Brings a round to its end: with the script of the game, or blindly within the time limit. */
  async finish(script: PlayFullRound | undefined) {
    const start = Date.now();
    const seconds = () => (Date.now() - start) / 1000;
    if (script) {
      await this.driver.leaveRound();
      this.driver.actions.push('play.e2e.ts');
      const round = script(roundOf(this.page, this.driver, this.record.view));
      await within(FILM.scriptMs, round, () => `play.e2e.ts did not end the round in ${FILM.scriptMs / 1000} s`);
      await this.driver.expectEnded();
    } else {
      for (let i = 0; seconds() < this.setup.finishSeconds && !(await this.driver.hasEnded()); i++) await this.driver.sweep(i);
    }
    const reached = await this.driver.hasEnded();
    this.record.measures.finish = { reached, by: script ? 'script' : 'generic', seconds: seconds() };
    if (!reached) throw new Error(`not reached in ${this.setup.finishSeconds} s by a player who knows nothing of the game`);
  }

  save() {
    writeFileSync(join(this.directory, `${this.prefix}.json`), `${JSON.stringify(this.record, null, 2)}\n`);
  }

  private async measureTargets(state: State) {
    const smallestTarget = await this.page.evaluate((onCard) => {
      const scope = onCard ? document.querySelector(onCard)?.closest('li') : document;
      let least: { size: number; name: string } | null = null;
      for (const element of scope?.querySelectorAll('a[href], button, summary, label:has(input)') ?? []) {
        const { width, height } = element.getBoundingClientRect();
        if (width === 0 || height === 0 || element.closest('[inert]')) continue;
        const size = Math.min(width, height);
        if (!least || size < least.size) least = { size, name: (element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 40) };
      }
      return least;
    }, state === 'card' ? `a.card[href="#/jeu/${this.record.game}"]` : null);
    const known = this.record.measures.target;
    if (smallestTarget && (!known || smallestTarget.size < known.size)) this.record.measures.target = { ...smallestTarget, state };
  }
}

const played = requested(process.env.E2E_GAMES, ids) ?? ids;

for (const screen of Object.keys(screens) as Screen[]) {
  test.describe(screen, () => {
    test.use({ ...screens[screen].use, colorScheme: 'light' });
    for (const { id, view } of played.flatMap((game) => viewsOf(game).map((own) => ({ id: game, view: own })))) {
      // The 2D view keeps the name, so the seed, of a game with a single view.
      test(view === '3D' ? `${id} in 3D` : id, async ({ page }) => {
        const started = Date.now();
        const { device } = screens[screen];
        await page.addInitScript(installObserver);
        const driver = new Driver(page, device, id, view);
        const film = new Film(page, driver, id, view, screen);
        if (started > LAST_START) {
          film.record.notCovered.push('the whole film: the time of its job was used up');
          film.save();
          return;
        }
        try {
          const draft = drafts.has(id); // no list shows its card
          const opened = (draft || await film.part('card', async () => {
            await driver.openCatalogue();
            await film.take('card');
          })) && await film.part('page', async () => {
            await (draft ? driver.open(drafts) : driver.openPage());
            film.record.title = (await page.getByRole('heading', { level: 1 }).textContent()) ?? id;
            await film.take('page');
          }) && await film.part('start', async () => {
            await driver.start();
            await driver.expectDrawn();
            await film.take('start');
          });
          if (!opened) {
            // The game check has opened the same game before, by touch and by keyboard: a round that cannot be opened fails there.
            film.record.notCovered.push('everything after that: there was no round to film');
            return;
          }

          await film.part('play area', () => film.measurePlayArea());
          await film.part('first action', () => film.timeInputs());
          await film.part('middle', async () => {
            await film.play();
            await film.take('middle');
          });
          await film.part('pause', async () => {
            await driver.pause();
            await film.take('pause');
            await driver.resume();
          });
          await film.part('end', async () => {
            await film.finish(await scriptFor(id, device));
            await film.take('end');
          });
        } finally {
          film.record.seconds = (Date.now() - started) / 1000;
          film.save();
        }
      });
    }
  });
}
