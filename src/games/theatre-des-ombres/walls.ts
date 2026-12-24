/** The other shadows of the theatre: loaded while the round goes. Each one asks for another gesture: pick, slide the lamp, bring nearer to the wall, open and turn over. */
import { between, type Control, type Outline, type Point, seenFrom, type Solid, type Stage } from '../../shadows/shadow';
import { arc, bar, bars, board, round } from '../../shadows/solids';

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
    kind: 'pick', name: { fr: 'Ce que tu poses devant la lampe', en: 'What you put in front of the lamp' }, draws: [sign, closed, cane],
    says: [{ fr: 'Rien', en: 'Nothing' }, { fr: 'La pancarte', en: 'The sign' }, { fr: 'Le parapluie', en: 'The umbrella' }, { fr: 'La canne', en: 'The cane' }],
  }],
  scene: ([pick]) => ({ lamps: [[0, 40, 220]], things: [{ solids: basin, at: [0, -6, 40] }, { solids: square, at: [4, 22, 40] }, ...PICKS.slice(pick - 1, pick || 0)] }),
  wall: WALL,
  start: [0],
  goal: [1],
  shape: { fr: 'un bateau', en: 'a boat' },
  outline: { fr: 'En bas, il y a une coque creuse. Au-dessus, à droite, il y a un grand triangle. À côté du triangle, un trait droit monte. Il finit par un carré.', en: 'At the bottom is a hollow hull. Above it, on the right, is a large triangle. Beside the triangle, a straight line goes up. It ends with a square.' },
  shade: ([pick]) => [
    { fr: 'Il y a la coque et le triangle. À côté, il n’y a rien.', en: 'There are the hull and the triangle. Beside them, there is nothing.' },
    { fr: 'L’ombre est un trait droit, avec un carré en haut.', en: 'The shadow is a straight line, with a square at the top.' },
    { fr: 'Le haut de l’ombre est pointu. Il faut un carré.', en: 'The top of the shadow is pointed. It takes a square.' },
    { fr: 'Le haut de l’ombre est courbe. Il faut un carré.', en: 'The top of the shadow is curved. It takes a square.' },
  ][pick],
};

// 2. The swan: slide the lamp from left to right

const duster = [bar([0, 0, 0], [12, 6, 0], 1.4), bar([14, 8, 0], [26, 14, 0], 5, 8, 0.75)];
const ALONG = [-75, -40, -5, 30, 65];

/** With its tail for the older ones. */
export const swan = (tail: boolean): Stage => ({
  controls: [{
    kind: 'slide', name: { fr: 'La lampe', en: 'The lamp' }, ends: [{ fr: 'À gauche', en: 'Left' }, { fr: 'À droite', en: 'Right' }],
    says: [{ fr: 'Tout à gauche.', en: 'Far left.' }, { fr: 'À gauche.', en: 'Left.' }, { fr: 'Au milieu.', en: 'In the middle.' }, { fr: 'À droite.', en: 'Right.' }, { fr: 'Tout à droite.', en: 'Far right.' }],
  }],
  scene: ([lamp]) => ({
    lamps: [[between(ALONG, lamp), 40, 220]],
    things: [{ solids: basin, at: [16, 4, 25] }, { solids: cane, at: [8, 28, 105] }, ...(tail ? [{ solids: duster, at: [34, 16, 60] as Point }] : [])],
  }),
  wall: WALL,
  start: [0],
  goal: [3],
  shape: { fr: 'un cygne', en: 'a swan' },
  outline: tail
    ? { fr: 'En bas, il y a un corps creux. À gauche du corps, un long cou monte. Il se courbe vers la gauche. À droite, une plume se lève.', en: 'At the bottom is a hollow body. At the left of the body, a long neck goes up. It bends to the left. On the right, a feather rises.' }
    : { fr: 'En bas, il y a un corps creux. À gauche du corps, un long cou monte. Il se courbe vers la gauche.', en: 'At the bottom is a hollow body. At the left of the body, a long neck goes up. It bends to the left.' },
  shade: ([lamp]) => [
    { fr: 'Le cou est loin à droite du corps.', en: 'The neck is far to the right of the body.' },
    { fr: 'Le cou est à droite du corps.', en: 'The neck is at the right of the body.' },
    { fr: 'Le cou est au milieu du corps.', en: 'The neck is in the middle of the body.' },
    { fr: 'Le cou est au bord gauche du corps.', en: 'The neck is at the left edge of the body.' },
    { fr: 'Le cou est trop à gauche. Il ne touche plus le corps.', en: 'The neck is too far to the left. It does not touch the body any more.' },
  ][lamp],
});

// 3. The fish: two lamps, and only what both shadows cover counts

