/** The last six: the moon, the octopus, the king, the boat, the crocodile and the hedgehog. docs/HOP_STORIES.md */
import type { Paint } from '../../../gl3d/toys/paints';
import type { Part, Toy } from '../../../gl3d/toys/toy';
import type { Book } from '../book';
import type { Kit } from './kit';
import type { Props } from './props';

export const third = ([add, arc, ball, bar,, block, bounce, cone, createToy, done, DOT, ended, eye, fret, give, HALF, joy, light, part,, range, rider, rod, scene, smile, sway, things, TOYS, tray, turns,, wheel]: Kit, { BALLOONS, BOOT, SEA, shoe, snore }: Props): Book => {
  const both = (make: (side: -1 | 1) => readonly Part[]): readonly Part[] => [...make(-1), ...make(1)];
  /** For a hand: one bag, or fingers. */
  const mitten = (paint: Paint, fingers: number) => createToy(
    ball(paint, 0, 0.7, 0, 0.8, 0.9, 0.45), ball(paint, 0.45, 0.6, 0, 0.3, 0.6, 0.35, -0.7), rod('white', 0, 0.2, 0, 0.7, 0.35),
    fingers ? range(fingers, (i) => ball(paint, -0.3 + i * 0.2, 1.2 - Math.abs(i - 1.5) * 0.08, 0, 0.2, 0.6, 0.25)) : ball(paint, 0, 1, 0, 0.8, 0.7, 0.4),
  );

  const toys: Record<string, Toy> = {
    /** Also for the chick, in start.ts. */
    crane: createToy(
      block('ink', -0.4, 0.15, 0, 0.9, 0.3, 0.7, 0.1), block('yellow', -0.4, 0.5, 0, 0.7, 0.5, 0.6, 0.06), block('blue', -0.25, 0.55, 0.02, 0.3, 0.25, 0.6, 0.03), bar('yellow', -0.5, 0.7, 0.5, 1.75, 0, 0.15), rod('ink', 0.5, 1.35, 0, 0.05, 0.6),
      bar('grey', 0.5, 1.05, 0.5, 0.95, 0, 0.1),
    ),
    net: createToy(bar('walnut', 0.7, 0.06, 0.1, 0.9, 0, 0.1), range(8, (i) => { const [a, b] = [i, i + 1].map((k) => k * 0.785); return bar('red', -0.25 + Math.cos(a) * 0.45, 1.2 + Math.sin(a) * 0.45, -0.25 + Math.cos(b) * 0.45, 1.2 + Math.sin(b) * 0.45, 0, 0.1); }), range(3, (i) => [bar('white', -0.5 + i * 0.25, 0.8, -0.5 + i * 0.25, 1.6, -0.04, 0.04), bar('white', -0.6, 1 + i * 0.25, 0.15, 1 + i * 0.25, -0.04, 0.04)]).flat()),
    boot: BOOT,
    slipper: createToy(ball('blue', 0, 0.25, 0, 1.4, 0.5, 0.7), ball('cream', 0.3, 0.4, 0, 0.8, 0.35, 0.6), ball('red', -0.4, 0.55, 0, 0.3)),
    sock: createToy(shoe('white', 'red', 'red', 0.9).parts, range(2, (i) => rod('red', 0.2, 0.6 + i * 0.3, 0, 0.6, 0.15))),
    mitten: mitten('green', 0),
    glove: mitten('orange', 4),
    guitar: createToy(ball('wood', 0, 0.4, 0, 1, 0.8, 0.3), ball('wood', 0, 0.8, 0, 0.7, 0.6, 0.3), wheel('ink', 0, 0.6, 0.1, 0.3, 0.1), bar('walnut', 0, 0.9, 0, 1.6, 0.1, 0.15), block('walnut', 0, 1.7, 0.1, 0.3, 0.3, 0.1, 0.04), bar('ink', -0.2, 0.3, 0.2, 0.3, 0.15, 0.08), bar('white', 0, 0.3, 0, 1.6, 0.2, 0.03)),
    ball: createToy(ball('red', 0, 0.6, 0, 1.2), wheel('white', 0, 0.6, 0, 1.2, 0.3), wheel('blue', 0, 0.6, 0, 0.6, 1.1)),
    cork: createToy(cone('wood', 0, -0.2, 0, 1.9, 2.4), rod('wood', 0, 0.35, 0, 0.8, 0.7), rod('pine', 0, 0.8, 0, 1, 0.4), range(4, (i) => ball('walnut', -0.3 + i * 0.2, 0.3 + (i % 2) * 0.5, 0.4, 0.09))),
    book: createToy(both((s) => [block('blue', s * 0.4, 0.55, -0.06, 0.8, 1, 0.08, 0.03, s * 0.08), block('white', s * 0.4, 0.6, 0, 0.7, 0.9, 0.08, 0.02, s * 0.08), ...range(3, (i) => bar('grey', s * 0.4 - 0.2, 0.8 - i * 0.2, s * 0.4 + 0.2, 0.8 - i * 0.2, 0.06, 0.05))])),
    sheep: createToy(range(7, (i) => ball('white', 0.15 + Math.cos(i * 0.9) * 0.35, 0.7 + Math.sin(i * 0.9) * 0.25, 0, 0.6)), range(4, (i) => rod('ink', i % 2 ? 0.45 : -0.1, 0.2, i < 2 ? 0.15 : -0.15, 0.15, 0.4)), ball('ink', -0.5, 0.9, 0.1, 0.45, 0.55, 0.4), ball('white', -0.4, 1.2, 0.06, 0.4, 0.25, 0.35), eye(-0.55, 1, 0.3, 0.15)),
    pillow: createToy(block('white', 0, 0.45, 0, 1.3, 0.7, 0.6, 0.3), both((s) => [ball('blue', s * 0.6, 0.7, 0, 0.2), ball('blue', s * 0.6, 0.15, 0, 0.2), bar('blue', s * 0.25, 0.2, s * 0.25, 0.7, 0.3, 0.08)])),
    bed: createToy(block('wood', -0.8, 0.6, 0, 0.15, 1.2, 0.9, 0.05), block('wood', 0.8, 0.35, 0, 0.15, 0.7, 0.9, 0.05), block('white', 0, 0.4, 0, 1.6, 0.3, 0.8, 0.08), block('red', 0.2, 0.5, 0, 1.1, 0.3, 0.84, 0.1), ball('white', -0.55, 0.6, 0, 0.45, 0.25, 0.6)),
    sponge: createToy(block('yellow', 0, 0.45, 0, 1.3, 0.8, 0.7, 0.15), range(8, (i) => ball('orange', -0.5 + (i % 4) * 0.35, 0.3 + (i % 3) * 0.2, 0.35, 0.15, 0.15, 0.06))),
    wool: createToy(ball('pink', 0, 0.55, 0, 1.1), range(4, (i) => bar('red', -0.4 + i * 0.1, 0.3 + i * 0.2, 0.2 + i * 0.08, 0.2 + i * 0.2, 0.45 - Math.abs(i - 1.5) * 0.08, 0.05)), bar('pink', 0.3, 0.1, 0.9, 0.06, 0.1, 0.07)),
  };

  const LUNA = createToy(ball('yellow', 0, 0.6, 0, 1.2, 1.2, 0.8), eye(-0.2, 0.7, 0.35, 0.2), eye(0.2, 0.7, 0.35, 0.2), smile(0, 0.4, 0.4, 0.3, 0.5), both((s) => [ball('orange', s * 0.35, 0.45, 0.3, 0.2, 0.1, 0.08)]));
  const FROG = createToy(ball('green', 0, 0.25, 0, 0.7, 0.5, 0.5), both((s) => [ball('green', s * 0.2, 0.55, 0.04, 0.25), ...eye(s * 0.2, 0.6, 0.1, 0.2), ball('leaf', s * 0.35, 0.15, 0.06, 0.25, 0.3, 0.4)]), smile(0, 0.3, 0.25, 0.3, 0.4));
  /** Eight feet, 0.25 metres apart. */
  const FEET = range(8, (i) => -0.9 + i * 0.25);
  const OCTOPUS = createToy(
    ball('purple', 0, 1.3, 0, 1.2, 1.3, 1), both((s) => [...eye(s * 0.2, 1.3, 0.4, 0.25), ball('pink', s * 0.4, 1.1, 0.35, 0.2, 0.1, 0.08)]), smile(0, 1, 0.4, 0.25, 0.4), range(3, (i) => ball('pink', -0.2 + i * 0.25, 1.8 - (i % 2) * 0.1, 0.3, 0.15, 0.1, 0.08)),
    FEET.map((x, i) => [bar('purple', x * 0.4, 0.8, x, 0.45, (i % 2) * 0.2, 0.25), bar('purple', x, 0.45, x, 0.15, (i % 2) * 0.2, 0.2)]).flat(),
  );
  const king = (glad: boolean) => createToy(
    cone('red', 0, 0.8, 0, 1.5, 1.6), rod('white', 0, 0.1, 0, 1.4, 0.2), ball('pine', 0, 1.5, 0, 0.8, 0.7, 0.7), ball('white', 0, 1.2, 0.2, 0.7, 0.6, 0.45), ball('white', 0, 0.9, 0.2, 0.4, 0.5, 0.3), ball('pink', 0, 1.4, 0.4, 0.2),
    both((s) => [...eye(s * 0.15, 1.6, 0.3, 0.15), bar('white', s * 0.08, glad ? 1.7 : 1.7, s * 0.3, glad ? 1.7 : 1.8, 0.3, 0.07), bar('red', s * 0.35, 1.1, s * 0.6, 0.8, 0.2, 0.25), ball('pine', s * 0.6, 0.7, 0.25, 0.2)]),
    glad ? ball('red', 0, 1.2, 0.4, 0.35, 0.3, 0.08) : bar('ink', -0.1, 1.2, 0.1, 1.2, 0.4, 0.05),
  );
  const [GRIM, GLAD] = [king(false), king(true)];
  const CROWN = createToy(rod('yellow', 0, 0.1, 0, 0.7, 0.2), range(5, (i) => [cone('yellow', -0.3 + i * 0.15, 0.3, 0.2 - Math.abs(i - 2) * 0.1, 0.2, 0.35), ball(i % 2 ? 'blue' : 'red', -0.3 + i * 0.15, 0.1, 0.35 - Math.abs(i - 2) * 0.09, 0.1)]).flat());
  const HULL = createToy(block('red', 0, 0.35, 0, 1.6, 0.5, 0.8, 0.2), both((s) => [bar('red', s * 0.7, 0.35, s * 1.1, 0.8, 0, 0.35)]), block('walnut', 0, 0.6, 0, 1.4, 0.06, 0.6, 0.02), bar('cream', -0.8, 0.55, 0.8, 0.55, 0.4, 0.09), wheel('ink', -0.45, 0.3, 0.4, 0.25, 0.15));
  const DUCK = createToy(ball('yellow', 0.1, 0.35, 0, 0.8, 0.6, 0.6), ball('yellow', -0.2, 0.8, 0, 0.55), cone('orange', -0.5, 0.8, 0, 0.2, 0.3, HALF), eye(-0.3, 0.9, 0.2, 0.15), ball('orange', 0.2, 0.35, 0.3, 0.45, 0.3, 0.15, 0.3), cone('yellow', 0.5, 0.5, 0, 0.25, 0.35, -0.8));
  /** On its back, its nose to the snail. */
  const crocodile = (asleep: boolean) => createToy(
    ball('green', 0.3, 0.35, 0, 1.6, 0.6, 0.8), ball('yellow', 0.3, 0.45, 0.1, 1.2, 0.55, 0.6), bar('green', 1, 0.3, 1.5, 0.2, 0, 0.3), bar('green', 1.5, 0.2, 1.9, 0.25, 0, 0.2), both((s) => [ball('green', 0.3 + s * 0.45, 0.7, 0.25, 0.2, 0.4, 0.2)]),
    ball('green', -0.6, 0.45, 0.04, 0.7, 0.6, 0.7), bar('green', -0.8, 0.35, -1.4, 0.35, 0.1, 0.35), ball('green', -1.5, 0.5, 0.1, 0.25), range(5, (i) => cone('white', -1.4 + i * 0.15, 0.3, 0.3, 0.1, 0.15, Math.PI)),
    range(2, (i) => (asleep ? [bar('ink', -0.8 + i * 0.3, 0.7, -0.6 + i * 0.3, 0.7, 0.35, 0.06)] : eye(-0.7 + i * 0.3, 0.8, 0.25, 0.3))).flat(),
  );
  const [RESTLESS, SOUND] = [crocodile(false), crocodile(true)];
  /** The ends of its spines: where corks and wool are put. */
  const SPINES = range(9, (i) => [0.15 + Math.cos(i * 0.4 - 0.1) * 0.8, 0.5 + Math.sin(i * 0.4 - 0.1) * 0.7] as const);
  const HEDGEHOG = createToy(
    ball('walnut', 0.15, 0.5, 0, 1.2, 1, 0.9), SPINES.map(([x, y], i) => cone('ink', 0.15 + (x - 0.15) * 0.7, 0.5 + (y - 0.5) * 0.7, 0, 0.25, 0.5, i * 0.4 - 0.1 - HALF)), range(6, (i) => cone('ink', -0.1 + (i % 3) * 0.25, 0.6 + Math.floor(i / 3) * 0.2, 0.35, 0.15, 0.3, -0.5)),
    ball('pine', -0.45, 0.45, 0.1, 0.6, 0.55, 0.6), cone('pine', -0.8, 0.4, 0.1, 0.3, 0.35, HALF), ball('ink', -1, 0.4, 0.1, 0.15), eye(-0.55, 0.55, 0.35, 0.15), eye(-0.35, 0.55, 0.4, 0.15), both((s) => [ball('pine', 0.1 + s * 0.3, 0.08, 0.3, 0.3, 0.2, 0.3)]),
  );

  return {
    toys,
    things: {
      fr: [
        ...things('Un', 'filet:net chausson:slipper bouchon:cork livre:book mouton:sheep oreiller:pillow manteau:coat'), ...things('Une', 'botte:boot moufle:mitten guitare:guitar éponge:sponge'), ...things('De', 'laine:wool').map((thing) => ({ ...thing, article: 'De la' })),
      ],
      en: [...things('A', 'net boot sock glove ball cork book sheep bed'), ...things('Some', 'wool')],
    },
    stories: [
      {
        id: 'lune',
        sky: 'ink',
        trays: {
          fr: tray('fi let fu sée cor de bal lon', 'fi-let fu-sée cor-de', 'bal-lon', 'cor décor défi bal ballet filon *fi *let *corsée', 'nours'),
          en: tray('n r cr l et ope ane', 'n-et r-ope cr-ane', '', 'nope ridge let lope lane open', 'idge'),
        },
        told: { fr: ['La lune est tombée dans la mare !', 'Comment la sortir ?', 'Une grenouille est montée avec elle !'], en: ['The moon fell into the pond!', 'What can lift it out?', 'A frog went up with it!'] },
        play() {
          const { got, end, how, still } = scene;
          const up = done(0.15, 1.5);
          // Thrown by the net, pulled by the rope little by little, or straight up with the machine.
          const [x, lift] = [1.5 + (how === 'net' ? arc(up) * 0.7 : 0), 0.2 + up * 1.95 + (how === 'rope' && up < 1 && !still ? Math.sin(up * 25) * 0.1 : 0) + sway(2, 0.05)];
          light(1.3, 0.35 + up * 0.65);
          add(TOYS.lake, 1.5, -0.4, 0, 1.4);
          add(LUNA, x, -0.4 - up * 0.8, lift, 0.95, fret(3, 0.1));
          for (let i = 0; i < 4 && got < 0.8; i++) add(DOT.white, 0.8 + i * 0.45, 0.35, 0.1 + (arc(part(got, 0.1, 0.8)) * (1 + (i % 2) * 0.4)), 0.15);
          if (how === 'net') give(x + 0.35, 0.2, -0.2 + up * 0.7, 1, arc(up) * 0.5);
          else if (how === 'rope') give(x, -0.3 - up * 0.8, lift - 0.15, 1.3);
          else if (how === 'rocket') give(x - 0.8, 0.2 - up * 0.9, lift - 0.1, 0.9);
          else give(0.7, -0.5, up * 0.2, 1.4 + up * 0.35);
          if (how === 'rocket' && up > 0 && up < 1) for (let i = 0; i < 4; i++) add(DOT.white, x - 0.3 + i * 0.2, 0.1, lift - 0.9 - (i % 2) * 0.2, 0.3);
          if (end >= 0) add(FROG, x, -1.1, lift + 1 + (still ? 0 : arc((end * 1.4) % 1) * 0.35), 0.9 * ended(0.1, 0.4));
        },
      },
      {
        id: 'pieuvre',
        trays: {
          fr: tray('bot te mou fle chaus son bal lon', 'bot-te mou-fle chaus-son', 'bal-lon', 'mou son bal *bot *balte', 'gie'),
          en: tray('s b gl m ock oot ove', 's-ock b-oot gl-ove', '', 'soot boots gloves move moves *smock *mock *mocks *moot *moots', 'ork'),
        },
        told: { fr: ['La pieuvre a froid aux pieds !', 'Que lui mettre ?', 'L’escargot s’en fait un chapeau !'], en: ['The octopus has cold feet!', 'What can it wear?', 'The snail wears one as a hat!'] },
        play() {
          const { got, end, how, still } = scene;
          const cold = got < 0;
          const [x, lift] = [1.6 + (fret(30, 0.035)), joy(0.2)];
          add(OCTOPUS, x, -0.4, lift, 1.1);
          // Boots stamp, one after the other; socks and slippers slide; hands wave.
          for (let i = 0; i < 8; i++) {
            const foot = x + FEET[i] * 1.1;
            if (cold) {
              if (i % 2) add(DOT.water, foot, 0, 0.1, 0.2);
            } else if (how) {
              const beat = still ? 0 : how === 'boot' ? bounce(8, 0.2, i % 2 ? 1.55 : 0) : how === 'mitten' || how === 'glove' ? 0.1 + sway(7, 0.1, i) : 0;
              const on = part(got, i * 0.1, 0.2 + i * 0.1);
              add(TOYS[how], foot, -0.2 + (i % 2) * 0.3, lift + beat, 0.35 * on, how === 'boot' || how === 'sock' || how === 'slipper' ? 0 : sway(7, 0.3, i));
            }
          }
          if (end < 0) give(0.1, 0.4, 0, 0.7, 0, 0.7);
          else {
            const jump = ended(0.2, 0.9);
            give(0.1 - jump * 1.15, 0.4 + jump * 0.5, arc(jump) * 1.1 + jump * 1.1, 0.6, jump * 0.3);
          }
        },
      },
      {
        id: 'roi',
        trays: {
          fr: tray('bal lon mas que gui ta re', 'bal-lon mas-que gui-ta-re', '', 'bal mas que gui ta talon *quêta *rétamas *ré', 'nours'),
          en: tray('b m fl t all ask ute', 'b-all m-ask fl-ute', '', 'mall mute flask tall task all ask *bask', 'orse'),
        },
        told: { fr: ['Le roi ne rit jamais !', 'Que lui montrer ?', 'Ha ha ! Sa couronne tombe sur son nez !'], en: ['The king never laughs!', 'What can make him laugh?', 'Ha ha! His crown falls on his nose!'] },
        play() {
          const { got, end, how, still } = scene;
          const laugh = got > 0.7;
          const fall = ended(0.3, 0.7);
          const shake = laugh ? bounce(12, 0.09) : 0;
          add(laugh ? GLAD : GRIM, 1.9, -0.6, shake, 1, laugh ? sway(12, 0.04) : 0);
          add(CROWN, 1.9 - fall * 0.04, -0.6 + fall * 0.2, shake + 1.85 - fall * 0.4, (1 + fall * 0.2), fall * 0.1);
          const t = still ? 0.3 : got;
          // The balloon flies about as it empties, the ball bounces from head to head, the mask jumps out, and music goes up.
          if (how === 'balloon') give(0.7 + Math.sin(t * 5) * 0.7, 0.3, 1 + Math.cos(t * 7) * 0.6, 0.8 - part(got, 0, 2) * 0.4, Math.sin(t * 5) * 0.8);
          else if (how === 'ball') give(0.5 + sway(4, 0.8), 0.3, got < 0 ? 0 : bounce(8, 1.5), 0.6, t * 4);
          else if (how === 'mask') give(0.7, 0.2, got < 0 ? 0 : bounce(5, 0.7), 0.95);
          else give(0.6, 0.2, 0.3, 0.85, sway(6, 0.25));
          if ((how === 'guitar' || how === 'flute') && got >= 0 && end < 0) for (let i = 0; i < 4; i++) {
            const rise = turns(0.6, i * 0.25);
            add(i % 2 ? DOT.purple : DOT.red, 0.5 + i * 0.25, 0.4, 1.3 + rise * 1.1, 0.2);
            add(DOT.ink, 0.6 + i * 0.25, 0.4, 1.5 + rise * 1.1, 0.06, 0, 1, 5);
          }
        },
      },
      {
        id: 'barque',
        trays: {
          fr: tray('plan che bou chon ru ban nou nours', 'ru-ban bou-chon plan-che', 'nou-nours', 'plan *ru *ban', 'gla'),
          en: tray('pl c t b ank ork ape', 'c-ork t-ape pl-ank', '', 'cape tank bank ape', 'idge'),
        },
        told: { fr: ['La barque du canard a un trou !', 'Comment le boucher ?', 'Plop ! Le canard prend une douche !'], en: ['The duck’s boat has a hole!', 'What can stop the water?', 'Plop! The duck gets a shower!'] },
        play() {
          const { got, how } = scene;
          const shut = done(0.1, 0.4);
          const burst = ended(0.3, 0.7);
          const low = 0.25 * (1 - done(0.3, 1.1));
          const rock = sway(2.4, 0.05);
          add(SEA, 1.7, -0.4, 0);
          add(HULL, 1.7, -0.3, 0.06 - low, 1.1, rock);
          add(DUCK, 1.8, -0.3, 0.7 - low + burst * (0.9 + sway(9, 0.1)) + joy(0.15), 1, got < 0 ? sway(9, 0.08) : burst * sway(9, 0.2));
          // The water comes out of the hole, and at the end under the duck.
          if (shut < 1) for (let i = 0; i < 6; i++) { const fly = turns(1.2, i / 6); add(DOT.water, 1.1 - fly * 0.75, 0.4, 0.4 - low + arc(fly) * 0.7, 0.2 * (1 - shut)); }
          if (burst > 0) for (let i = 0; i < 10; i++) { const fly = turns(1.1, i / 10); add(i % 3 ? DOT.water : DOT.white, 1.8 + (i % 2 ? 1 : -1) * fly * 0.8, 0.1, 0.9 + (burst + arc(fly) * 0.6 - fly * fly) * 1.5, 0.25); }
          if (how === 'cork') give(1.15, 0.35, 0.25 - low, 0.35);
          else if (how === 'tape') give(0.5, 0.6, 0.1, 0.5);
          else if (how) give(1.4, 0.4, 0.06 - low, 0.85, -0.4);
          if (how === 'tape' && got >= 0) for (let i = 0; i < 4; i++) add(DOT.red, 1.05 + i * 0.07, 0.3, 0.3 - low + (i % 2) * 0.1, 0.3 * shut, 0, 1.3, 0.5);
        },
      },
      {
        id: 'nuitblanche',
        sky: 'ink',
        trays: {
          fr: tray('li vre mou ton o reil ler', 'li-vre mou-ton o-reil-ler', '', 'mou ton mouler *li', 'chel'),
          en: tray('b sh h l ook eep ed', 'b-ed b-ook sh-eep', '', 'bled booked beep beeped shook shed hook hooked look looked led *bleep *ed', 'idge'),
        },
        told: { fr: ['Le crocodile n’arrive pas à dormir !', 'Que lui faut-il ?', 'Il ronfle : plus personne ne dort !'], en: ['The crocodile cannot sleep!', 'What does it need?', 'It snores: nobody sleeps any more!'] },
        play() {
          const { got, end, how, still } = scene;
          const slept = got > 1.2;
          const raise = how === 'bed' ? 0.6 * done(0, 0.4) : 0;
          const breath = end >= 0 ? bounce(3, 0.15) : 0;
          light(1.4, 0.55);
          if (how === 'bed') give(1.75, -0.45, 0, 1.6);
          add(slept ? SOUND : RESTLESS, 1.5, -0.3, raise + (got < 0 ? bounce(6, 0.05) : 0), 1, fret(4, 0.05), 1, 1 + breath);
          if (how === 'pillow') give(0.8, -0.5, 0.02, 0.9);
          else if (how === 'book') give(0.9, 0.1, 1.15 + sway(2, 0.04), 0.9, sway(2, 0.08));
          // One sheep after another jumps over it.
          else if (how === 'sheep') for (let i = 0; i < (got < 0 ? 1 : 3); i++) {
            const leap = got < 0 || still ? 0.15 + i * 0.3 : turns(0.45, i / 3);
            if (end < 0) give(3.1 - leap * 3, 0.1, 0.1 + arc(leap) * 1.7, 0.6, (leap - 0.5) * 0.7);
          }
          if (slept) snore(0.15, 0.3, 0.8 + raise);
          if (end >= 0) {
            for (let i = 0; i < 6; i++) add(DOT.white, -0.2 - i * 0.2, 0.3, 0.8 + raise + (i % 2) * 0.3 + sway(3, 0.1, i), 0.1 + breath * 1.2);
            rider.lift = breath * 2.4;
            rider.turn = sway(6, 0.08);
          }
        },
      },
      {
        id: 'herisson',
        trays: {
          fr: tray('man teau é pon ge lai ne', 'lai-ne man-teau é-pon-ge', '', 'man manne *pongé *gelai', 'chel'),
          en: tray('c w b f oat ool ork', 'c-oat w-ool c-ork', 'b-oat', 'cool work fool fork oat', 'idge'),
        },
        told: { fr: ['Un hérisson à la fête des ballons !', 'Que mettre dessus ?', 'Paf ! Il restait un piquant !'], en: ['A hedgehog among the balloons!', 'What can cover its spines?', 'Pop! One spine was left!'] },
        play() {
          const { got, end, how } = scene;
          const pop = part(end, 0.5, 1.1);
          const near = done(0.4, 1.2);
          // The balloons keep away from it, then come close.
          for (let i = 0; i < 6; i++) if (i || pop <= 0) add(BALLOONS[i % 3], 0.65 + i * 0.45, -1 + (i % 2) * 0.3, 2.15 - near * (0.5 + (i % 2) * 0.2) + sway(2, 0.07, i) + (got < 0 ? bounce(5, 0.1, i) : 0), 0.7);
          add(HEDGEHOG, 1.7, -0.2, joy(0.2), 1.05, fret(3, 0.03), 1, end > 0.5 ? 0.85 : 1);
          if (how === 'coat') give(1.9, 0.02, 0.1 + joy(0.2), 0.95);
          else if (how === 'sponge') give(1.9, 0, 0.7 + joy(0.2));
          else if (how) {
            give(0.35, 0.5, 0, 0.6);
            if (got >= 0) for (let i = 0; i < 9; i++) add(how === 'wool' ? DOT.pink : DOT.brass, 1.7 + SPINES[i][0] * 1.05, -0.1, SPINES[i][1] * 1.05 + joy(0.2), (how === 'wool' ? 0.45 : 0.25) * part(got, i * 0.06, 0.2 + i * 0.06));
          }
          if (pop > 0 && pop < 1) for (let i = 0; i < 8; i++) add(i % 2 ? DOT.red : DOT.yellow, 0.7 + Math.cos(i * 0.785) * pop * 0.9, 0, 2 + Math.sin(i * 0.785) * pop * 0.9, 0.25 * (1 - pop * 0.6));
        },
      },
    ],
  };
};
