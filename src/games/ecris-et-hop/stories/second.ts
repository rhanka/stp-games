/** Seven more: the knight, the soup, the kite, the letter, the whale, the robot and the train. docs/HOP_STORIES.md */
import type { Toy } from '../../../gl3d/toys/toy';
import type { Book } from '../book';
import type { Kit } from './kit';
import type { Props } from './props';

export const second = ([add, arc, ball, bar, bird, block, bounce, cone, createToy, done, DOT, ended, eye, fret, give, HALF, joy,, part,, range, rider, rod, scene, smile, sway, things, TOYS, tray, turns, tyres, wheel]: Kit, [, BOOT, SEA,,, SUN]: Props): Book => {
  const lemon = (paint: 'yellow' | 'green') => createToy(ball(paint, 0, 0.5, 0, 1.2, 0.9, 0.9), ball(paint, -0.6, 0.5, 0, 0.3, 0.25, 0.25), ball(paint, 0.6, 0.5, 0, 0.3, 0.25, 0.25), ball('leaf', 0.5, 0.9, 0, 0.45, 0.2, 0.15, 0.5), ball('white', -0.3, 0.7, 0.35, 0.25, 0.15, 0.1, 0.4));
  /** Salt or pepper: what falls out of it is of the colour of its top. */
  const shaker = (top: 'grey' | 'red', letter: readonly ReturnType<typeof block>[]) => createToy(rod('white', 0, 0.5, 0, 0.7, 0.9), ball(top, 0, 1, 0, 0.8, 0.55, 0.8), range(3, (i) => ball('ink', -0.2 + i * 0.2, 1.2 - (i % 2) * -0.04, 0.1, 0.08)), rod(top, 0, 0.08, 0, 0.8, 0.15), letter);

  const toys: Record<string, Toy> = {
    // For the chick and the ghost: see start.ts.
    balloon: createToy(bar('ink', 0, 0, 0.05, 0.6, 0, 0.035), ball('red', 0, 1.15, 0, 1, 1.15, 1), cone('red', 0, 0.55, 0, 0.2, 0.15)),
    candle: createToy(rod('brass', 0, 0.06, 0, 0.95, 0.1), rod('cream', 0, 0.55, 0, 0.4, 0.9), rod('ink', 0, 1.05, 0, 0.05, 0.15), ball('orange', 0, 1.3, 0, 0.35, 0.55, 0.3), ball('yellow', 0, 1.25, 0.06, 0.2, 0.35, 0.25), bar('brass', 0.45, 0.1, 0.6, 0.25, 0, 0.1)),
    horse: createToy(
      ball('walnut', 0.1, 0.8, 0, 1.1, 0.6, 0.6), [[-0.3, 0.15], [-0.3, -0.15], [0.45, 0.15], [0.45, -0.15]].map(([x, z]) => [rod('walnut', x, 0.35, z, 0.2, 0.7), rod('ink', x, 0.07, z, 0.23, 0.15)]).flat(), bar('walnut', -0.3, 0.9, -0.6, 1.4, 0, 0.35),
      ball('walnut', -0.7, 1.4, 0, 0.6, 0.35, 0.35, 0.5), ball('cream', -0.9, 1.3, 0, 0.25, 0.25, 0.3), range(4, (i) => ball('ink', -0.45 + i * 0.09, 1.6 - i * 0.2, 0, 0.25, 0.25, 0.2)), eye(-0.7, 1.5, 0.15, 0.15), cone('walnut', -0.55, 1.7, 0.08, 0.15, 0.25), bar('ink', 0.6, 0.9, 0.7, 0.45, 0, 0.15),
      block('red', 0.08, 1.1, 0, 0.4, 0.15, 0.6, 0.06),
    ),
    plank: createToy(bar('wood', -0.8, 0.25, 0.8, 0.8, 0, 0.35), bar('pine', -0.7, 0.3, 0.5, 0.7, 0.15, 0.05), bar('pine', -0.4, 0.3, 0.7, 0.6, 0.15, 0.05), ball('grey', -0.7, 0.3, 0.15, 0.1), ball('grey', 0.7, 0.7, 0.15, 0.1)),
    lemon: lemon('yellow'),
    lime: lemon('green'),
    // 1.257: a fifth of a turn.
    tomato: createToy(ball('red', 0, 0.5, 0, 1.1, 0.9, 1), range(5, (i) => ball('leaf', Math.cos(i * 1.257) * 0.2, 0.9, Math.sin(i * 1.257) * 0.2, 0.35, 0.1, 0.15, i % 2 ? 0.3 : -0.3)), rod('green', 0, 1, 0, 0.1, 0.25)),
    pepper: shaker('red', range(5, (i) => ball('ink', -0.2 + i * 0.1, 0.35 + (i % 2) * 0.2, 0.35, 0.09))),
    salt: shaker('grey', [block('blue', 0, 0.5, 0.35, 0.35, 0.35, 0.06, 0.03)]),
    corn: createToy(ball('yellow', 0, 0.8, 0, 0.6, 1.4, 0.6), range(12, (i) => ball('orange', -0.15 + (i % 3) * 0.15, 0.6 + Math.floor(i / 3) * 0.2, 0.25 - (i % 3 === 1 ? -0.03 : 0.02), 0.1)), ball('leaf', -0.3, 0.45, 0.1, 0.3, 0.9, 0.4, 0.35), ball('green', 0.3, 0.45, 0.1, 0.3, 0.9, 0.4, -0.35)),
    glue: createToy(block('white', 0, 0.5, 0, 0.6, 1, 0.5, 0.15), block('blue', 0, 0.5, 0.02, 0.63, 0.4, 0.5, 0.03), rod('orange', 0, 1, 0, 0.35, 0.15), cone('orange', 0, 1.3, 0, 0.3, 0.45), ball('white', 0.15, 1.5, 0.02, 0.15, 0.25, 0.15)),
    tape: createToy(wheel('red', 0, 0.6, 0, 1.2, 0.35), wheel('cream', 0, 0.6, 0.02, 0.7, 0.35), wheel('ink', 0, 0.6, 0.04, 0.5, 0.35), bar('red', 0.1, 0.06, 1, 0.06, 0, 0.1), bar('red', 0.8, 0.1, 1, 0.1, 0.02, 0.06)),
    string: createToy(rod('walnut', 0, 0.08, 0, 0.9, 0.15), rod('walnut', 0, 1.1, 0, 0.9, 0.15), rod('pine', 0, 0.6, 0, 0.7, 0.9), range(5, (i) => bar(i % 2 ? 'wood' : 'walnut', -0.35, 0.3 + i * 0.15, 0.35, 0.35 + i * 0.15, 0.35, 0.05)), bar('pine', 0.35, 0.35, 0.7, 0.1, 0.2, 0.07), bar('pine', 0.7, 0.1, 1, 0.2, 0.2, 0.07)),
    bird: bird('grey', 'white'),
    plane: createToy(ball('red', 0, 0.7, 0, 1.7, 0.5, 0.5), ball('yellow', -0.02, 0.6, 0.35, 0.5, 0.15, 0.9), cone('red', 0.7, 1, 0, 0.35, 0.5, -0.4), ball('blue', -0.3, 0.9, 0, 0.4, 0.3, 0.35), wheel('ink', -0.2, 0.25, 0.2, 0.25, 0.1), bar('ink', -0.2, 0.3, -0.1, 0.55, 0.2, 0.06), ball('brass', -0.9, 0.7, 0, 0.2), ball('cream', -0.9, 0.7, 0, 0.1, 0.9, 0.1), range(3, (i) => ball('white', 0.06 + i * 0.2, 0.8, 0.25, 0.15, 0.15, 0.05))),
    rocket: createToy(rod('white', 0, 0.8, 0, 0.6, 0.9), cone('red', 0, 1.5, 0, 0.6, 0.6), wheel('red', 0, 1, 0.15, 0.35, 0.3), wheel('blue', 0, 1, 0.2, 0.25, 0.3), cone('red', -0.4, 0.4, 0, 0.35, 0.55, 0.25), cone('red', 0.4, 0.4, 0, 0.35, 0.55, -0.25), rod('grey', 0, 0.3, 0, 0.4, 0.15), ball('orange', 0, 0.15, 0, 0.3, 0.35, 0.3), ball('yellow', 0, 0.15, 0.08, 0.2, 0.25, 0.2)),
    sugar: createToy(block('white', -0.35, 0.3, 0.1, 0.6, 0.6, 0.6, 0.05, 0.08), block('white', 0.35, 0.3, 0, 0.6, 0.6, 0.6, 0.05, -0.1), block('cream', 0.02, 0.8, 0.04, 0.6, 0.6, 0.6, 0.05, 0.2), range(6, (i) => ball('water', -0.45 + i * 0.15, 0.3 + ((i * 5) % 3) * 0.25, 0.4, 0.05))),
    mask: createToy(
      ball('green', 0, 0.8, 0, 1.2, 1.3, 0.5), cone('orange', -0.45, 1.5, 0, 0.3, 0.45, 0.4), cone('orange', 0.45, 1.5, 0, 0.3, 0.45, -0.4), [-1, 1].map((s) => [ball('yellow', s * 0.25, 1, 0.25, 0.35, 0.3, 0.1, -s * 0.4), ball('ink', s * 0.25, 0.9, 0.3, 0.15)]).flat(), ball('red', 0, 0.7, 0.3, 0.25, 0.2, 0.2),
      ball('ink', 0, 0.45, 0.2, 0.6, 0.25, 0.2), range(4, (i) => cone('white', -0.2 + i * 0.15, 0.5, 0.3, 0.1, 0.15, Math.PI)),
    ),
    milk: createToy(rod('water', 0, 0.6, 0, 0.8, 1.2), rod('white', 0, 0.55, 0.02, 0.7, 0.9), rod('white', 0, 1, 0.02, 0.7, 0.05), bar('red', 0.1, 0.9, 0.4, 1.7, 0.06, 0.09), bar('red', 0.4, 1.7, 0.6, 1.6, 0.06, 0.09), rod('water', 0, 0.05, 0, 0.8, 0.1)),
    battery: createToy(rod('ink', 0, 0.5, 0, 0.7, 0.9), rod('orange', 0, 1, 0, 0.73, 0.35), rod('grey', 0, 1.3, 0, 0.3, 0.15), bar('yellow', 0.1, 0.8, -0.15, 0.5, 0.35, 0.1), bar('yellow', -0.15, 0.5, 0.1, 0.5, 0.35, 0.1), bar('yellow', 0.1, 0.5, -0.1, 0.15, 0.35, 0.1)),
    plug: createToy(block('cream', 0.06, 0.8, 0, 0.7, 0.6, 0.55, 0.15), bar('grey', -0.3, 0.9, -0.6, 0.9, 0, 0.1), bar('grey', -0.3, 0.6, -0.6, 0.6, 0, 0.1), block('cream', 0.45, 0.8, 0, 0.25, 0.35, 0.35, 0.08), bar('ink', 0.55, 0.8, 0.8, 0.6, 0, 0.1), bar('ink', 0.8, 0.6, 0.7, 0.25, 0, 0.1), bar('ink', 0.7, 0.25, 0, 0.1, 0, 0.1), bar('ink', 0, 0.1, -0.6, 0.15, 0, 0.1)),
    sun: SUN,
    key: createToy(range(8, (i) => { const [a, b] = [i, i + 1].map((k) => k * 0.785); return bar('brass', -0.45 + Math.cos(a) * 0.35, 0.6 + Math.sin(a) * 0.35, -0.45 + Math.cos(b) * 0.35, 0.6 + Math.sin(b) * 0.35, 0, 0.15); }), bar('brass', -0.1, 0.6, 0.8, 0.6, 0, 0.15), bar('brass', 0.6, 0.55, 0.6, 0.3, 0, 0.15), bar('brass', 0.8, 0.55, 0.8, 0.25, 0, 0.15)),
    coal: createToy(ball('grey', 0, 0.15, 0, 1.3, 0.3, 0.9), range(7, (i) => block('ink', [-0.4, 0, 0.4, -0.2, 0.2, 0.02, -0.1][i], [0.35, 0.3, 0.35, 0.6, 0.6, 0.9, 0.5][i], [0.1, 0.25, 0.06, 0.06, 0, 0, 0.3][i], 0.45, 0.4, 0.4, 0.08, i * 0.7)), range(3, (i) => ball('white', -0.25 + i * 0.25, 0.7 + (i % 2) * 0.25, 0.25, 0.07))),
    flag: createToy(rod('walnut', -0.45, 0.8, 0, 0.09, 1.7), ball('brass', -0.45, 1.7, 0, 0.15), range(12, (i) => block((i + Math.floor(i / 4)) % 2 ? 'ink' : 'white', -0.3 + (i % 4) * 0.25, 1.5 - Math.floor(i / 4) * 0.25 + (i % 4 === 1 || i % 4 === 2 ? 0.05 : 0), 0, 0.26, 0.26, 0.05, 0.01)), rod('grey', -0.45, 0.04, 0, 0.45, 0.08)),
  };

  /** From the boots up, so that the boots can stay behind. */
  const KNIGHT = createToy(
    rod('grey', -0.2, 0.5, 0, 0.25, 0.4), rod('grey', 0.2, 0.5, 0, 0.25, 0.4), block('grey', 0, 0.9, 0, 0.8, 0.6, 0.55, 0.15), block('red', 0, 0.9, 0.25, 0.4, 0.6, 0.06, 0.03), ball('yellow', 0, 1.0, 0.3, 0.2), bar('grey', -0.45, 1.1, -0.7, 0.8, 0.06, 0.2), bar('grey', 0.45, 1.1, 0.7, 0.8, 0.06, 0.2),
    ball('grey', 0, 1.6, 0, 0.8, 0.8, 0.7), block('ink', 0, 1.6, 0.3, 0.55, 0.25, 0.08, 0.04), ball('white', -0.15, 1.6, 0.35, 0.15), ball('white', 0.15, 1.6, 0.35, 0.15), ball('ink', -0.15, 1.6, 0.45, 0.08), ball('ink', 0.1, 1.6, 0.45, 0.08), range(3, (i) => ball('red', 0.06 + i * 0.1, 2 - i * 0.07, -0.06, 0.25)), range(3, (i) => bar('ink', -0.1 + i * 0.1, 1.3, -0.1 + i * 0.1, 1.4, 0.35, 0.035)),
  );
  const SOCKS = createToy([-0.2, 0.2].map((x) => [rod('pink', x, 0.2, 0, 0.2, 0.35), ball('pink', x - 0.04, 0.08, 0.08, 0.3, 0.2, 0.35)]).flat());
  const MUD = createToy(rod('walnut', 0, 0.03, 0, 2, 0.07), rod('walnut', 0.6, 0.03, 0.45, 1, 0.07), rod('walnut', -0.6, 0.03, 0.4, 0.9, 0.07), range(4, (i) => ball('walnut', -0.6 + i * 0.4, 0.06, 0.7 - (i % 2) * 0.2, 0.3, 0.15, 0.25)));
  const COOK = createToy(
    block('white', 0, 0.7, 0, 0.9, 1.1, 0.6, 0.2), ball('pine', 0, 1.4, 0, 0.7, 0.7, 0.6), rod('white', 0, 1.8, 0, 0.6, 0.3), ball('white', 0, 2.1, 0, 0.8, 0.45, 0.7), ball('white', -0.25, 2.1, 0.1, 0.4), ball('white', 0.25, 2.1, 0.1, 0.4), eye(-0.15, 1.5, 0.3, 0.15), eye(0.15, 1.5, 0.3, 0.15), ball('pink', 0, 1.4, 0.35, 0.15),
    bar('ink', -0.02, 1.3, -0.25, 1.3, 0.35, 0.08), bar('ink', 0.02, 1.3, 0.25, 1.3, 0.35, 0.08), block('red', 0, 1.1, 0.25, 0.5, 0.15, 0.2, 0.05), range(3, (i) => ball('ink', 0, 0.9 - i * 0.2, 0.35, 0.07)), bar('white', -0.45, 1, -0.7, 0.8, 0.15, 0.25), ball('pine', -0.7, 0.8, 0.2, 0.2), bar('white', 0.45, 1, 0.7, 0.8, 0.1, 0.25),
  );
  /** The soup has the colour of what was put into it. */
  const pot = (soup: 'grey' | 'yellow' | 'green' | 'red' | 'orange' | 'white') => createToy(rod('ink', 0, 0.4, 0, 1.2, 0.7), rod('grey', 0, 0.8, 0, 1.3, 0.09), rod(soup, 0, 0.84, 0, 1.15, 0.05), bar('grey', -0.6, 0.6, -0.8, 0.6, 0, 0.1), bar('grey', 0.6, 0.6, 0.8, 0.6, 0, 0.1), range(5, (i) => ball(i % 2 ? 'yellow' : 'orange', -0.4 + i * 0.2, 0.08, 0.35 + (i % 2) * 0.1, 0.2, 0.3, 0.15)));
  const SOUPS = { none: 'grey', lemon: 'yellow', lime: 'green', tomato: 'red', pepper: 'orange', salt: 'white', corn: 'yellow' } as const;
  const POTS = Object.fromEntries(Object.entries(SOUPS).map(([what, paint]) => [what, pot(paint)]));
  const FOX = createToy(
    ball('orange', 0, 0.5, 0, 0.7, 0.8, 0.6), ball('white', 0, 0.5, 0.15, 0.45, 0.6, 0.4), ball('orange', 0, 1.1, 0.04, 0.8, 0.6, 0.6), ball('white', -0.2, 1, 0.2, 0.35, 0.3, 0.3), ball('white', 0.2, 1, 0.2, 0.35, 0.3, 0.3), cone('orange', 0, 1, 0.35, 0.25, 0.25, Math.PI), ball('ink', 0, 1, 0.5, 0.15, 0.1, 0.1), eye(-0.15, 1.2, 0.3, 0.15), eye(0.15, 1.2, 0.3, 0.15),
    cone('orange', -0.3, 1.5, 0, 0.3, 0.4, 0.15), cone('orange', 0.3, 1.5, 0, 0.3, 0.4, -0.15), cone('ink', -0.3, 1.5, 0.06, 0.15, 0.25, 0.15), cone('ink', 0.3, 1.5, 0.06, 0.15, 0.25, -0.15), ball('orange', 0.6, 0.5, -0.1, 0.4, 0.8, 0.35, -0.5), ball('white', 0.8, 0.8, -0.1, 0.3, 0.35, 0.3, -0.5), bar('orange', -0.3, 0.7, -0.5, 0.9, 0.15, 0.15), ball('ink', -0.2, 0.08, 0.15, 0.25, 0.2, 0.35), ball('ink', 0.2, 0.08, 0.15, 0.25, 0.2, 0.35),
  );
  /** The two halves of a kite: apart, then together. */
  const HALVES = [-1, 1].map((s) => createToy(cone(s < 0 ? 'blue' : 'yellow', s * 0.2, 0.2, 0, 0.8, 0.4, -s * HALF), cone(s < 0 ? 'yellow' : 'blue', s * 0.2, -0.2, 0, 0.8, 0.4, -s * HALF), bar('walnut', 0, -0.6, 0, 0.6, 0.03, 0.05)));
  const TAIL = createToy(range(4, (i) => [bar('red', (i % 2) * 0.1, -i * 0.2, ((i + 1) % 2) * 0.1, -(i + 1) * 0.2, 0, 0.04), ball(i % 2 ? 'red' : 'white', ((i + 1) % 2) * 0.1, -(i + 1) * 0.2, 0, 0.25, 0.1, 0.08, i % 2 ? 0.5 : -0.5)]).flat());
  const LETTER = createToy(block('white', 0, 0, 0, 0.9, 0.6, 0.06, 0.02), bar('grey', -0.4, 0.25, 0, -0.04, 0.03, 0.04), bar('grey', 0.4, 0.25, 0, -0.04, 0.03, 0.04), ball('red', 0, -0.04, 0.04, 0.2, 0.2, 0.06));
  const POSTBOX = createToy(rod('walnut', 0, 0.4, 0, 0.15, 0.8), block('yellow', 0, 1.1, 0, 0.8, 0.7, 0.6, 0.1), block('ink', 0, 1.2, 0.3, 0.5, 0.08, 0.04, 0.02), block('white', 0, 1, 0.3, 0.35, 0.25, 0.04, 0.02));
  const HEART = createToy(ball('red', -0.15, 0.1, 0, 0.45, 0.45, 0.25), ball('red', 0.15, 0.1, 0, 0.45, 0.45, 0.25), cone('red', 0, -0.2, 0, 0.7, 0.45, Math.PI));
  const WHALE = createToy(
    ball('blue', 0.1, 0.7, 0, 2, 1.3, 1.2), ball('white', -0.04, 0.4, 0.15, 1.6, 0.8, 1), eye(-0.5, 0.8, 0.45, 0.2), smile(-0.5, 0.5, 0.6, 0.5, 0.5, 0.05), bar('blue', 1, 0.8, 1.3, 1.2, 0, 0.3), ball('blue', 1.2, 1.4, 0, 0.5, 0.25, 0.3, 0.5), ball('blue', 1.5, 1.3, 0, 0.5, 0.25, 0.3, -0.5), ball('blue', 0.2, 0.35, 0.6, 0.6, 0.2, 0.3, -0.5), ball('pink', -0.7, 0.6, 0.4, 0.2, 0.1, 0.08), rod('ink', -0.1, 1.4, 0, 0.2, 0.04),
  );
  /** Dark and dull, then with its lights on. */
  const robot = (on: boolean) => createToy(
    block('teal', 0, 0.8, 0, 0.9, 0.8, 0.6, 0.08), block('teal', 0, 1.6, 0, 0.8, 0.6, 0.6, 0.1), rod('grey', 0, 1.3, 0, 0.25, 0.1), block('ink', 0, 1.6, 0.3, 0.6, 0.35, 0.06, 0.05), [-1, 1].map((s) => [
      rod('grey', s * 0.25, 0.3, 0, 0.2, 0.35), block('red', s * 0.25, 0.1, 0.06, 0.35, 0.2, 0.45, 0.06), on ? bar('grey', s * 0.45, 1, s * 0.8, 1.3, 0, 0.15) : bar('grey', s * 0.45, 1, s * 0.55, 0.6, 0, 0.15), ball('red', s * (on ? 0.8 : 0.55), on ? 1.4 : 0.55, 0, 0.25),
      on ? ball('yellow', s * 0.15, 1.7, 0.35, 0.2) : bar('grey', s * 0.15 - 0.07, 1.6, s * 0.15 + 0.07, 1.6, 0.35, 0.05), ball('brass', s * 0.45, 1.6, 0, 0.2),
    ]).flat(2), rod('grey', 0, 2, 0, 0.05, 0.2), ball(on ? 'red' : 'grey', 0, 2.2, 0, 0.2), range(3, (i) => ball(on ? (['red', 'yellow', 'green'] as const)[i] : 'grey', -0.2 + i * 0.2, 0.9, 0.3, 0.15)), on ? smile(0, 1.5, 0.35, 0.25, 0.6, 0.05) : [],
  );
  const [OFF, ON] = [robot(false), robot(true)];
  /** Its eyes stand on its boiler, as those of a frog; they are shut while it is tired. */
  const engine = (awake: boolean) => createToy(
    rod('orange', -0.3, 0.7, 0, 0.8, 1.1, HALF), wheel('walnut', -0.4, 0.7, 0.3, 0.7, 0.3), rod('brass', -0.6, 0.7, 0, 0.8, 0.1, HALF), block('purple', 0.5, 0.9, 0, 0.6, 1.1, 0.8, 0.06), block('cream', 0.5, 1.1, 0, 0.35, 0.35, 0.9, 0.03), block('yellow', 0.5, 1.5, 0, 0.8, 0.1, 0.9, 0.04),
    cone('ink', 0.02, 1.3, 0, 0.35, 0.6, Math.PI), block('ink', 0, 0.3, 0, 1.6, 0.15, 0.6, 0.03), cone('grey', -0.9, 0.25, 0, 0.5, 0.35, HALF), tyres([-0.6, -0.08, 0.55], 0.45, 0.4),
    [-0.2, 0.2].map((z) => [ball('orange', -0.55 - z * 0.5, 1.1, z, 0.35), ...(awake ? eye(-0.6 - z * 0.5, 1.2, z + 0.1, 0.3) : [bar('ink', -0.7 - z * 0.5, 1.1, -0.55 - z * 0.5, 1.1, z + 0.2, 0.05)])]).flat(), awake ? smile(-0.4, 0.6, 0.45, 0.4, 0.6, 0.05) : bar('ink', -0.55, 0.55, -0.3, 0.55, 0.45, 0.06),
  );
  const [TIRED, READY] = [engine(false), engine(true)];
  const WAGON = createToy(block('green', 0, 0.6, 0, 1, 0.6, 0.8, 0.05), block('ink', 0, 0.3, 0, 1.1, 0.1, 0.6, 0.03), tyres([-0.3, 0.3], 0.4, 0.35, 'red'), ball('grey', -0.2, 1.1, 0, 0.45), ball('grey', -0.4, 1.3, 0, 0.3, 0.3, 0.1), ball('grey', 0.02, 1.3, 0, 0.3, 0.3, 0.1), eye(-0.25, 1.2, 0.2, 0.1), eye(-0.08, 1.2, 0.2, 0.1));

  const SLEEPER = createToy(block('walnut', 0, 0.02, 0, 0.15, 0.06, 0.9, 0.02), block('grey', 0, 0.07, 0.3, 0.45, 0.06, 0.06, 0.01), block('grey', 0, 0.07, -0.3, 0.45, 0.06, 0.06, 0.01));

  return {
    toys,
    things: {
      fr: [
        ...things('Un', 'cheval:horse citron:lemon ruban:tape avion:plane pigeon:bird sucre:sugar masque:mask soleil:sun café:tea drapeau:flag'),
        ...things('Une', 'planche:plank tomate:tomato colle:glue ficelle:string fusée:rocket pile:battery prise:plug'), ...things('Du', 'poivre:pepper charbon:coal'),
      ],
      en: [...things('A', 'horse plank lime tape bird plane mask key sun plug flag'), ...things('Some', 'salt corn glue string milk coal')],
    },
    stories: [
      {
        id: 'chevalier',
        trays: {
          fr: tray('cor de che val plan la pin', 'cor-de che-val plan-che', 'la-pin', 'cor de décor delà val plan la lâche pin *cordela *dèche', 'nou'),
          en: tray('r h pl b ope orse ank', 'r-ope h-orse pl-ank', '', 'hope bank rank *hank *ankh', 'oup'),
        },
        told: { fr: ['Le chevalier est coincé dans la boue !', 'Qui peut l’aider ?', 'Oh ! Ses bottes sont restées là !'], en: ['The knight is stuck in the mud!', 'What can help him?', 'Oh! His boots are still there!'] },
        play() {
          const { got, end, how } = scene;
          const out = done(0.1, 1.1);
          const [x, z] = [1.3 + out * 0.95, -0.35 - out * 0.7];
          add(MUD, 1.3, -0.2, 0);
          const ride = how === 'horse' ? 0.6 * out : 0;
          add(KNIGHT, x, z, -0.5 + out * 0.5 + ride + (how === 'plank' && out < 1 ? arc(out) * 0.7 : 0) + (end >= 0 ? joy(0.2, 9) : 0), 1, fret(4, 0.06));
          if (how === 'rope') give(x - 0.55, z + 0.5, 0.4 * (1 + out * 0.4), 0.6);
          else if (how === 'horse') give(1.3 + out * 0.95, z + 0.05, 0, 0.9);
          else give(1.5, 0.05, 0.02, 1.2);
          if (got >= 0) for (let i = 0; i < 2; i++) add(BOOT, 1.1 + i * 0.4, 0.05, -0.1 + (end >= 0 ? bounce(7, 0.1, i) : 0), 0.5);
          if (out > 0.5) add(SOCKS, x, z + 0.04, ride - 0.02);
          if (got < 0) for (let i = 0; i < 2; i++) add(DOT.walnut, 0.7 + i * 1.2, 0.1, 0.15 + bounce(4, 0.15, i), 0.15);
        },
      },
      {
        id: 'cuisinier',
        trays: {
          fr: tray('ci tron to ma te poi vre', 'ci-tron poi-vre to-ma-te', '', 'ma te cite *ci *mate *toma', 'nours'),
          en: tray('s l c alt ime orn oat', 's-alt l-ime c-orn', 'c-oat', 'slime limes corns coats oat oats *scorn *lorn *clime *alt *alts', 'idge'),
        },
        told: { fr: ['La soupe n’a aucun goût !', 'Que mettre dedans ?', 'C’est si bon que l’escargot s’y baigne !'], en: ['The soup has no taste!', 'What can go into it?', 'So good that the snail takes a bath in it!'] },
        play() {
          const { got, end, how } = scene;
          const boil = got < 0 ? 0 : 1;
          // Pepper makes the cook sneeze, a sour fruit makes them shrink, and the corn pops.
          const [sour, sneeze] = [(how === 'lemon' || how === 'lime') && got > 0.4 && end < 0, how === 'pepper' && got > 0.8 && end < 0];
          add(COOK, 2.2 + (sneeze ? sway(20, 0.1) : 0), -0.9, joy(0.25), 1, fret(2, 0.05), sour ? 0.7 : 1, sour ? 1.1 + sway(24, 0.03) : 1);
          if (sneeze || (how === 'corn' && got > 0.4)) for (let i = 0; i < 5; i++) {
            const fly = turns(0.9, i * 0.2);
            if (sneeze) add(DOT.white, 1.9 - fly * 1.1, -0.3, 1.5 - fly * 0.2 + i * 0.05, 0.3 - fly * 0.2);
            else add(i % 2 ? DOT.yellow : DOT.white, 1.15 + (i - 2) * fly * 0.45, 0.1, 1 + arc(fly) * 1.3, 0.25);
          }
          const over = how === 'pepper' || how === 'salt';
          // Salt and pepper are shaken over the pot; the others jump into it.
          if (over) give(1.15, 0.1, 1.45 + (got >= 0 && got < 1 ? sway(18, 0.1) : 0), 0.6, 2.6);
          else give(1.15, 0, 1.1 - (part(got, 0, 0.3) * 0.5), 0.55, 0, 0.35);
          add(POTS[got < 0.2 ? 'none' : how!], 1.15, -0.05, boil * bounce(11, 0.05), 1.1);
          if (over && got >= 0 && got < 1) for (let i = 0; i < 5; i++) add(how === 'salt' ? DOT.white : DOT.ink, 1 + i * 0.09, 0.1, 1.5 - turns(2, i * 0.25) * 0.6, 0.07);
          if (got >= 0.2) for (let i = 0; i < 4; i++) add(i % 2 ? DOT.white : DOT[SOUPS[how as keyof typeof SOUPS]], 0.8 + i * 0.25, 0, 1.05 + turns(0.7, i * 0.3) * 0.9, 0.2);
          if (end >= 0) {
            const jump = part(end, 0.3, 0.9);
            rider.x = -1.7 + jump * 2.85;
            rider.z = 0.85 - jump * 0.9;
            rider.lift = arc(jump) * 1.6 + jump * 0.6 + (jump >= 1 ? bounce(5, 0.08) : 0);
            if (jump >= 1) for (let i = 0; i < 6; i++) add(DOT.white, 0.6 + i * 0.2, 0.4, 1 + (i % 2) * 0.1, 0.25);
          }
        },
      },
      {
        id: 'cerfvolant',
        trays: {
          fr: tray('col le ru ban fi cel nou nours', 'col-le ru-ban fi-cel-le', 'nou-nours', 'col le file celle *ru *ban *fi', 'gla'),
          en: tray('gl t str c ue ape ing', 'gl-ue t-ape str-ing', '', 'cue cape ape *ting *glueing *cueing', 'arf'),
        },
        told: { fr: ['Le jouet du renard est cassé !', 'Avec quoi le réparer ?', 'Oh ! Le renard s’envole avec !'], en: ['The fox’s toy is broken!', 'What can mend it?', 'Oh! The fox flies away with it!'] },
        play() {
          const { how } = scene;
          const mended = done(0.1, 0.5);
          const fly = done(0.7, 1.4);
          const away = ended(0.4, 3);
          const gap = 0.3 * (1 - mended);
          const [x, lift] = [0.75 + fly * 0.35 + away * 1.9, 0.85 + fly * 1.35 + sway(3, 0.08) * fly + away * 1.5];
          add(FOX, 1.75 + away * 1.5, -0.4, away * 1.7 + (away > 0 ? 0 : joy(0.2)), 1, fret(2, 0.03));
          for (let i = 0; i < 2; i++) add(HALVES[i], x + (i ? gap : -gap), 0, lift - (i ? gap * 0.6 : 0), 1.1, (i ? -1 : 1) * gap * 1.4);
          if (how) add(TAIL, x, 0.02, lift - 0.65, mended);
          // Glue drips along the crack, a red band holds it, or a string ties it.
          give(0.3, 0.3, 0.05, 0.6);
          if (mended >= 1) for (let i = 0; i < 4; i++) add(how === 'glue' ? DOT.white : how === 'tape' ? DOT.red : DOT.walnut, x + (how === 'string' ? (i % 2 ? 0.1 : -0.1) : how === 'tape' ? -0.25 + i * 0.15 : 0), 0.08, lift + (how === 'tape' ? 0 : 0.4 - i * 0.3), how === 'tape' ? 0.3 : 0.2);
        },
      },
      {
        id: 'lettre',
        trays: {
          fr: tray('pi geon a vion fu sée bou gie', 'fu-sée pi-geon a-vion', 'bou-gie', '*pi *api *agie', 'nours'),
          en: tray('pl b v c ane ird an', 'v-an b-ird pl-ane', '', 'plan can an *bane *ban *vane *cane', 'orse'),
        },
        told: { fr: ['Une lettre doit partir très loin !', 'Qui la porte ?', 'Déjà la réponse : un gros bisou !'], en: ['A letter must go far away!', 'What can carry it?', 'Here is the answer: a big kiss!'] },
        play() {
          const { got, end, how } = scene;
          add(POSTBOX, 2.6, -1, 0);
          add(TOYS.mouse, 1.9, -0.45, joy(0.2) + (end > 1.4 ? bounce(8, 0.1) : 0), 1.05, fret(2, 0.04));
          const go = done(0.35, 1.5);
          const ground = how === 'van';
          const [x, lift] = how === 'rocket' ? [0.9, go * 4] : [0.9 + go * 3.6, ground ? 0 : 0.6 + go * 2 + (how === 'bird' ? sway(12, 0.1) : 0)];
          if (go < 1) {
            give(x, 0.2, lift, how === 'bird' ? 1.4 : 0.9);
            add(LETTER, got < 0 ? 1.3 : x, got < 0 ? 0 : 0.6, got < 0 ? 0.6 + sway(3, 0.04) : lift + (how === 'rocket' ? 0.75 : how === 'van' ? 1.3 : 0.5), got < 0 ? 1 : 0.6);
          }
          if (how === 'rocket' && got > 0.2 && go < 1) for (let i = 0; i < 4; i++) add(DOT.white, 0.6 + i * 0.2, 0.3, 0.15 + (i % 2) * 0.1, 0.3 + go * 0.4);
          if (end >= 0) {
            const back = ended(0.2, 1.2);
            add(LETTER, 1.2, 0.3, 3.2 - back * 2.5 + (back < 1 ? sway(6, 0.05) : 0), 1.1);
            if (back >= 1) for (let i = 0; i < 4; i++) add(HEART, 0.75 + i * 0.35, 0.4, 1.35 + turns(0.5, i * 0.25) * 0.9, 0.55);
          }
        },
      },
      {
        id: 'baleine',
        trays: {
          fr: tray('su cre mas que ci tron bal lon', 'su-cre ci-tron mas-que', 'bal-lon', 'su que bal *mas *ci *crémas *tronque', 'gie'),
          en: tray('m l s t ask ilk ime', 'm-ask l-ime m-ilk', '', 'masks milks mime slime limes silk task tasks time times ask asks *mimes *ilk *ilks', 'ig'),
        },
        told: { fr: ['La baleine a le hoquet !', 'Qu’est-ce qui l’arrête ?', 'Hic ! C’est l’escargot qui l’a !'], en: ['The whale has the hiccups!', 'What can stop them?', 'Hic! Now the snail has them!'] },
        play() {
          const { got, end, how, time, still } = scene;
          // One hop each second, with a spout.
          const hic = got >= 0 ? 0 : still ? 0.5 : arc(part(time % 1.1, 0, 0.4));
          const fright = how === 'mask' && got >= 0 ? arc(part(got, 0, 0.6)) : 0;
          add(SEA, 1.7, -0.5, 0);
          add(WHALE, 1.7, -0.5, 0.05 + hic * 0.45 + fright * 1.1 + sway(2, 0.03), 1, how === 'sugar' && got >= 0 && got < 1.8 ? sway(8, 0.15) : hic * -0.1, 1 - (how === 'lime' || how === 'lemon' ? arc(part(got, 0.1, 1)) * 0.15 : 0));
          for (let i = 0; i < 7 && hic > 0; i++) add(DOT.white, 1.6 + (i - 3) * 0.15 * hic, -0.5, 1.5 + hic * (1.1 - Math.abs(i - 3) * 0.1), 0.2);
          if (how === 'mask') {
            rider.lift = got >= 0 && got < 0.8 ? arc(part(got, 0, 0.4)) * 0.3 : 0;
            give(-1, 0.95, 0.4, 0.6);
          } else if (how) give(0.55, 0.3, 0.3, 0.7, how === 'milk' ? 0.5 : 0, how === 'milk' ? 0 : 1);
          if (got >= 0.6 && got < 2 && end < 0) for (let i = 0; i < 3; i++) add(DOT.water, 0.8 + i * 0.3, 0, 1.5 + turns(0.6, i * 0.3) * 0.6, 0.15);
          if (end >= 0) {
            const jump = still ? 0.6 : arc(part((end + 0.3) % 0.9, 0, 0.35));
            rider.lift = jump * 0.7;
            for (let i = 0; i < 3 && jump > 0.2; i++) add(DOT.white, -1.1 + i * 0.1, 0.9, 1.9 + jump * 0.3 + (i % 2) * 0.15, 0.15);
          }
        },
      },
      {
        id: 'robot',
        trays: {
          fr: tray('pi le pri se so leil nou nours', 'pi-le pri-se so-leil', 'nou-nours', 'le se sole *pi *pisé *lèse', 'gie'),
          en: tray('pl s k b ug un ey', 'k-ey s-un pl-ug', 'b-un', 'plugs keys bug bugs buns bunk sunk *plunk *unplug', 'orse'),
        },
        told: { fr: ['Le robot ne bouge plus !', 'Que lui donner ?', 'Il danse… et ne s’arrête plus !'], en: ['The robot does not move!', 'What does it need?', 'It dances… and cannot stop!'] },
        play() {
          const { got, end, how, still } = scene;
          const dance = end >= 0;
          const on = got >= 0.35;
          const beat = dance ? sway(9, 0.2) : 0;
          add(on ? ON : OFF, 1.5 + beat, -0.45, (dance ? bounce(9, 0.3) : joy(0.2)), 1.05, dance ? sway(9, 0.2) : 0, 1, on || still ? 1 : 0.95);
          if (how === 'sun') give(2.3, -1.7, 1.7 + sway(2, 0.04));
          else if (how === 'key') give(0.55, -0.35, 0.35, 0.6, got >= 0 && got < 1.2 ? sway(9, 0.6) : 0);
          else if (how === 'plug') give(0.65, -0.1, 0.15, 0.8);
          else if (how) give(1.5, -0.05, 0.45, 0.4);
          if (how === 'sun' && got >= 0 && got < 1.2) for (let i = 0; i < 4; i++) add(DOT.yellow, 2.1 - i * 0.15, -1.3 + i * 0.25, 2.3 - i * 0.2, 0.15);
          if (how === 'plug' && got >= 0 && got < 1.2) for (let i = 0; i < 4; i++) add(DOT.yellow, 0.7 + Math.cos(i * 1.6) * 0.5, 0.2, 0.8 + Math.sin(i * 1.6) * 0.4, 0.1);
          if (dance) {
            for (let i = 0; i < 5; i++) add(DOT[(['red', 'yellow', 'blue', 'pink', 'green'] as const)[i]], 0.4 + i * 0.55, -0.9, 2.3 + sway(6, 0.2, i), 0.2);
            rider.lift = bounce(9, 0.25);
          }
        },
      },
      {
        id: 'train',
        trays: {
          fr: tray('char bon ca fé dra peau cha', 'ca-fé char-bon dra-peau', 'cha-peau', 'char bon peau *cadra *cacha', 'gie'),
          en: tray('c t fl b oal ea ag', 't-ea c-oal fl-ag', '', 'tag flea beat bag eat', 'ouse'),
        },
        told: { fr: ['La locomotive est trop fatiguée !', 'Comment la faire partir ?', 'Oups ! Elle a oublié son wagon !'], en: ['The engine is too tired!', 'What can make it go?', 'Oops! It forgot its wagon!'] },
        play() {
          const { got, end, how, time } = scene;
          const go = part(end, 0.4, 1.4) ** 2;
          const puff = got >= 0.3;
          for (let i = 0; i < 9; i++) add(SLEEPER, 0.1 + i * 0.45, -0.35, 0.02);
          add(WAGON, 2.75, -0.35, 0.08 + (end > 1.4 ? bounce(9, 0.06) : 0), 0.95);
          // It goes to the left, where it looks, behind the snail.
          add(puff ? READY : TIRED, 1.35 - go * 6, -0.35 - go * 0.6, 0.08 + (puff ? bounce(16, 0.05) : 0), 1, 0, 1 + (puff ? 0 : sway(1.6, 0.015)), puff ? 1 : 0.95 + sway(1.6, 0.02));
          if (!puff) add(DOT.water, 0.35, 0.2, 0.9, 0.2 + 0.15 * (scene.still ? 1 : (time * 0.5) % 1));
          else if (go < 1) for (let i = 0; i < 4; i++) add(how === 'coal' ? DOT.ink : DOT.white, 1.35 - go * 6 + i * 0.1, -0.35, 1.7 + turns(0.9, i * 0.25) * 0.8, how === 'coal' ? 0.4 : 0.2 + i * 0.04);
          if (how === 'flag') give(0.15, 0.55, got >= 0 && got < 1.4 ? bounce(12, 0.25) : 0, 0.85, got >= 0 && got < 1.4 ? sway(12, 0.3) : 0);
          else give(how === 'coal' ? 0.3 : 0.2, 0.45, 0, 0.7);
        },
      },
    ],
  };
};
