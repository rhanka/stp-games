import { expect, test } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';
import { createRandom } from '../../core/random';
import { createState, getFace, layoutBoard } from './rules';

const VIEW = { width: 360, height: 640 };
/** The smallest grid, for one player: the choices that the game opens with. */
const CARDS = 12;

/** Finds the six pairs at the first try: the cards are dealt again with the rules of the game. */
const play: PlayFullRound = async ({ page, status, start, tap }) => {
  // Written by e2e/fixtures.ts, which gives this seed to the first round.
  const seed = test.info().annotations.find(({ type }) => type === 'seed')?.description;
  if (!seed) throw new Error('The seed of the round is not known');
  const faces = createState(createRandom(Number(seed)), { cardCount: CARDS, playerCount: 1 }).cards.map(({ faceId }) => faceId);
  const { cards } = layoutBoard(CARDS, VIEW.width, VIEW.height);
  const turn = (index: number) => {
    const { x, y, width, height } = cards[index];
    return tap((x + width / 2) / VIEW.width, (y + height / 2) / VIEW.height);
  };

  await start();
  await expect(status).toHaveText('Retourne une carte pour commencer.');
  for (const [found, face] of [...new Set(faces)].entries()) {
    const { name } = getFace(face);
    await turn(faces.indexOf(face));
    await expect(status).toHaveText(`${name[0].toUpperCase()}${name.slice(1)} ! Trouve la même carte.`);
    await turn(faces.lastIndexOf(face));
    await expect(status).toContainText(found + 1 < CARDS / 2 ? 'trouvée !' : 'Bravo, toutes les paires en 6 essais.');
  }
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible();
};

export default play;
