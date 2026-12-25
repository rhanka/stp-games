import type { PlayFullRound } from '../../../e2e/play';

/** The first room alone: to the right over the gap, down to the lower floor, then to the way out. */
const play: PlayFullRound = async ({ choose, start, page, untilEnd }) => {
  await choose('Le seuil');
  await start();
  await page.keyboard.down('ArrowRight');
  await untilEnd(() => page.keyboard.press('Space', { delay: 60 }), { timeout: 60_000, interval: 900 });
  await page.keyboard.up('ArrowRight');
};

export default play;
