import { test } from '@playwright/test';
import { gameClock, limitPlay, TEST_LIMIT } from '../../../e2e/pace';
import { decodePng } from '../../../e2e/pixels';
import type { FullRound, PlayFullRound } from '../../../e2e/play';
import { type Box, lowerShield, raiseShield } from '../../../e2e/touch';
import { createRandom } from '../../core/random';
import { testTheme } from '../../core/testing';
import { tied } from '../../core/words';
import { edgesOf, lightsIn, type Picture, viewOf } from './eyes';
import { Follower, type Happening } from './follow';
import { placeWide } from '../../shell/placeBoard';
import { layoutFor, padAt, padButton, UPRIGHT, VIEW, type Layout } from './layout';
import { placeOn, planRoute, type Route } from './route';
import { LOOK } from './wait';
import { createWorld, LEVELS, playerSpeed, walk, type Dir, type World } from './rules';
import { fr } from './texts';

/** Seconds of play for the whole round, which needs less than 40. */
const LIMIT = 60;
/** Rounds that the page can have started before this one: each one takes the next seed. */
const EARLIER = 60;
/** Milliseconds between two looks when nothing is near, and left before a press for a last look. */
const REST = 150;
const SPARE = 25;
/** Lights that a moth, the firefly or a message can hide: at most 4 in 194 pictures of a browser, and one to spare. */
const HIDDEN = 5;
/** In cells: nearer to the firefly, its own glow looks like a light, and so does the ring around a light that it has just gathered. */
const GLOW = 1.5;
/** Share of a new measure in the smoothed ones. */
const SMOOTH = 0.3;

/** What the page tells since the last look: its frames in seconds, and the presses that it received, with their time on the clock. */
interface Told {
  told: (number | { key: string; x: number; y: number; at: number })[];
  /** Time of the last frame on the clock, in milliseconds. */
  frame: number;
  score: string | null;
  ended: boolean;
}

/** Runs in the page: it cannot use anything defined outside. A stopwatch, and an ear for the fingers and the keys. */
function watchRound() {
  const page = { told: [] as Told['told'], frame: Date.now() };
  let last = performance.now();
  requestAnimationFrame(function tick(now) {
    page.told.push(Math.max(0, now - last) / 1000);
    page.frame = Date.now();
    last = now;
    requestAnimationFrame(tick);
  });
  window.addEventListener('pointerdown', ({ clientX, clientY }) => {
    const box = document.querySelector('.stage .board')!.getBoundingClientRect();
    page.told.push({ key: '', x: (clientX - box.x) / box.width, y: (clientY - box.y) / box.height, at: Date.now() });
  }, { capture: true });
  window.addEventListener('keydown', ({ code }) => void page.told.push({ key: code, x: 0, y: 0, at: Date.now() }), { capture: true });
  return page;
}

/** Runs in the page. */
const tell = (page: ReturnType<typeof watchRound>): Told => ({
  told: page.told.splice(0), frame: page.frame, score: document.querySelector('.score')?.textContent ?? null, ended: document.querySelector('.end') !== null,
});

const KEYS: Record<Dir, string> = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
const DIR_OF = new Map(Object.entries(KEYS).map(([dir, key]) => [key, dir as Dir]));

/** Whether the firefly keeps to the route until the next press, with what it was asked. */
function keepsTo(route: Route, { maze, player }: World, place: number, until: number): boolean {
  const firefly = { ...player };
  const from = Math.max(0, place);
  const to = Math.min(until, route.cells.length - 1 - route.walked);
  for (let at = from; at < to - 1e-6; at += 0.5) walk(maze, firefly, Math.min(0.5, to - at));
  const reached = placeOn(route, maze, firefly, from);
  return reached !== null && Math.abs(reached - Math.max(from, to)) < 0.01;
}

/**
 * A full round at the easiest level, by looking at each garden and pressing the arrows.
 *
 * The seed says which gardens the rules deal, so the whole way is chosen in advance: see route.ts. The rules then run beside the page, with
 * its frames and with the presses that it received (follow.ts), so that nothing has to be looked for in pictures while the firefly flies.
 * It proves that a real round is played with real presses, that both gardens are drawn as the rules have them, in the view that is shown,
 * with every light at first and none on the last picture,
 * that the page counts every light and flower as the rules do, and that the round is won with the right end panel.
 * `play.test.ts` runs this very file against the real game at several rhythms.
 */
