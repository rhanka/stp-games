/** A table that nobody has drawn yet: bare walls on a bare floor. For the tests: a player only gets the tables of tables/ready.ts. */
import { NEUTRAL } from '../../../gl3d/moods';
import { plainWalls } from '../cabinet';
import { arcOf, hex, type Pen } from '../kit';
import type { World } from '../physics';
import type { Scenery } from './types';

const colors = {
  body: 'varnish', quiet: hex('a07a55'),
  wood: hex('4a2b1e'), brass: hex('dba94e'), shoulder: hex('6b3f28'), wall: hex('7a4b2a'), sling: hex('1f5560'), rope: hex('e6d3a4'),
  flipper: hex('b52f24'), band: hex('f3e6cc'), apron: hex('6b3f28'),
} as const;

export const plain = (world: World): Scenery => ({
  mood: NEUTRAL, lamps: [], trail: hex('ff8a2a'), colors, parts: [],
  floor(p) {
    p.fill([...arcOf([0, 5], 5, 180, 0, 40), [5, 21.4], [-5, 21.4]], hex('d8b27a'), [0, 8]);
  },
  still: (w: Pen) => plainWalls(w, world, { colors }),
  draw() {},
  icon() {},
  settled: () => 0,
});
