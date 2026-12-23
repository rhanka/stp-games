/** The stories of the book, by lots: docs/HOP_STORIES.md. */
import type { Kit, MakeBook } from '../stories/kit';
import { first } from '../stories/first';
import { makeProps } from '../stories/props';
import { second } from '../stories/second';

const make: MakeBook = (kit: Kit) => {
  const props = makeProps(kit);
  const chapters = [first, second].map((chapter) => chapter(kit, props));
  return {
    stories: chapters.flatMap(({ stories }) => stories),
    things: { fr: chapters.flatMap(({ things }) => things.fr), en: chapters.flatMap(({ things }) => things.en) },
    toys: Object.assign({}, ...chapters.map(({ toys }) => toys)),
  };
};
export default make;