const plate = [board(arc(0, 0, 22, 0, 2 * Math.PI, 24), 0.8)];
const fan = [board([[0, 0], [24, -19], [24, 19]], 0.6)];
const AWAY = [10, 30, 50, 75, 100];
const nearness: Control['says'] = [{ fr: 'Contre le mur.', en: 'Against the wall.' }, { fr: 'Près du mur.', en: 'Near the wall.' }, { fr: 'Au milieu.', en: 'Half way.' }, { fr: 'Près de toi.', en: 'Near you.' }, { fr: 'Tout près de toi.', en: 'Very near you.' }];
const ends: Control['ends'] = [{ fr: 'Le mur', en: 'The wall' }, { fr: 'Toi', en: 'You' }];

export const fish: Stage = {
  controls: [
    { kind: 'slide', name: { fr: 'L’assiette', en: 'The plate' }, draws: [plate], says: nearness, ends },
    { kind: 'slide', name: { fr: 'L’éventail', en: 'The fan' }, draws: [fan], says: nearness.slice(0, 3), ends },
  ],
  // The red one above, the blue one below.
  scene: ([dish, wing]) => ({ lamps: [[0, 90, 220], [0, -10, 220]], things: [{ solids: plate, at: [-14, 40, between(AWAY, dish)] }, { solids: fan, at: [12, 40, between(AWAY, wing)] }] }),
  wall: WALL,
  start: [4, 2],
  goal: [2, 0],
  shape: { fr: 'un poisson', en: 'a fish' },
  outline: { fr: 'À gauche, il y a une amande couchée. À droite, il y a un triangle. Sa pointe touche presque l’amande.', en: 'On the left is an almond lying down. On the right is a triangle. Its point nearly touches the almond.' },
  shade: ([dish, wing], control) => (control
    ? [{ fr: 'Le noir de l’éventail est un grand triangle.', en: 'The black of the fan is a large triangle.' }, { fr: 'Le noir de l’éventail est un triangle plus petit.', en: 'The black of the fan is a smaller triangle.' }, { fr: 'Le noir de l’éventail est un petit triangle, trop à droite.', en: 'The black of the fan is a small triangle, too far to the right.' }]
    : [{ fr: 'Le noir de l’assiette est presque un rond entier.', en: 'The black of the plate is almost a whole circle.' }, { fr: 'Le noir de l’assiette est un rond aplati.', en: 'The black of the plate is a flattened circle.' }, { fr: 'Le noir de l’assiette est une amande couchée.', en: 'The black of the plate is an almond lying down.' }, { fr: 'Le noir de l’assiette est une amande très fine.', en: 'The black of the plate is a very thin almond.' }]
  )[control ? wing : dish] ?? (control
    ? { fr: 'Les deux ombres de l’éventail sont séparées. Il n’y a pas de noir.', en: 'The two shadows of the fan are apart. There is no black.' }
    : { fr: 'Les deux ombres de l’assiette sont séparées. Il n’y a pas de noir.', en: 'The two shadows of the plate are apart. There is no black.' }),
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
    { kind: 'switch', name: { fr: 'Le parapluie', en: 'The umbrella' }, says: [{ fr: 'Ouvrir le parapluie', en: 'Open the umbrella' }, { fr: 'Fermer le parapluie', en: 'Close the umbrella' }] },
    { kind: 'switch', name: { fr: 'Le côté', en: 'The side' }, says: [{ fr: 'Le retourner', en: 'Turn it over' }, { fr: 'Le retourner', en: 'Turn it over' }] },
  ],
  scene: ([open, side]) => ({ lamps: [[0, 40, 220]], things: [{ solids: open ? opened : lying, at: [0, 40, 64], turn: side ? 0 : 4 }], painted }),
  wall: WALL,
  start: [0, 0],
  goal: [1, 1],
  shape: { fr: 'un soleil', en: 'a sun' },
  outline: { fr: 'C’est un grand rond, avec des traits tout autour. La moitié gauche est déjà peinte.', en: 'It is a large circle, with lines all around. The left half is already painted.' },
  shade: ([open, side]) => (open
    ? side ? { fr: 'L’ombre est un demi-rond à droite, avec des traits.', en: 'The shadow is half a circle on the right, with lines.' } : { fr: 'L’ombre est un demi-rond à gauche, avec des traits. Elle tombe sur la moitié peinte.', en: 'The shadow is half a circle on the left, with lines. It falls on the painted half.' }
    : side ? { fr: 'L’ombre est un trait fin. Sa pointe est à droite.', en: 'The shadow is a thin line. Its tip is on the right.' } : { fr: 'L’ombre est un trait fin. Sa pointe est à gauche.', en: 'The shadow is a thin line. Its tip is on the left.' }),
};

export const walls = { boat, swan: swan(true), cygnet: swan(false), fish, sun };
