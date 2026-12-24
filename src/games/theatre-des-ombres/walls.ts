/** The other shadows of the theatre: loaded while the round goes. Each one asks for another gesture: pick, slide the lamp, bring nearer to the wall, open and turn over. */
import { between, type Control, type Outline, type Point, seenFrom, type Solid, type Stage } from '../../shadows/shadow';
import { arc, bar, bars, board, round } from '../../shadows/solids';
import { both } from './stages';

const WALL = { left: -118, bottom: -26, width: 236, height: 152 };

// 1. The boat: pick what is missing

const basin = [round(0, 0, [[17, 0], [30, 20], [31, 22]], 0.6)];
const square = [board([[0, 0], [30, 0], [0, 46]], 0.7)];
export const sign = [bar([0, 0, 0], [0, 44, 0], 1.6), board([[1, 44], [18, 44], [18, 57], [1, 57]], 0.8)];
export const cane = [bar([0, 0, 0], [0, 30, 0], 1.8), ...bars(arc(-7, 30, 7, 0, Math.PI, 6), 1.8)];
export const closed = [bar([0, 0, 0], [0, 40, 0], 1.4), round(0, 0, [[1, 54], [5, 30], [2, 18]], 0.7)];
const PICKS = [{ solids: sign, at: [-2, 14, 40] }, { solids: closed, at: [-2, 14, 40] }, { solids: cane, at: [-2, 24, 40] }] as const;

export const boat: Stage = {
  controls: [{
    kind: 'pick', name: both('Ce que tu poses devant la lampe', 'What you put in front of the lamp'), draws: [sign, closed, cane],
    says: [both('Rien', 'Nothing'), both('La pancarte', 'The sign'), both('Le parapluie', 'The umbrella'), both('La canne', 'The cane')],
  }],
  scene: ([pick]) => ({ lamps: [[0, 40, 220]], things: [{ solids: basin, at: [0, -6, 40] }, { solids: square, at: [4, 22, 40] }, ...PICKS.slice(pick - 1, pick || 0)] }),
  wall: WALL,
  start: [0],
  goal: [1],
  shape: both('un bateau', 'a boat'),
  outline: both(
    'En bas, il y a une coque creuse. Au-dessus, à droite, il y a un grand triangle. À côté du triangle, un trait droit monte. Il finit par un carré.',
    'At the bottom is a hollow hull. Above it, on the right, is a large triangle. Beside the triangle, a straight line goes up. It ends with a square.',
  ),
  shade: ([pick]) => [
    both('Il y a la coque et le triangle. À côté, il n’y a rien.', 'There are the hull and the triangle. Beside them, there is nothing.'),
    both('L’ombre est un trait droit, avec un carré en haut.', 'The shadow is a straight line, with a square at the top.'),
    both('Le haut de l’ombre est pointu. Il faut un carré.', 'The top of the shadow is pointed. It takes a square.'),
    both('Le haut de l’ombre est courbe. Il faut un carré.', 'The top of the shadow is curved. It takes a square.'),
  ][pick],
};

// 2. The swan: slide the lamp from left to right

const duster = [bar([0, 0, 0], [12, 6, 0], 1.4), bar([14, 8, 0], [26, 14, 0], 5, 8, 0.75)];
const ALONG = [-75, -40, -5, 30, 65];

/** With its tail for the older ones. */
export const swan = (tail: boolean): Stage => ({
  controls: [{
    kind: 'slide', name: both('La lampe', 'The lamp'), ends: [both('À gauche', 'Left'), both('À droite', 'Right')],
    says: [both('Tout à gauche.', 'Far left.'), both('À gauche.', 'Left.'), both('Au milieu.', 'In the middle.'), both('À droite.', 'Right.'), both('Tout à droite.', 'Far right.')],
  }],
  scene: ([lamp]) => ({
    lamps: [[between(ALONG, lamp), 40, 220]],
    things: [{ solids: basin, at: [16, 4, 25] }, { solids: cane, at: [8, 28, 105] }, ...(tail ? [{ solids: duster, at: [34, 16, 60] as Point }] : [])],
  }),
  wall: WALL,
  start: [0],
  goal: [3],
  shape: both('un cygne', 'a swan'),
  outline: tail
    ? both('En bas, il y a un corps creux. À gauche du corps, un long cou monte. Il se courbe vers la gauche. À droite, une plume se lève.', 'At the bottom is a hollow body. At the left of the body, a long neck goes up. It bends to the left. On the right, a feather rises.')
    : both('En bas, il y a un corps creux. À gauche du corps, un long cou monte. Il se courbe vers la gauche.', 'At the bottom is a hollow body. At the left of the body, a long neck goes up. It bends to the left.'),
  shade: ([lamp]) => [
    both('Le cou est loin à droite du corps.', 'The neck is far to the right of the body.'),
    both('Le cou est à droite du corps.', 'The neck is at the right of the body.'),
    both('Le cou est au milieu du corps.', 'The neck is in the middle of the body.'),
    both('Le cou est au bord gauche du corps.', 'The neck is at the left edge of the body.'),
    both('Le cou est trop à gauche. Il ne touche plus le corps.', 'The neck is too far to the left. It does not touch the body any more.'),
  ][lamp],
});

// 3. The fish: two lamps, and only what both shadows cover counts

