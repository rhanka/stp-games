import { expect, it } from 'vitest';
import type { Brush, FlatView } from '../flat';
import { hex } from '../kit';
import { twentyThousandLeaguesFlat } from './twenty-thousand-leagues.flat';

const table = twentyThousandLeaguesFlat();
/** The end of the red needle, and whether the blue of the deep covers what is around the table. */
function look(step: number, told = false) {
  const view: FlatView = { hit: () => 0, on: () => true, carrier: 0, step, told };
  const lines: number[][] = [], covers: number[] = [];
  const brush: Brush = {
    disc: () => {}, line: (x1, z1, x2, z2, _, color) => { if (String(color) === String(hex('d8361f'))) lines.push([x1, z1, x2, z2]); },
    poly: ([x]) => { if (x <= -40) covers.push(x); },
  };
  table.behind!(brush, view);
  table.things!(brush, view);
  expect(lines).toHaveLength(1);
  const [[x1, z1, x2, z2]] = lines;
  return { needle: [x2 - x1, z2 - z1].map((n) => +n.toFixed(2)), deep: covers.length > 0 };
}

it('goes down with the story, as in 3D, and comes back to the light at its end', () => {
  const [lagoon, wonders, squid, whirl, end] = [look(0), look(1), look(2), look(3), look(3, true)];
  expect([lagoon, wonders, squid, whirl, end].map(({ deep }) => deep)).toEqual([false, true, true, true, false]);
  // From the left, over the top, to the right.
  expect(lagoon.needle[0]).toBeLessThan(-0.7);
  expect(wonders.needle[1]).toBeLessThan(-0.5);
  expect(squid.needle[0]).toBeGreaterThan(0.7);
  expect(whirl).toEqual(squid);
  expect(end).toEqual(lagoon);
});
