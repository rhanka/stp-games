import { expect, test } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';
import { createRandom } from '../../core/random';
import { advance, createTestContext } from '../../core/testing';
import module, { createGame } from './index';
import { createState, getFace } from './rules';

const { meta } = module;
/** The smallest grid, for one player: the choices that the game opens with. */
const CARDS = 12;

/** Finds the six pairs at the first try, in 3D: the cards are dealt again with the rules of the game, which says where each one is seen. */
const play: PlayFullRound = async ({ page, status, start, tap }) => {
  // Written by e2e/fixtures.ts, which gives this seed to the first round.
  const seed = test.info().annotations.find(({ type }) => type === 'seed')?.description;
  if (!seed) throw new Error('The seed of the round is not known');
  const faces = createState(createRandom(Number(seed)), { cardCount: CARDS, playerCount: 1 }).cards.map(({ faceId }) => faceId);
  const round = createGame(createTestContext({ meta, seed: Number(seed) }));
  advance(round, 3); // dealt, and the camera has sat down
  const places = faces.map((_, index) => round.centre(index));
  /** Again when nothing answered: a card may still be on its way to its place, or a pair on its way home over it. An open card ignores a touch. */
  const turn = (index: number, says: string) => expect(async () => {
    await tap(places[index].x / meta.view.width, places[index].y / meta.view.height);
    await expect(status).toContainText(says, { timeout: 3000 });
  }).toPass({ timeout: 20_000 });

  await start();
  await expect(status).toHaveText('Retourne une carte pour commencer.');
  for (const [found, face] of [...new Set(faces)].entries()) {
    const { name } = getFace(face);
    await turn(faces.indexOf(face), `${name[0].toUpperCase()}${name.slice(1)} ! Trouve la même carte.`);
    await turn(faces.lastIndexOf(face), found + 1 < CARDS / 2 ? 'trouvée !' : 'Bravo, toutes les paires en 6 essais.');
  }
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible();
};

export default play;
