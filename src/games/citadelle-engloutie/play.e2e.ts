import type { PlayFullRound } from '../../../e2e/play';

/** The first room alone, by a blind hand: some steps to the right, down over the edge by the hands, a step back, and again. Milliseconds of each press. */
const HAND = [['ArrowRight', 420], ['ArrowDown', 260], ['ArrowLeft', 160], ['ArrowDown', 260], ['ArrowRight', 180], ['ArrowUp', 60]] as const;

const play: PlayFullRound = async ({ choose, start, page, untilEnd }) => {
  await choose('Le seuil');
  await start();
  await untilEnd((turn) => { const [key, delay] = HAND[turn % HAND.length]; return page.keyboard.press(key, { delay }); }, { timeout: 60_000, interval: 150 });
};

export default play;
