// The two players of a game played in turn, as the capsule of a round shows them: the colours of their pieces, light then shade.

type Pair = readonly [light: string, shade: string];

const WOOD: readonly [Pair, Pair] = [['#fff6e2', '#dfc79a'], ['#7a4a2c', '#4d2a16']];
const BLUE: Pair = ['#5aa7e0', '#1b629c'];
const ORANGE: Pair = ['#f7a64a', '#b8650f'];

const SIDES: Readonly<Record<string, readonly [Pair, Pair]>> = { echecs: WOOD, dames: WOOD };

export const sidesOf = (id: string) => (Object.hasOwn(SIDES, id) ? SIDES[id] : [BLUE, ORANGE] as const);