const playWith = (press: (round: FullRound, way: Dir, room: Layout, box: Box) => Promise<void>): PlayFullRound => async (round) => {
  const { page, choose, start } = round;
  test.setTimeout(TEST_LIMIT);
  // Written by e2e/fixtures.ts, which gives this seed to the first round of a page.
  const seed = Number(test.info().annotations.find(({ type }) => type === 'seed')?.description);
  if (!Number.isInteger(seed)) throw new Error('The seed of the round is not known');
  await choose('Facile');
  await choose('2D');
  await start();
  const watch = await page.evaluateHandle(watchRound);
  const board = page.locator('.stage .board');
  // On a screen held flat, the box is the whole stage: docs/WIDE_SCREENS.md.
  const box = (await board.boundingBox())!;
  const room = box.width > box.height ? layoutFor(placeWide(box, VIEW.height).shape) : UPRIGHT;
  // The board is already on screen at the box used for the arrows. Capture it
  // without waiting for element stability while the firefly keeps flying.
  const picture = async () => decodePng(await page.screenshot({ clip: box, scale: 'css' }));

  // In 3D, a first press can be kept until the device is known, and the rules beside the page would go first: the longest wait goes by here.
  const opened = await gameClock(page);
  while ((await opened.played()) < LOOK + 0.2) await page.waitForTimeout(REST);

  // The round waits for a first press: there is time to look at the garden.
  const { cols, rows } = LEVELS.facile;
  const first = await picture();
  const edges = edgesOf(testTheme, first, cols, rows, room);
  const own = Array.from({ length: EARLIER }, (_, i) => (seed + i) >>> 0).find((one) =>
    viewOf(testTheme, first, createWorld(createRandom(one), 'facile').maze, edges) !== null);
  if (own === undefined) throw new Error('The garden on screen is none of those that the rules deal');
  const follower = new Follower(own);
  /** The garden drawn is the one of the rules, with its lights. Returns how many are drawn and gathered, away from these glows. */
  const compare = (shown: Picture, glows: readonly { x: number; y: number }[] = []) => {
    const { maze, lights } = follower.world;
    const view = viewOf(testTheme, shown, maze, edgesOf(testTheme, shown, cols, rows, room));
    if (!view) throw new Error('The garden on screen is not the one that the rules deal');
    const drawn = lightsIn(testTheme, shown, view, maze, room);
    const missing = lights.filter((on, cell) => on && !drawn[cell]).length;
    if (missing > HIDDEN) throw new Error(`${missing} lights are not drawn`);
    return drawn.filter((on, cell) => on && !lights[cell]
      && glows.every(({ x, y }) => Math.hypot((cell % cols) - x, Math.floor(cell / cols) - y) > GLOW)).length;
  };
  compare(first);
  let seen = 1;
  /** The last picture, with every light out, was compared. */
  let dark = false;

  let route: Route | null = null;
  /** Presses of the route that the page has received, and where the firefly is on it, in cells walked. */
  let given = 0;
  let place = 0;
  /** Clock of the last frame that is known. */
  let frame = Date.now();
  let asleep = true;
  /** Milliseconds, all smoothed: from a command to its press in the game, how far it strays from that, a whole press, a look, a plan. */
  let [lag, stray, handling, glance, thinking] = [100, 30, 200, 50, 50];
  /** Seconds of the game in a second of the clock. */
  let pace = 1;
  /** The last command: when it was given, and where the firefly was expected from. */
  let asked: { at: number; from: number; frame: number } | null = null;
  /** The arrows pressed since the last look. */
  let sent: Dir[] = [];

  /** One look at the page: the rules go on to the same moment. */
  const look = async (): Promise<boolean> => {
    const began = Date.now();
    const { told, frame: latest, score, ended } = await watch.evaluate(tell);
    glance += (Date.now() - began - glance) * SMOOTH;
    const speed = playerSpeed(follower.world);
    const seconds = told.reduce<number>((sum, one) => sum + (typeof one === 'number' ? Math.min(one, 0.1) : 0), 0);
    if (latest - frame > 50) pace += (Math.min(1, Math.max(0.1, (seconds * 1000) / (latest - frame))) - pace) * SMOOTH;
    frame = latest;
    let waiting: Happening[] = [];
    const locate = () => {
      follower.hear(waiting, null);
      waiting = [];
      const { phase, restDuration, phaseTime, player, maze } = follower.world;
      const now: number | null = !route || phase === 'caught' || phase === 'over' ? null
        : phase === 'rest' ? (phaseTime - restDuration) * speed : placeOn(route, maze, player, Math.max(0, place));
      if (now === null) route = null;
      else place = now;
    };
    for (const one of told) {
      if (typeof one === 'number') {
        waiting.push(one);
        continue;
      }
      const way = one.key ? DIR_OF.get(one.key) : padAt(one.x * room.width, one.y * room.height, room);
      if (!way) continue;
      if (!sent.includes(way)) throw new Error(`The page received the arrow “${way}”, and the one pressed was “${sent.join('”, “')}”`);
      locate();
      if (asked) {
        // In the time of the game when it flies: a press counts from the last frame.
        const flown = route && follower.world.phase === 'playing' && place > asked.from + 0.05 && place % 1 > 0.01;
        const sample = flown ? ((place - asked.from) / (speed * pace)) * 1000 - (asked.at - asked.frame) : one.at - asked.at;
        stray += (Math.abs(sample - lag) - stray) * SMOOTH;
        lag += (Math.min(1000, Math.max(0, sample)) - lag) * SMOOTH;
        asked = null;
      }
      waiting.push(way);
      if (route?.presses[given]?.back) route = null;
      given++;
    }
    locate();
    sent = [];
    if (score === null && !ended) throw new Error('The page shows no score');
    follower.hear([], score === null ? null : Number(/\d+/.exec(score)?.[0]));
    return ended;
  };

  const over = limitPlay(await gameClock(page), LIMIT, { about: () => `, with ${follower.world.lightsLeft} lights left` });
  while (!(await over(look))) {
    const { world } = follower;
    if (world.phase === 'caught' || world.phase === 'over') {
      // Over a second goes by before the end panel, which would cover the garden.
      if (world.result === 'won' && !dark) {
        dark = true;
        const glows = [world.player, ...world.pops];
        const last = await picture();
        const left = (await look()) ? 0 : compare(last, glows);
        if (left > 0) throw new Error(`${left} lights are still drawn after they were gathered`);
      }
      await page.waitForTimeout(REST);
      continue;
    }
    if (world.wave !== seen) {
      seen = world.wave;
      const second = await picture();
      await look();
      compare(second);
      await page.waitForTimeout(0);
      continue;
    }
    // Cells walked in a millisecond.
    const speed = (playerSpeed(world) * pace) / 1000;
    // A flower puts the moths to sleep, and changes where they will be.
    const sleeping = world.bonusTimeLeft > 0;
    if (sleeping !== asleep && world.moths.some(({ state }) => state === 'active')) {
      const danger = follower.danger();
      if (danger && route?.cells.some((cell, i) => i - route!.walked > place && danger(cell % cols, Math.floor(cell / cols), i - route!.walked - place))) route = null;
    }
    asleep = sleeping;
    if (!route || (world.phase !== 'ready' && !keepsTo(route, world, place, route.presses[given]?.at ?? Infinity))) {
      const began = Date.now();
      route = planRoute({
        maze: world.maze, lights: world.lights, firefly: world.player, danger: follower.danger(),
        waits: world.phase === 'ready' ? 'press' : world.phase === 'rest' ? (world.restDuration - world.phaseTime) * playerSpeed(world) : null,
      }, {
        soon: (Date.now() - frame + thinking + lag + SPARE) * speed,
        between: (handling + SPARE) * speed,
        stray: Math.min(0.5, 0.15 + 2 * stray * speed),
      });
      given = 0;
      place = world.phase === 'rest' ? (world.phaseTime - world.restDuration) * playerSpeed(world) : 0;
      thinking += (Date.now() - began - thinking) * SMOOTH;
    }
    /** Milliseconds before the command of a press. */
    const due = (at: number) => (world.phase === 'ready' ? 0 : (at - place) / speed - (Date.now() - frame) - lag);
    let next = given;
    for (; route && next < route.presses.length; next++) {
      const { way, at, back } = route.presses[next];
      const early = due(at);
      // With time for a look, or after a press that lasted too long, look first.
      if (early > glance + SPARE || (next > given && early < -REST)) break;
      if (early > 0) await page.waitForTimeout(Math.round(early));
      const began = Date.now();
      if (next === given) asked = { at: began, from: place, frame };
      sent.push(way);
      await press(round, way, room, box);
      handling += (Date.now() - began - handling) * SMOOTH;
      if (back || world.phase === 'ready') {
        next++;
        break;
      }
    }
    const coming = route?.presses[next];
    await page.waitForTimeout(Math.round(Math.max(1, Math.min(REST, coming && next === given ? due(coming.at) - glance - SPARE : 0))));
  }

  const panel = (await page.locator('#end-message').textContent()) ?? '';
  if (!(await page.getByRole('heading', { name: 'Gagné !', exact: true }).isVisible())) throw new Error(`The round was lost: “${panel}”`);
  if (tied(panel) !== tied(`${fr.wonOutcome} Score : ${follower.world.score}.`)) throw new Error(`The end panel of a round won with ${follower.world.score} points says: “${panel}”`);
};