const plate = [board(arc(0, 0, 22, 0, 2 * Math.PI, 24), 0.8)];
const fan = [board([[0, 0], [24, -19], [24, 19]], 0.6)];
const AWAY = [10, 30, 50, 75, 100];
const nearness: Control['says'] = [both('Contre le mur.', 'Against the wall.'), both('Près du mur.', 'Near the wall.'), both('Au milieu.', 'Half way.'), both('Près de toi.', 'Near you.'), both('Tout près de toi.', 'Very near you.')];
const ends: Control['ends'] = [both('Le mur', 'The wall'), both('Toi', 'You')];

export const fish: Stage = {
  controls: [
    { kind: 'slide', name: both('L’assiette', 'The plate'), draws: [plate], says: nearness, ends },
    { kind: 'slide', name: both('L’éventail', 'The fan'), draws: [fan], says: nearness.slice(0, 3), ends },
  ],
  // The red one above, the blue one below.
  scene: ([dish, wing]) => ({ lamps: [[0, 90, 220], [0, -10, 220]], things: [{ solids: plate, at: [-14, 40, between(AWAY, dish)] }, { solids: fan, at: [12, 40, between(AWAY, wing)] }] }),
  wall: WALL,
  start: [4, 2],
  goal: [2, 0],
  shape: both('un poisson', 'a fish'),
  outline: both('À gauche, il y a une amande couchée. À droite, il y a un triangle. Sa pointe touche presque l’amande.', 'On the left is an almond lying down. On the right is a triangle. Its point nearly touches the almond.'),
  shade: ([dish, wing], control) => (control
    ? [both('Le noir de l’éventail est un grand triangle.', 'The black of the fan is a large triangle.'), both('Le noir de l’éventail est un triangle plus petit.', 'The black of the fan is a smaller triangle.'), both('Le noir de l’éventail est un petit triangle, trop à droite.', 'The black of the fan is a small triangle, too far to the right.')]
    : [both('Le noir de l’assiette est presque un rond entier.', 'The black of the plate is almost a whole circle.'), both('Le noir de l’assiette est un rond aplati.', 'The black of the plate is a flattened circle.'), both('Le noir de l’assiette est une amande couchée.', 'The black of the plate is an almond lying down.'), both('Le noir de l’assiette est une amande très fine.', 'The black of the plate is a very thin almond.')]
  )[control ? wing : dish] ?? (control
    ? both('Les deux ombres de l’éventail sont séparées. Il n’y a pas de noir.', 'The two shadows of the fan are apart. There is no black.')
    : both('Les deux ombres de l’assiette sont séparées. Il n’y a pas de noir.', 'The two shadows of the plate are apart. There is no black.')),
};

// 4. The sun: open the umbrella, then turn it over. The other half is painted on the wall.

const DOME = 27;
const deep = (y: number) => Math.sqrt(Math.max(0, DOME * DOME - y * y)) * 0.9;
const dome: Solid = { tone: 0.72, points: arc(0, 0, DOME, -Math.PI / 2, Math.PI / 2, 14).flatMap(([x, y]): Point[] => [[x, y, 0], [x * 0.2, y, deep(y)], [x * 0.2, y, -deep(y)]]) };
const opened = [...arc(0, 0, 36, -Math.PI / 2, Math.PI / 2, 6).map((end) => bar([0, 0, 0], end, 1.2)), dome, bar([0, 0, 0], [-22, 0, 0], 1.4)];
const lying = [bar([-22, 0, 0], [0, 0, 0], 1.4), bar([0, 0, 0], [30, 0, 0], 4, 1, 0.7)];
const painted: Outline[] = [
  arc(0, 40, 38, Math.PI / 2, 1.5 * Math.PI, 16).map(([x, y]) => [x, y] as const),
  ...arc(0, 40, 51, Math.PI / 2, 1.5 * Math.PI, 6).flatMap((end) => seenFrom([0, 40, 1e6], { solids: [bar([0, 40, 0], end, 1.7)], at: [0, 0, 0] })).map(({ outline }) => outline),
];

export const sun: Stage = {
  controls: [
    { kind: 'switch', name: both('Le parapluie', 'The umbrella'), says: [both('Ouvrir le parapluie', 'Open the umbrella'), both('Fermer le parapluie', 'Close the umbrella')] },
    { kind: 'switch', name: both('Le côté', 'The side'), says: [both('Le retourner', 'Turn it over'), both('Le retourner', 'Turn it over')] },
  ],
  scene: ([open, side]) => ({ lamps: [[0, 40, 220]], things: [{ solids: open ? opened : lying, at: [0, 40, 64], turn: side ? 0 : 4 }], painted }),
  wall: WALL,
  start: [0, 0],
  goal: [1, 1],
  shape: both('un soleil', 'a sun'),
  outline: both('C’est un grand rond, avec des traits tout autour. La moitié gauche est déjà peinte.', 'It is a large circle, with lines all around. The left half is already painted.'),
  shade: ([open, side]) => (open
    ? side ? both('L’ombre est un demi-rond à droite, avec des traits.', 'The shadow is half a circle on the right, with lines.') : both('L’ombre est un demi-rond à gauche, avec des traits. Elle tombe sur la moitié peinte.', 'The shadow is half a circle on the left, with lines. It falls on the painted half.')
    : side ? both('L’ombre est un trait fin. Sa pointe est à droite.', 'The shadow is a thin line. Its tip is on the right.') : both('L’ombre est un trait fin. Sa pointe est à gauche.', 'The shadow is a thin line. Its tip is on the left.')),
};

export const walls = { boat, swan: swan(true), cygnet: swan(false), fish, sun };
