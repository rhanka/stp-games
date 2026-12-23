/** Four stories: the dragon, the pirate, the birthday and the snowman. docs/HOP_STORIES.md */
import type { Toy } from '../../../gl3d/toys/toy';
import type { Book } from '../book';
import type { Kit } from './kit';
import type { Props } from './props';

export const first = ([add, arc, ball, bar, bird, block, bounce, cone, createToy, done, DOT, ended, eye, fret, give, HALF, joy,, part, PLATE, range, rider, rod, scene, smile, sway, things, TOYS, tray, turns,, wheel]: Kit, [BALLOONS,,,, snore, SUN]: Props): Book => {
  const toys: Record<string, Toy> = {
    // For the ghost: see start.ts.
    lantern: createToy(
      rod('red', 0, 0.08, 0, 0.85, 0.15), rod('yellow', 0, 0.55, 0, 0.6, 0.8), range(4, (i) => rod('red', [-0.35, 0.35, 0, 0][i], 0.55, [0, 0, 0.35, -0.35][i], 0.07, 0.8)), cone('red', 0, 1.15, 0, 1, 0.35), ball('orange', 0, 0.55, 0.25, 0.25, 0.4, 0.2),
      bar('ink', -0.25, 1.25, 0, 1.5, 0, 0.06), bar('ink', 0, 1.5, 0.25, 1.25, 0, 0.06),
    ),
    teddy: createToy(
      ball('wood', 0, 0.5, 0, 0.85, 0.9, 0.7), ball('pine', 0, 0.5, 0.2, 0.55, 0.6, 0.4), ball('wood', 0, 1.2, 0.02, 0.8, 0.7, 0.65), [-1, 1].map((s) => [ball('wood', s * 0.3, 1.5, 0, 0.3), ball('pink', s * 0.3, 1.5, 0.1, 0.15), ball('wood', s * 0.45, 0.65, 0.2, 0.25, 0.45, 0.25, s * 0.9), ball('wood', s * 0.3, 0.15, 0.25, 0.35, 0.3, 0.4)]).flat(2),
      ball('ink', -0.15, 1.25, 0.3, 0.1), ball('ink', 0.15, 1.25, 0.3, 0.1), ball('pine', 0, 1.05, 0.3, 0.3, 0.25, 0.15), ball('ink', 0, 1.1, 0.4, 0.1, 0.1, 0.1), ball('red', 0, 0.85, 0.35, 0.35, 0.15, 0.1),
    ),
    clock: createToy(
      bar('ink', -0.3, 0.15, -0.4, 0.02, 0, 0.1), bar('ink', 0.3, 0.15, 0.4, 0.02, 0, 0.1), wheel('red', 0, 0.6, 0, 1.1, 0.4), wheel('white', 0, 0.6, 0.04, 0.85, 0.4), bar('ink', 0, 0.6, 0, 0.9, 0.25, 0.07), bar('ink', 0, 0.6, 0.2, 0.5, 0.25, 0.07),
      ball('brass', -0.35, 1.2, 0, 0.45, 0.35, 0.4, 0.6), ball('brass', 0.35, 1.2, 0, 0.45, 0.35, 0.4, -0.6), rod('ink', 0, 1.25, 0, 0.07, 0.25), ball('ink', 0, 1.4, 0, 0.15),
    ),
    bell: createToy(ball('brass', 0, 0.15, 0, 0.25), rod('brass', 0, 0.3, 0, 1.1, 0.15), cone('brass', 0, 0.7, 0, 1.05, 1.1), ball('brass', 0, 0.9, 0, 0.65, 0.6, 0.65), bar('red', 0, 1.2, 0, 1.4, 0, 0.15), ball('red', 0, 1.45, 0, 0.25)),
    flute: createToy(bar('wood', -0.6, 0.3, 0.6, 1.1, 0, 0.25), bar('red', -0.6, 0.3, -0.4, 0.45, 0, 0.3), bar('red', 0.4, 0.95, 0.5, 1.05, 0, 0.3), range(4, (i) => ball('ink', -0.2 + i * 0.15, 0.6 + i * 0.1, 0.1, 0.09))),
    drum: createToy(rod('red', 0, 0.45, 0, 1.15, 0.7), rod('yellow', 0, 0.1, 0, 1.2, 0.1), rod('yellow', 0, 0.8, 0, 1.2, 0.1), rod('cream', 0, 0.85, 0, 1.1, 0.04), range(4, (i) => bar('white', -0.45 + i * 0.25, i % 2 ? 0.7 : 0.2, -0.2 + i * 0.25, i % 2 ? 0.2 : 0.7, 0.55 - Math.abs(i - 1.5) * 0.08, 0.05)), bar('pine', -0.45, 1.35, 0.06, 0.95, 0.1, 0.08), bar('pine', 0.5, 1.4, 0.15, 0.95, -0.1, 0.08), ball('pine', 0.08, 0.95, 0.1, 0.15)),
    beanie: createToy(ball('teal', 0, 0.4, 0, 1.1, 1, 1), rod('cream', 0, 0.2, 0, 1.2, 0.35), range(3, (i) => ball('yellow', -0.3 + i * 0.3, 0.6, 0.4 - (i % 2 ? 0 : 0.08), 0.15)), ball('cream', 0, 1, 0, 0.4)),
    wig: createToy(range(9, (i) => ball('yellow', Math.cos((i / 8) * Math.PI) * 0.5, 0.5 + Math.sin((i / 8) * Math.PI) * 0.45, 0, 0.45)), range(3, (i) => [ball('yellow', -0.55, 0.35 - i * 0.15, 0.1, 0.35), ball('yellow', 0.55, 0.35 - i * 0.15, 0.1, 0.35)]).flat(), ball('yellow', 0, 0.75, -0.1, 0.9, 0.65, 0.7), ball('red', 0.4, 0.95, 0.2, 0.3, 0.2, 0.15, 0.5)),
    cap: createToy(ball('blue', 0, 0.3, 0, 1.05, 0.9, 1), rod('blue', 0, 0.15, 0, 1.05, 0.25), ball('red', -0.6, 0.1, 0.1, 0.85, 0.15, 0.8), ball('red', 0, 0.75, 0, 0.2), wheel('white', 0, 0.4, 0.4, 0.35, 0.15)),
    waffle: createToy(block('wood', 0, 0.7, 0, 1.15, 1.15, 0.25, 0.08), range(3, (i) => [bar('pine', -0.35 + i * 0.35, 0.2, -0.35 + i * 0.35, 1.2, 0.1, 0.1), bar('pine', -0.5, 0.35 + i * 0.35, 0.5, 0.35 + i * 0.35, 0.1, 0.1)]).flat(), ball('white', -0.1, 1.05, 0.2, 0.6, 0.4, 0.25), ball('red', -0.06, 1.25, 0.25, 0.25)),
    bun: createToy(ball('wood', 0, 0.45, 0, 1.25, 0.85, 1.1), block('pine', 0, 0.2, 0, 1.1, 0.25, 0.95, 0.1), range(5, (i) => ball('cream', -0.35 + i * 0.2, 0.75 + (i % 2) * 0.06 - Math.abs(i - 2) * 0.06, 0.25, 0.1, 0.07, 0.07))),
    parasol: createToy(rod('white', 0, 0.8, 0, 0.09, 1.6), rod('grey', 0, 0.05, 0, 0.6, 0.1), cone('yellow', 0, 1.5, 0, 1.8, 0.5), cone('blue', 0, 1.5, 0.05, 1.1, 0.5), cone('yellow', 0, 1.5, 0.1, 0.4, 0.5), ball('red', 0, 1.8, 0, 0.15)),
    fridge: createToy(block('white', 0, 0.8, 0, 0.95, 1.55, 0.75, 0.1), block('grey', 0, 1.05, 0.4, 0.9, 0.03, 0.03, 0.01), bar('grey', -0.3, 0.65, -0.3, 0.95, 0.4, 0.08), bar('grey', -0.3, 1.2, -0.3, 1.35, 0.4, 0.08), block('ink', 0, 0.03, 0, 0.8, 0.06, 0.6, 0.01)),
    ice: createToy(cone('wood', 0, 0.45, 0, 0.65, 0.9, Math.PI), ball('pink', -0.2, 1, 0, 0.6), ball('cream', 0.2, 1, 0, 0.6), ball('teal', 0, 1.4, 0, 0.6), ball('red', 0.04, 1.7, 0, 0.2)),
    fan: createToy(rod('blue', 0, 0.06, 0, 0.7, 0.1), rod('blue', 0, 0.35, 0, 0.15, 0.6), wheel('blue', 0, 1, -0.06, 1.25, 0.15), wheel('cream', 0, 1, 0, 1.1, 0.15), range(3, (i) => ball('red', Math.cos(i * 2.1 + 0.5) * 0.25, 1 + Math.sin(i * 2.1 + 0.5) * 0.25, 0.1, 0.5, 0.25, 0.08, i * 2.1 + 0.5)), ball('brass', 0, 1, 0.2, 0.2)),
    snow: createToy(range(3, (i) => bar('white', -0.5 * Math.cos(i * 1.047), 0.7 - 0.5 * Math.sin(i * 1.047), 0.5 * Math.cos(i * 1.047), 0.7 + 0.5 * Math.sin(i * 1.047), i * 0.01, 0.15)), range(6, (i) => ball('white', Math.cos(i * 1.047) * 0.6, 0.7 + Math.sin(i * 1.047) * 0.6, 0.02, 0.25)), ball('water', 0, 0.7, 0.08, 0.25)),
  };

  /** It snores, or looks at you: its eyelids are the only thing that changes. */
  const dragon = (awake: boolean) => createToy(
    ball('green', 0.3, 0.5, 0, 1.6, 0.95, 0.9), ball('yellow', 0.2, 0.4, 0.2, 1.2, 0.65, 0.65), ball('green', -0.75, 0.5, 0.1, 0.8, 0.65, 0.7), ball('green', -1.1, 0.4, 0.15, 0.55, 0.4, 0.55),
    range(5, (i) => cone('orange', -0.6 + i * 0.35, [0.9, 1, 1.1, 1.05, 0.85][i], -0.04, 0.3, 0.35, -i * 0.1 + 0.2)), bar('green', 1, 0.35, 1.5, 0.3, 0, 0.3), bar('green', 1.5, 0.3, 1.75, 0.6, 0, 0.2), cone('orange', 1.8, 0.8, 0, 0.3, 0.3, -0.2),
    ball('teal', 0.4, 1.0, 0.3, 0.75, 0.4, 0.1, 0.6), ball('green', -0.2, 0.15, 0.4, 0.4, 0.25, 0.4), ball('green', 0.85, 0.15, 0.4, 0.4, 0.25, 0.4), cone('orange', -0.5, 0.95, 0.15, 0.15, 0.3, -0.4),
    awake ? [...eye(-0.85, 0.7, 0.35, 0.25), ...eye(-0.6, 0.75, 0.4, 0.25)] : [bar('ink', -0.95, 0.65, -0.8, 0.65, 0.4, 0.05), bar('ink', -0.7, 0.7, -0.5, 0.7, 0.4, 0.05)],
  );
  const [ASLEEP, AWAKE] = [dragon(false), dragon(true)];
  const PIRATE = createToy(
    rod('walnut', -0.2, 0.2, 0, 0.15, 0.35), block('ink', 0.2, 0.1, 0.06, 0.3, 0.25, 0.45, 0.08), rod('blue', 0.2, 0.3, 0, 0.26, 0.3), block('white', 0, 0.75, 0, 0.87, 0.7, 0.55, 0.15), range(3, (i) => block('red', 0, 0.55 + i * 0.2, 0, 0.9, 0.1, 0.6, 0.04)), block('ink', 0, 0.45, 0, 0.94, 0.12, 0.63, 0.04), block('brass', 0, 0.45, 0.3, 0.2, 0.15, 0.05, 0.02),
    bar('red', -0.45, 0.95, -0.7, 0.6, 0.1, 0.2), bar('red', 0.45, 0.95, 0.7, 0.65, 0.1, 0.2), ball('cream', 0.75, 0.6, 0.1, 0.2), bar('grey', -0.75, 0.55, -0.85, 0.4, 0.1, 0.07), bar('grey', -0.85, 0.4, -0.75, 0.35, 0.1, 0.07),
    ball('pine', 0, 1.45, 0, 0.85, 0.85, 0.8), ball('walnut', 0, 1.2, 0.2, 0.7, 0.45, 0.5), ball('red', 0, 1.25, 0.45, 0.2, 0.08, 0.06), eye(-0.15, 1.55, 0.35, 0.2), ball('ink', 0.2, 1.55, 0.4, 0.25, 0.25, 0.08), bar('ink', -0.35, 1.8, 0.4, 1.45, 0.35, 0.05), ball('pine', 0, 1.4, 0.45, 0.2), bar('brass', -0.45, 1.35, -0.45, 1.3, 0.1, 0.09),
  );
  const PARROT = bird('green', 'red');
  const PIG = createToy(
    ball('pink', 0, 0.55, 0, 1.05, 1, 0.85), ball('pink', 0, 1.3, 0.04, 0.9, 0.8, 0.75), [-1, 1].map((s) => [cone('pink', s * 0.3, 1.7, 0.06, 0.3, 0.3, -s * 0.3), ball('pink', s * 0.4, 0.15, 0.3, 0.3, 0.25, 0.4), ball('pink', s * 0.5, 0.7, 0.25, 0.25, 0.45, 0.3, s * 0.8), ball('ink', s * 0.08, 1.25, 0.55, 0.07, 0.1, 0.04)]).flat(),
    wheel('orange', 0, 1.25, 0.45, 0.35, 0.15, 0.3), eye(-0.2, 1.45, 0.35, 0.15), eye(0.2, 1.45, 0.35, 0.15), smile(0, 1, 0.35, 0.3, 0.4), cone('blue', 0, 1.9, 0, 0.4, 0.5), ball('yellow', 0, 2.15, 0, 0.15),
  );
  const TABLE = createToy(block('white', 0, 0.6, 0, 1.5, 0.1, 0.8, 0.03), block('red', 0, 0.5, 0.4, 1.5, 0.2, 0.04, 0.02), range(4, (i) => rod('wood', i % 2 ? 0.6 : -0.6, 0.3, i < 2 ? 0.3 : -0.3, 0.1, 0.6)));
  const SNOWMAN = createToy(
    ball('white', 0, 0.5, 0, 1.1, 1, 1), ball('white', 0, 1.2, 0, 0.8, 0.8, 0.75), ball('white', 0, 1.8, 0, 0.65, 0.6, 0.6), cone('orange', -0.1, 1.75, 0.4, 0.15, 0.4, HALF), ball('ink', -0.15, 1.9, 0.3, 0.1), ball('ink', 0.15, 1.9, 0.3, 0.1), range(3, (i) => ball('ink', 0, 1.35 - i * 0.2, 0.4 - (i === 2 ? 0.06 : 0), 0.1)),
    smile(0, 1.6, 0.3, 0.25, 0.3), bar('walnut', -0.35, 1.25, -0.85, 1.5, 0, 0.08), bar('walnut', -0.7, 1.45, -0.75, 1.65, 0, 0.06), bar('walnut', 0.35, 1.25, 0.85, 1.5, 0, 0.08), bar('walnut', 0.7, 1.45, 0.75, 1.65, 0, 0.06),
  );
  const PUDDLE = createToy(rod('water', 0, 0.02, 0, 1.5, 0.05), rod('water', 0.6, 0.02, 0.25, 0.6, 0.05));

  return {
    toys,
    things: {
      fr: [
        ...things('Une', 'cloche:bell flûte:flute perruque:wig tarte:pie gaufre:waffle glace:ice'),
        ...things('Un', 'réveil:clock bonnet:beanie gâteau:cake parasol frigo:fridge'),
      ],
      en: [...things('A', 'clock drum flute cap wig bun fan fridge'), ...things('Some', 'snow')],
    },
    stories: [
      {
        id: 'dragon',
        trays: {
          fr: tray('ré veil clo che flû te nou nours', 'clo-che flû-te ré-veil', 'nou-nours', 'té *ré *chéré', 'lan'),
          en: tray('cl dr fl l ock um ute amp', 'dr-um cl-ock fl-ute', 'l-amp', 'lock flock clamp *lute *amp', 'orse'),
        },
        told: { fr: ['Un dragon dort sur le pont !', 'Comment le réveiller ?', 'Il bâille… et l’escargot s’endort !'], en: ['A dragon sleeps on the bridge!', 'How to wake it up?', 'It yawns… and the snail nods off!'] },
        play() {
          const { got, end, how } = scene;
          const away = done(0.35, 1.1);
          const yawn = arc(part(end, 0.2, 1.4));
          add(TOYS.bridge, 1.5, -0.1, 0, 1.25);
          const shaken = got >= 0 && got < 0.4;
          // Awake, it flies over the bridge.
          add(got < 0 ? ASLEEP : AWAKE, 1.5 + away * 0.2, -0.1 - away * 0.8, 0.9 + away * (0.95 + sway(5, 0.1)) + (shaken ? 0.1 : 0), 0.9, yawn * 0.15, 1, 1 + (fret(2, 0.03)) + yawn * 0.15);
          if (got < 0) snore(0.45, 0.5, 1.5);
          if (how) give(0.1, 0.55, (how === 'drum' ? 0 : 0.35) + (got >= 0 && got < 1 && !scene.still ? Math.abs(Math.sin(got * 16)) * 0.15 : 0), 0.7, got >= 0 && got < 1 ? sway(30, 0.15) : 0);
          if (got >= 0 && got < 1.1) for (let i = 0; i < 3; i++) add(DOT[how === 'flute' ? 'purple' : 'brass'], 0.1 + Math.cos(i * 1.1 + 0.4) * (0.6 + got * 0.5), 0.6, 1.2 + Math.sin(i * 1.1 + 0.4) * (0.5 + got * 0.4), 0.15);
          if (yawn > 0.3) add(DOT.white, 0.35, -0.6, 2.3, 0.4 * yawn);
          if (end >= 1.3 && end < 2.7) {
            rider.turn = -0.2;
            snore(-0.75, 0.9, 1.1);
          }
        },
      },
      {
        id: 'pirate',
        trays: {
          fr: tray('cha peau bon net per ru que', 'bon-net cha-peau per-ru-que', '', 'peau bon net que chaque *ru *percha *rucha', 'lan'),
          en: tray('h c w b at ap ig', 'h-at c-ap w-ig', 'c-at', 'big bat bath chat what at chap', 'idge'),
        },
        told: { fr: ['Le pirate a froid à la tête !', 'Que mettre dessus ?', 'Le perroquet lui chipe tout !'], en: ['The pirate’s head is cold!', 'What can he wear?', 'The parrot steals it!'] },
        play() {
          const { how } = scene;
          const steal = ended(0.3, 0.9);
          const away = ended(0.9, 1.6);
          add(PIRATE, 1.4, -0.4, joy(0.25) + (steal >= 1 ? bounce(9, 0.1) : 0), 1, fret(3, 0.03));
          const [px, pl] = [2.3 - steal * 0.9 + away * 1.1, 1.0 + steal * 1.1 + away * 0.5 - arc(steal) * -0.2];
          add(PARROT, px, -0.2, pl + sway(6, 0.03), 0.95);
          if (!how) return;
          // Each one is worn in its way: low on the eyes, askew, or on the ears.
          const [lift, scale, turn] = how === 'beanie' ? [1.6, 0.8, 0] : how === 'cap' ? [1.65, 0.8, 0.2] : how === 'wig' ? [1.35, 0.9, 0] : [1.75, 0.8, -0.1];
          if (steal < 1) give(1.4, -0.3, lift + joy(0.25), scale, turn);
          else add(TOYS[how], px, -0.1, pl + 0.8, scale * 0.6, turn);
        },
      },
      {
        id: 'fete',
        trays: {
          fr: tray('gâ teau tar te gau fre nou nours', 'tar-te gâ-teau gau-fre', 'nou-nours', 'té gâte *frété *têteau', 'chel'),
          en: tray('c p b l ake ie un', 'p-ie b-un c-ake', 'l-ake', 'bake lie pun', 'orse'),
        },
        told: { fr: ['C’est l’anniversaire du cochon !', 'Que manger ?', 'Miam ! Il croque aussi l’assiette !'], en: ['It is the pig’s birthday!', 'What can he eat?', 'Yum! He eats the plate too!'] },
        play() {
          const { got, end, how } = scene;
          const bite = ended(0.3, 0.9);
          const full = ended(1.3, 1.7);
          add(PIG, 1.7, -0.7, joy(0.2), 1, fret(2, 0.03), 1 + full * 0.3, 1 - (got > 0.3 && got < 1.4 && !scene.still ? Math.abs(Math.sin(got * 12)) * 0.05 : 0));
          for (let i = 0; i < 3; i++) add(BALLOONS[i], 2.75 + i * 0.25, -1.4, 0.7 + (i % 2) * 0.4 + sway(2, 0.05, i), 0.7);
          add(TABLE, 1.35, 0.1, 0);
          if (bite < 1) add(PLATE, 1.35 + bite * 0.3, 0.1, 0.7 + bite * 0.5, 0.9 * (1 - bite * 0.5), bite * 1.2);
          // The cake is cut from the top, the pie flies to the snout, the others are thrown in the air.
          if (how === 'pie') give(1.65, 0.05, 0.95, 0.6, 0);
          else if (how === 'cake') give(1.35, 0.1, 0.75, 0.6, 0, end < 0 ? 0 : 0.01);
          else if (how) give(1.4, 0.05, 0.8 + (got >= 0 && got < 1 && !scene.still ? arc(got) * 1.3 : 0), 0.55, 0, got < 1 ? 0 : 1.4);
          if (how === 'cake' && got >= 0 && end < 0) for (let i = 0; i < 3; i++) add(DOT.white, 1.2 + i * 0.15, 0.2, 1.7 + got * 0.3 + i * 0.06, 0.15);
          if (bite >= 1 && end < 1.5) for (let i = 0; i < 4; i++) add(DOT.white, 1.4 + i * 0.2, 0, 1.2 - ((end * 1.4 + i * 0.3) % 1) * 0.8, 0.1);
        },
      },
      {
        id: 'bonhomme',
        trays: {
          fr: tray('pa ra sol fri go gla ce', 'fri-go gla-ce pa-ra-sol', '', 'ce sol race rapace *para *râpa *frira *fripa *glacera', 'chel'),
          en: tray('f sn fr c an ow idge', 'f-an sn-ow fr-idge', '', 'can cow an *ow *franc', 'orse'),
        },
        told: { fr: ['Le bonhomme de neige fond !', 'Que lui apporter ?', 'Brrr ! Maintenant, il a trop froid !'], en: ['The snowman is melting!', 'What can cool him?', 'Brrr! Now he is too cold!'] },
        play() {
          const { got, how } = scene;
          const cool = done(0, 0.6);
          const cold = ended(0.3, 0.8);
          add(SUN, 2.7, -2.2, 2, 0.9 + sway(2, 0.03));
          add(PUDDLE, 1.45, -0.3, 0.03, (1 - cool * 0.7));
          const inside = how === 'fridge';
          add(SNOWMAN, 1.45 + (cold > 0 ? sway(34, 0.03) : 0), -0.4, joy(0.2), 1, got < 0 ? 0.08 + sway(2, 0.03) : 0, 1.1 - cool * 0.1, 0.75 + cool * 0.25);
          if (got < 0) for (let i = 0; i < 4; i++) add(DOT.water, 1.05 + i * 0.3, 0.1, 1.4 - turns(0.8, i * 0.35) * 1.3, 0.15);
          if (how === 'parasol') give(1.75, -0.75, 0.8);
          else if (inside) give(1.45, -0.95, 0, 1.45);
          else if (how === 'ice') give(0.8, -0.1, 1.0, 0.6, 0.15);
          else if (how) give(how === 'fan' ? 0.35 : 1.45, how === 'fan' ? 0.1 : -0.5, how === 'fan' ? 0 : 2.1, how === 'fan' ? 0.9 : 0.8, how === 'snow' ? sway(1, 0.3) : 0);
          if (got >= 0 && how !== 'parasol') for (let i = 0; i < 6; i++) add(how === 'fan' ? DOT.water : DOT.white, how === 'fan' ? 0.7 + turns(1.3, i * 0.17) * 1.2 : 0.7 + i * 0.3, 0.2, how === 'fan' ? 0.6 + (i % 3) * 0.3 : 2.1 - turns(0.6, i * 0.35) * 1.9, how === 'fan' ? 0.09 : 0.15);
          if (cold > 0) {
            add(TOYS.scarf, 1.45, -0.35, 2 - cold * 1, 0.75);
            for (let i = 0; i < 3; i++) add(DOT.blue, 1.2 + i * 0.2, 0.15, 1.4 - i * 0.02, 0.1 * cold, 0, 0.7, 2.4);
          }
        },
      },
    ],
  };
};
