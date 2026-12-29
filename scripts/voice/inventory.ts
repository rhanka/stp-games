import histoires from '../../src/games/ecris-et-hop/parts/histoires';
import { clipFile, model, servedPath, voices } from '../../src/voice/hop';
import { whole } from '../../src/games/ecris-et-hop/stories/kit';
import { frenchLines } from '../../src/games/ecris-et-hop/voice';
import { joined, partsOf, THINGS, TRAYS } from '../../src/games/ecris-et-hop/words';

export { model, servedPath, voices };
export const locale = 'fr';
export const game = 'ecris-et-hop';

export function inventory() {
  const books = whole(histoires);
  const stories = books.flatMap((book) => book.stories);
  const things = [...THINGS.fr, ...books.flatMap((book) => book.things.fr)];
  const helpful = new Set([...TRAYS.fr, ...stories.map(({ trays }) => trays.fr)].flatMap(({ helps }) => helps.map((word) => joined(partsOf(word)))));
  const { fixed, thought } = frenchLines();
  const lines = [...new Set([
    ...fixed,
    ...stories.map(({ told }) => told.fr[0]),
    ...things.filter(({ word }) => helpful.has(word)).flatMap(thought),
  ])].sort();
  const rows = lines.map((input) => {
    const files = { julien: clipFile(input, 'julien'), lea: clipFile(input, 'lea') };
    return { input, characters: [...input].length, files };
  });
  if (new Set(rows.map(({ files }) => files.julien)).size !== rows.length) throw new Error('Two French sentences share a recording filename.');
  return rows;
}
