import { expect } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';

const COLUMNS = 7;
const ROWS = 11;
/** Share of the canvas above the buttons. */
const BOARD = 0.87;

/**
 * The smallest board in 3D, with pictures. The script does not know where the tiles are: it taps a grid of points and reads the names in
 * the status. Each picture is there twice, so the second time a name comes up, the pair is known.
 */
const play: PlayFullRound = async ({ page, status, choose, start, tap }) => {
  await choose('Nid, 24 tuiles');
  await choose('3D');
  await start();
  const end = page.getByRole('heading', { name: 'Gagné', exact: true });
  const points = Array.from({ length: COLUMNS * ROWS }, (_, i) => [((i % COLUMNS) + 0.5) / COLUMNS, ((Math.floor(i / COLUMNS) + 0.5) / ROWS) * BOARD] as const);
  const seen = new Map<string, readonly [number, number]>();
  const read = async (point: readonly [number, number]) => {
    await tap(...point);
    return (await status.textContent()) ?? '';
  };
  for (let round = 0; round < 12 && !(await end.isVisible()); round++) {
    for (const point of points) {
      const text = await read(point);
      if (text.startsWith('La table est vide')) break;
      if (!text.endsWith('son double ?')) continue;
      const before = seen.get(text);
      // Either the twin, or the same tile seen from another point: then nothing leaves, and the walk goes on.
      if (before && /^(Bravo|La table)/.test(await read(before))) seen.delete(text);
      else seen.set(text, point);
    }
  }
  await expect(end).toBeVisible();
};

export default play;
