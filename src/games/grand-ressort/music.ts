/** 4. The music box: drums with pins, bellows, a dancer on her tray, and machines that only go on the spring that the toy gives them. */
import type { Mover, Wind } from '../../platform';
import { type Chunk, join } from './chunks';
import { type Hush, runsOf, type ToyLevel } from './toy';

/** The top of a drum that turns under the feet: `x`, `y` its highest place, `wide` what comes out of the floor, `spin` its speed to the right. Its pins are steps. */
function drum(x: number, y: number, radius: number, wide: number, spin: number, pins: number): Mover[] {
  const every = (2 * Math.PI * radius) / Math.abs(spin);
  const over = radius + 1.8;
  return [
    { x: x - wide / 2, y: y - 0.6, w: wide, h: 0.6, dome: radius, spin, every },
    ...Array.from({ length: pins }, (_, i): Mover => ({ x, y: y - radius, w: 1.5, h: 0.3, every, ahead: (i / pins) * every, turn: -Math.sign(spin) * over })),
  ];
}
/** The floors of a tray around its dancer: from the left, up behind her, to the right, then back in front of her. */
const tray = (x: number, y: number, reach: number, high: number, count: number, every: number, runs?: number): Mover[] =>
  Array.from({ length: count }, (_, i) => ({ x, y, w: 2.6, h: 0.4, every, ahead: (i / count) * every, turn: -reach, high, ...(runs !== undefined && { runs }) }));
/** A bellows under a hole: its breath carries the toy. */
const breath = (x: number, w: number, ahead: number, h = 7): Wind => ({ x, y: -2, w, h, lift: 66, every: 3, ahead, on: 0.6 });

const blade = (x: number, y: number, bounce: number): Mover => ({ x, y: y - 0.2, w: 2, h: 0.2, every: 1, bounce });
/** The blades of a comb: each throws as high as it is long. The bar behind them is drawn from the first one. */
const comb = (x: number, y: number, step: number, throws: readonly number[]): Mover[] => throws.map((bounce, i) => blade(x + i * 2.4, y + i * step, bounce));

/** What goes with the music, and the lid. */
const [MUSIC, LID] = [runsOf(3), runsOf(4)];
const HUSH: Omit<Hush, 'shown'> = { every: 8, music: 4.5, runs: MUSIC };
/** Steps that rise for the silence only: there a moment before it, gone a moment before it ends. */
const bridge = (x: number, y: number, count: number): Mover[] => Array.from({ length: count }, (_, i) => ({ x: x + i * 3.6, y: y - 0.3, w: 3.4, h: 0.3, every: HUSH.every, ahead: HUSH.every - HUSH.music + 0.2, path: [[0, -7]], strike: [0.45, 0.05, 0.38] }));
/** A foot of felt that beats three times in each music, and is up when the music stops. */
const damper = (x: number, y: number, i: number): Mover => ({ x, y, w: 2.4, h: 4, solid: true, every: HUSH.music / 3, ahead: 0.08 + 0.12 * (i % 3), path: [[0, -4.2]], strike: [0.5, 0.08, 0.14], runs: MUSIC });
const wheel = (x: number, y: number, radius: number, count: number, every: number, runs: number, w = 2.4): Mover[] => Array.from({ length: count }, (_, i) => ({ x, y, w, h: 0.4, every, ahead: (i / count) * every, turn: -radius, runs }));

