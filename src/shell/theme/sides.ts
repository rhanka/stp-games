// The two players of a game played in turn, as the capsule of a round shows them: the colours of their pieces, light then shade.
// Both stand out on the dark ground of who plays, at 3:1 or more: sides.test.ts.

type Pair = readonly [light: string, shade: string];

/** The dark wood is lighter than that of the pieces: it is seen on a dark ground. */
const WOOD: readonly [Pair, Pair] = [['#fff6e2', '#dfc79a'], ['#b57a52', '#9f6a46']];
/** The colours of the pieces that the canvas draws, in src/gl/wood.ts: the shade of the pawn is the very face of the disc. */
const RED: Pair = ['#f0705c', '#d8412c'];
const YELLOW: Pair = ['#ffdc7d', '#f6bb35'];
const BLUE: Pair = ['#5aa7e0', '#4a90c6'];
const ORANGE: Pair = ['#f7a64a', '#b8650f'];
/** The dark side starts. */
const DARK_FIRST: readonly [Pair, Pair] = [WOOD[1], WOOD[0]];
const SIDES: Readonly<Record<string, readonly [Pair, Pair]>> = { echecs: WOOD, dames: WOOD, reversi: DARK_FIRST, 'aligne-4': [RED, YELLOW], moulin: DARK_FIRST, renard: [['#f59a5a', '#dc6420'], ['#fafcff', '#c9d6e4']], mare: [['#7ed07f', '#3f9a48'], ['#ff9a5e', '#e2622a']] };

/** A game without pieces of two colours, such as `paires`, has the general ones. */
export const sidesOf = (id: string) => (Object.hasOwn(SIDES, id) ? SIDES[id] : [BLUE, ORANGE] as const);
