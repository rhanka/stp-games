import { expect } from '@playwright/test';
import { decodePng } from '../../../e2e/pixels';
import type { Direction, PlayFullRound } from '../../../e2e/play';
import { seedOf } from '../../../e2e/seed';
import { createRandom } from '../../core/random';
import { STEP } from '../../core/loop';
import { botDirection } from './bot';
import { mazeLayout, VIEW } from './layout';
import { cellIndex, createWorld, queueDirection, stepWorld, type Dir, type World } from './rules';

/**
 * A full round played with purpose, on the easiest level, in the 2D view.
 *
 * The harness seeds every round deterministically (e2e/seed.ts), so the exact
 * garden is rebuilt here as a shadow world. The care robot plans on that
 * shadow and its turns are sent as swipes — what a player does. Between
 * rounds of swipes the shadow is stepped by the elapsed wall time (capped
 * like the game's own loop), and every couple of seconds the firefly is
 * read back from the canvas screenshot — again what a player sees — and the
 * shadow is stepped until its firefly stands in the same cell, so any drift
 * in timing or moths is corrected instead of compounding. The round is won
 * in about forty seconds of game time, well inside the limit however the
 * runner's speed stretches the wall clock.
 */
const play: PlayFullRound = async ({ page, status, choose, start, swipe }) => {
  await choose('Facile');
  await choose('2D');
  await start();
  const won = page.getByRole('heading', { name: 'Gagné', exact: true });
  const lost = page.getByRole('heading', { name: 'Perdu', exact: true });
  const canvas = page.locator('.stage canvas');
  const seed = seedOf('full round › labyrinthe', process.env.E2E_SEED);
  let shadow: World = createWorld(createRandom(seed), 'facile');
  const log: { step: number; dir: Dir }[] = [];
  let shadowSteps = 0;
  const playerCellOf = (world: World): number =>
    cellIndex(world.maze.cols, Math.round(world.player.x), Math.round(world.player.y));
  const stepShadow = (count: number): void => {
    for (let i = 0; i < count; i++) {
      stepWorld(shadow, STEP);
      shadowSteps++;
    }
  };
  const rebuild = (): void => {
    shadow = createWorld(createRandom(seed), 'facile');
    shadowSteps = 0;
    let at = 0;
    for (const entry of log) {
      while (at < entry.step) { stepWorld(shadow, STEP); shadowSteps++; at++; }
      queueDirection(shadow, entry.dir);
    }
  };
  const layout = mazeLayout(shadow.maze.cols, shadow.maze.rows);
  /** The firefly's cell as seen on the canvas: its orange body, centroid of the cluster. */
  const seenCell = async (): Promise<number | null> => {
    const shot = await canvas.screenshot();
    const img = decodePng(shot);
    let sumX = 0;
    let sumY = 0;
    let count = 0;
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) {
        const at = (y * img.width + x) * img.channels;
        const r = img.data[at];
        const g = img.data[at + 1];
        const b = img.data[at + 2];
        if (r > 140 && g > 70 && g < 190 && b < 120 && r > g + 35) {
          sumX += x;
          sumY += y;
          count++;
        }
      }
    }
    if (count < 20) return null;
    const lx = (sumX / count) * (VIEW.width / img.width);
    const ly = (sumY / count) * (VIEW.height / img.height);
    const col = Math.min(shadow.maze.cols - 1, Math.max(0, Math.floor((lx - layout.x) / layout.cell)));
    const row = Math.min(shadow.maze.rows - 1, Math.max(0, Math.floor((ly - layout.y) / layout.cell)));
    return cellIndex(shadow.maze.cols, col, row);
  };
  const syncToSeen = async (): Promise<void> => {
    const cell = await seenCell();
    if (cell === null) return;
    const forward = (): boolean => {
      for (let i = 0; i < 360 && playerCellOf(shadow) !== cell && shadow.phase === 'playing'; i++) stepShadow(1);
      return playerCellOf(shadow) === cell;
    };
    if (!forward()) {
      rebuild();
      forward();
    }
  };

  const first: Dir = shadow.player.heading;
  queueDirection(shadow, first);
  log.push({ step: 0, dir: first });
  await swipe(first as Direction);

  const deadline = Date.now() + 65_000;
  let lastSync = 0;
  let lastTick = Date.now();
  while (Date.now() < deadline) {
    if ((await won.isVisible()) || (await lost.isVisible())) break;
    const now = Date.now();
    if (now - lastSync > 1500) {
      await syncToSeen();
      const text = (await status.textContent()) ?? '';
      const match = /(\d+) luciole/.exec(text);
      if (match && shadow.phase === 'playing' && Number(match[1]) !== shadow.lightsLeft) {
        rebuild();
        await syncToSeen();
      }
      lastSync = Date.now();
      lastTick = Date.now();
    }
    if (shadow.phase === 'playing') {
      const dir = botDirection(shadow);
      if (dir !== shadow.player.desired) {
        queueDirection(shadow, dir);
        log.push({ step: shadowSteps, dir });
        await swipe(dir as Direction);
      }
    }
    const elapsed = Math.min(0.1, (Date.now() - lastTick) / 1000);
    lastTick = Date.now();
    stepShadow(Math.round(elapsed / STEP));
    await page.waitForTimeout(30);
  }
  await expect(async () => {
    expect((await won.isVisible()) || (await lost.isVisible())).toBe(true);
  }).toPass({ timeout: 75_000, intervals: [300] });
};

export default play;