const CHUNKS: readonly Chunk[] = [
  // Out of the lock, on velvet.
  { raise: 4, look: 'lock', rows: [
    '                 * *        ',
    '                #####       ',
    '  A    * * *    #####    L  ',
    '############################',
  ] },
  // The first drum turns the good way, and there is no hole around it.
  { raise: 4, look: 'drum', rows: [
    '           *  *  *        ',
    '                          ',
    '                          ',
    '                          ',
    '        *         *       ',
    '                          ',
    '######              ######',
    '######              ######',
    '##########################',
  ], movers: drum(13, 4, 12, 14, 2.1, 18) },
  // The first machine: it waits for a spring.
  { raise: 4, rows: [
    '                  *  *            ',
    '                                  ',
    ' L  S      *                   L  ',
    '##############            ########',
  ], winders: [{ x: 9.5, y: 1, w: 2, runs: runsOf(0) }], movers: [{ x: 14, y: 0.58, w: 3, h: 0.4, every: 6, path: [[9, 0]], runs: runsOf(0) }] },
  // The second drum turns against the way: only its pins lead to the shelf.
  { raise: 4, look: 'drum', rows: [
    '            *   *   *         ',
    '                              ',
    '                              ',
    '                              ',
    '                            L ',
    '                      ########',
    '                      ########',
    '######                ########',
  ], movers: drum(14, 2.2, 11, 12, -2.5, 14) },
  // The comb, over a floor: each blade bends, sings and throws.
  { raise: 6, look: 'comb', rows: [
    '                   *   *       ',
    '              *                ',
    '         *                     ',
    '                               ',
    '                               ',
    '                            L  ',
    '                          #####',
    '                          #####',
    '###############################',
  ], movers: comb(6, 2, 0.3, [2, 2.4, 2.8, 3.2, 3.6, 4, 4.4, 4.8]) },
  // Three breaths over a hole.
  { raise: 8, rows: [
    '        *       *       *           ',
    '                                    ',
    '                                    ',
    '                                    ',
    '                                    ',
    '                             L      ',
    '######      ##      ##      ########',
  ], winds: [breath(6, 6, 0), breath(14, 6, 1), breath(22, 6, 2)] },
  // Blades over nothing: down the scale, then up.
  { raise: 8, look: 'comb', rows: [
    '                                *         ',
    '        *                    *            ',
    '            *             *               ',
    '                *     *                   ',
    '                   *                      ',
    '                                          ',
    '                                          ',
    '    L                               L     ',
    '######                              ######',
  ], movers: [...comb(6.4, 1, -0.3, [4.4, 3.9, 3.4, 2.9, 2.4]), ...comb(21, 0.2, 0.3, [2.6, 3, 3.4, 3.8, 4.2, 4.6])] },
  // The dancer: behind her, then on.
  { raise: 8, look: 'dance', rows: [
    '            *         *         ',
    '                                ',
    '                                ',
    '  *                       L     ',
    '#######        *         #######',
  ], movers: tray(16, 0.78, 7.2, 1.7, 4, 11) },
  // To breathe: springs and gears.
  { raise: 8, look: 'works', rows: [
    '            * * *             * *       ',
    '           #######           ####       ',
    '                      * *               ',
    '                     #####              ',
    '      *                                 ',
    '                                        ',
    '      S         L           S         L ',
    '########################################',
  ] },
  // Down in the well: a stair of blades that throws from one side to the other.
  { raise: 1, look: 'comb', rows: [
    '                    *             ',
    '                          *       ',
    '                                  ',
    '              *                   ',
    '                                  ',
    '                              L   ',
    '######                  ##########',
    '######          *       ##########',
    '######                  ##########',
    '######                  ##########',
    '######                  ##########',
    '######                  ##########',
    '######  *   *           ##########',
    '##################################',
  ], movers: [blade(9, 2.4, 3.6), blade(13.6, 4.4, 3.2), blade(9.4, 6.2, 3.4), blade(14.6, 7.4, 3.4), blade(19.4, 7.8, 3)] },
  // A wheel that goes on what one gives it. Who has kept enough jumps to the high shelf.
  { raise: 8, look: 'works', rows: [
    '                               * * *    ',
    '                               #####    ',
    '                                        ',
    '                                        ',
    '                  *         L           ',
    '                        ################',
    '                        ################',
    '                        ################',
    '                        ################',
    '     S     *            ################',
    '##############          ################',
  ], winders: [{ x: 9.5, y: 1, w: 2, runs: runsOf(1) }], movers: wheel(19, 3.6, 3.6, 4, 8, runsOf(1)) },
  // The silence, over a ditch that hurts nobody: the music stops, and the steps rise.
  { raise: 12, look: 'hush', rows: [
    '          *   *   *   *           ',
    '                                  ',
    ' L                              L ',
    '########                 #########',
    '########                 #########',
    '########                S#########',
    '##################################',
  ], movers: bridge(8.2, 4, 4), pendulums: [[4, 4], [29, 4]] },
  // The silence for the steps, the music for the wheel, the silence again.
  { raise: 15, look: 'hush', rows: [
    '                          *                     ',
    '                                                ',
    '                                                ',
    '        *   *                       *  *        ',
    '                                                ',
    '                    L                         L ',
    '######           #####       ###         #######',
  ], movers: [...bridge(6.2, 1, 3), ...wheel(25.5, 1.6, 2.4, 3, 6, MUSIC, 2.2), ...bridge(32.4, 1, 2)], pendulums: [[3, 1], [19, 1], [44, 1]] },
  // The dampers beat with the music. In the silence they all hang still, high up.
  { raise: 15, look: 'hush', rows: [
    '                                  ',
    '                                  ',
    '                                  ',
    '                                  ',
    '        *      *      *           ',
    '                          L       ',
    '##################################',
  ], movers: [0, 1, 2, 3, 4].map((i) => damper(6 + i * 3.8, 5.6, i)), pendulums: [[3, 1], [29, 1]] },
  // Three floors on one spring: too little, and one stands still over nothing.
  { raise: 15, rows: [
    '                *            *            ',
    '                                          ',
    '                      *                   ',
    '   S     *L                            L  ',
    '############                       #######',
  ], winders: [{ x: 7.5, y: 1, w: 2, runs: runsOf(2) }], movers: [{ x: 12.4, y: 0.58, w: 3, h: 0.4, every: 5, path: [[5, 0]], runs: runsOf(2) }, { x: 21, y: 0.58, w: 3, h: 0.4, every: 5, path: [[0, 2.5]], runs: runsOf(2) }, { x: 26, y: 0.58, w: 3, h: 0.4, every: 5, path: [[5.6, 0]], runs: runsOf(2) }] },
  // The dancer again: her tray turns with the music, and stands still in the silence.
  { raise: 15, look: 'dance', rows: [
    '            *         *         ',
    '                                ',
    '                                ',
    '  *                          L  ',
    '#######        *         #######',
  ], movers: tray(16, 0.78, 7.2, 1.7, 4, HUSH.music * 2, MUSIC), pendulums: [[4.6, 1], [26.4, 1]] },
  // The lid closes: out by the slit.
  { raise: 15, look: 'lid', rows: [
    '                 *               *          *                     ',
    '                                                                  ',
    '                                                                  ',
    '           *    ###                       *   ##                  ',
    '          ##    ###       L              ##   ##    S     Z       ',
    '####################   ####        ###############################',
  ], movers: [{ x: 7, y: 10, w: 51, h: 4, solid: true, every: 30, path: [[0, -9]], runs: LID }, blade(28, 0.8, 1.8), blade(31.6, 0.8, 2.2)] },
];

const level = join('boite', 30, CHUNKS, HUSH);
/** Where the lid begins to close, and how long it takes. */
export const music: ToyLevel = { ...level, closing: { x: level.places!.at(-1)!.x + 5, steps: 18 * 60, runs: LID } };

/** What a mover of this level is, for the drawing. */
export const isDrum = (one: Mover): one is Mover & { readonly dome: number; readonly spin: number } => one.dome !== undefined;
export const isTray = (one: Mover): one is Mover & { readonly high: number; readonly turn: number } => one.high !== undefined;
export const isPin = (level: { readonly movers?: readonly Mover[] }, one: Mover): boolean => one.turn !== undefined && !isTray(one) && one.runs === undefined && (level.movers ?? []).some((drum) => isDrum(drum) && drum.every === one.every);
export const isBlade = (one: Mover): one is Mover & { readonly bounce: number } => one.bounce !== undefined;
export const isLid = (one: Mover): boolean => one.runs === LID;
export const isDamper = (one: Mover): boolean => one.runs === MUSIC && !!one.solid;
export const isBridge = (one: Mover): boolean => one.strike !== undefined && one.every === HUSH.every;
