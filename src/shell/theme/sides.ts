// The two players of a game played in turn, as the capsule of a round shows them: the colours of their pieces, light then shade.
// Both stand out on the dark ground of who plays, at 3:1 or more: sides.test.ts.

type Pair = readonly [light: string, shade: string];

/** The dark wood is lighter than that of the pieces: it is seen on a dark ground. */
const WOOD: readonly [Pair, Pair] = [['#fff6e2', '#dfc79a'], ['#b57a52', '#9f6a46']];
const BLUE: Pair = ['#5aa7e0', '#4a90c6'];
const ORANGE: Pair = ['#f7a64a', '#b8650f'];
/** The very colours that the canvas reads for `theme.pieces`: the pawns follow the discs, by day and in the evening. The shade is the colour itself. */
const disc = (color: string): Pair => [`color-mix(in srgb, ${color}, #fff 25%)`, color];
const DISCS: readonly [Pair, Pair] = [disc('var(--st-semantic-data-category1)'), disc('var(--st-semantic-data-category2)')];

const SIDES: Readonly<Record<string, readonly [Pair, Pair]>> = { echecs: WOOD, dames: WOOD, reversi: DISCS, 'aligne-4': DISCS };

/** A game without pieces of two colours, such as `paires`, has the general ones. */
export const sidesOf = (id: string) => (Object.hasOwn(SIDES, id) ? SIDES[id] : [BLUE, ORANGE] as const);