const byFinger = playWith(({ page }, way, room, { x, y, width, height }) => {
  const button = padButton(way, room);
  return page.touchscreen.tap(x + ((button.x + button.width / 2) / room.width) * width, y + ((button.y + button.height / 2) / room.height) * height);
});

/**
 * On the arrows of the game, with a finger. The usual `tap` is four commands, 700 ms on a busy runner, and the firefly passes three crossings meanwhile:
 * here only the canvas can be touched during the whole round, so that a touch is a single command. One that comes after the end does nothing.
 */
const play: PlayFullRound = async (round) => {
  const { page } = round;
  await byFinger({
    ...round,
    start: async () => {
      await round.start();
      const place = await page.evaluate(raiseShield, { selector: '.stage canvas', place: '.stage .board' });
      if (typeof place === 'string') throw new Error(`The game cannot be touched: ${place}`);
    },
  });
  const { stopped, during } = await page.evaluate(lowerShield);
  // After the end, a last touch can fall on the panel: it was stopped there, and says nothing about the game. Before it, it is a fault, even in a round won.
  if (during) throw new Error(`A touch fell on ${stopped}, not on the canvas`);
};

/** With the arrows of the keyboard. */
export const byKeyboard = playWith(({ page }, way) => page.keyboard.press(KEYS[way]));

export default play;
