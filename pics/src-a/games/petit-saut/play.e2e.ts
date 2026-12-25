import { expect as shortly, test } from '@playwright/test';
import { settled } from '../../../e2e/driver';
import { allowed, ANSWER, follow, gameClock, LAST_LIMIT, limitPlay, TEST_LIMIT } from '../../../e2e/pace';
import { changedPixels, crop, decodePng, drawnShare, type Pixels } from '../../../e2e/pixels';
import type { PlayFullRound } from '../../../e2e/play';
import { type Area, FIELD, GIANT_ROUND, HERO_AREA, LONGEST_WAIT, ROUNDS } from './fullRound';

const expect = shortly.configure({ timeout: ANSWER });
/** The scene is looked at in as many columns and rows. */
const TILES = 3;

const share = (a: Pixels, b: Pixels) => changedPixels(a, b) / (a.width * a.height);

/**
 * Two rounds in 3D: the garden with the hedgehog in big pixels, then another world with another hero in the soft look. Each one
 * hops onto the first lane and waits there until the hero takes a break. That wait is limited in the time of the game, not of the clock:
 * a slow browser slows the game down. Between them, some hops as a giant, left from the pause.
 *
 * What a script can see of a picture: every part of the scene is drawn, it is not the 2D view that replaces a broken 3D, the hero
 * stands where it should, a hop moves the scene, and another world does not look like the first one. Whether it is pretty or well
 * lit needs eyes.
 */
const play: PlayFullRound = async ({ page, status, choose, start, tap }) => {
  test.setTimeout(TEST_LIMIT);
  /** For all the rounds. */
  const last = Date.now() + LAST_LIMIT;
  const board = page.locator('.stage .board');
  // Drawn in software by a busy computer, one picture was seen to take more than the 10 s of an action.
  const seen = async (area: Area) => crop(decodePng(await board.screenshot({ timeout: ANSWER })), area);
  const look = () => seen(FIELD);
  const heroIn = () => seen(HERO_AREA);
  /** The emptiest part of the scene: 0 when it has a single colour. */
  const emptiest = (scene: Pixels) => Math.min(...Array.from({ length: TILES * TILES }, (_, i) =>
    drawnShare(crop(scene, { x: (i % TILES) / TILES, y: Math.floor(i / TILES) / TILES, width: 1 / TILES, height: 1 / TILES }))));

  const scenes: Pixels[] = [];
  for (const [i, { choices, hero, hops }] of ROUNDS.entries()) {
    for (const label of choices) await choose(label);
    await start();
    // The shell goes on in 2D when 3D fails, with this news and no error.
    await expect(page.locator('.view-news'), 'the 3D view has failed').toHaveText('');

    let before: Pixels | null = null;
    for (const { when, tap: at } of hero) {
      await expect(status).toHaveText(when);
      // Only the second round shows the start before the heroes: the same place with the former hero.
      if (i > 0) before ??= await heroIn();
      await tap(at.x, at.y);
    }
    await expect(status).toHaveText(hops[0].when);
    if (before) {
      const former = before;
      await expect.poll(async () => share(former, await heroIn()), { message: 'the new hero is not seen at the start', timeout: ANSWER }).toBeGreaterThan(0.05);
    }
    await expect.poll(async () => emptiest(await look()), { message: 'a part of the scene is empty', timeout: ANSWER }).toBeGreaterThan(0.05);
    const scene = await look();
    for (const other of scenes) expect(share(other, scene), 'two worlds look the same').toBeGreaterThan(0.25);
    scenes.push(scene);

    await tap(hops[0].tap.x, hops[0].tap.y);
    await expect(status).toHaveText(hops[1].when);
    await expect.poll(async () => share(scene, await look()), { message: 'the scene does not follow the hero', timeout: ANSWER }).toBeGreaterThan(0.05);
    await tap(hops[1].tap.x, hops[1].tap.y);
    const over = limitPlay(await gameClock(page), allowed(LONGEST_WAIT), { last });
    await follow(over, () => page.locator('.end').isVisible(), (milliseconds) => page.waitForTimeout(milliseconds));
    await expect(page.getByRole('heading', { name: 'Partie terminée', exact: true })).toBeVisible();
    // The first lane, or the row before it when the hop ends in the water.
    await expect(page.locator('#end-message')).toHaveText(/Score\s: [12]\./);
    if (i > 0) continue;

    // The end panel has just appeared, and ignores a press that comes too soon. So does the panel of the pause.
    await settled(page);
    await page.getByRole('button', { name: 'Réglages', exact: true }).tap();
    for (const label of GIANT_ROUND.choices) await choose(label);
    await start();
    await expect(status).toHaveText(GIANT_ROUND.hops[0].when);
    // The creature takes much more room than the hero did in the same place.
    await expect.poll(async () => share(scene, await look()), { message: 'no giant is seen', timeout: ANSWER }).toBeGreaterThan(0.03);
    for (const { when, tap: at } of GIANT_ROUND.hops) {
      await expect(status).toHaveText(when);
      await tap(at.x, at.y);
    }
    await page.getByRole('button', { name: 'Pause', exact: true }).tap();
    await settled(page);
    await page.getByRole('button', { name: 'Quitter la partie', exact: true }).tap();
    await expect(board).toHaveCount(0);
  }
};

export default play;
