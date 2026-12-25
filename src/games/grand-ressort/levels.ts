import type { LevelData, Mover } from '../../platform';
import { join, tower } from './chunks';
import { shuttle, train } from './train';

/** Seconds of four beats: what strikes, strikes on one of them. */
export const BAR = 2;
/** A hammer that comes down from `y`, by `far` tiles; `beat`: the one on which it strikes, from 0 to 3. */
const hammer = (x: number, y: number, far: number, beat = 0, w = 2.2, h = 5): Mover => ({ x, y, w, h, solid: true, every: BAR, ahead: ((4 - beat) / 4) * BAR + BAR * 0.44, path: [[0, -far]], strike: [0.5, 0.06, 0.14] });
/** A box in the floor, that opens on this beat and throws who stands on it. */
const jack = (x: number, y: number, beat = 0): Mover => ({ x, y: y - 0.9, w: 1.8, h: 1, solid: true, throws: true, every: BAR * 2, ahead: ((4 - beat) / 4) * BAR, path: [[0, 1.6]], strike: [0.6, 0.05, 0.1] });
/** Floors around a wheel. */
const wheel = (x: number, y: number, radius: number, count: number, every: number, w = 2.4): Mover[] => Array.from({ length: count }, (_, i) => ({ x, y, w, h: 0.4, every, ahead: (i / count) * every, turn: radius }));
const lift = (x: number, y: number, dx: number, dy: number, every: number, ahead = 0, w = 3): Mover => ({ x, y, w, h: 0.4, every, ahead, path: [[dx, dy]] });

const bench: LevelData = join('etabli', 16, [
  // To run, then a step to climb, then a ditch that hurts nobody.
  { rows: [
    '                    *           *     ',
    '                             #####    ',
    '  A    * * *       ####    L #####    ',
    '######################################',
    '######################################',
  ] },
  { rows: [
    '                   ',
    '     *       *     ',
    '                   ',
    '####   #####   ####',
    '###################',
  ] },
  // A belt that helps, and the first key.
  { rows: [
    '                        ',
    '                        ',
    ' L    * * * *         K ',
    '####>>>>>>>>>>##########',
    '########################',
  ] },
  // A spring alone; the gears over it say where it throws.
  { rows: [
    '            * * *       ',
    '          ==========    ',
    '       *                ',
    '                        ',
    '                        ',
    '       *                ',
    '                        ',
    '  L    S                ',
    '########################',
    '########################',
  ] },
  // A press that strikes high over the head: to see, to hear. Then a true one, with room before and after.
  { rows: [
    '    ##################    ',
    '    ##################    ',
    '                          ',
    '                          ',
    '                          ',
    '                          ',
    '                          ',
    '                          ',
    '                          ',
    '       *  L           *   ',
    '##########################',
    '##########################',
  ], movers: [hammer(6.5, 6.4, 1.2), hammer(16.5, 5.2, 3)] },
  // The first hole, and the first beetle, one after the other.
  { rows: [
    '      *                   ',
    '                          ',
    '                  *       ',
    '                          ',
    ' L                        ',
    '#####   ##################',
    '#####   ##################',
  ], things: [{ kind: 'scarabee', x: 18, y: 2 }] },
  // Floors that come and go over nothing.
  { rows: [
    '              *           ',
    '                          ',
    '                          ',
    '       *             *    ',
    '                          ',
    '  L                     L ',
    '#####                 ####',
    '#####                 ####',
  ], movers: [...wheel(9.5, 2.2, -3, 4, 8), lift(14.5, 1.6, 4, 0, 4)] },
  // Two presses in turn, then stairs, where one uses all of it.
  { rows: [
    '    ###########         ',
    '    ###########         ',
    '                        ',
    '                        ',
    '                        ',
    '                        ',
    '         *              ',
    '                        ',
    '                        ',
    '    *       *      * L  ',
    '########################',
    '########################',
  ], movers: [hammer(6.5, 5.2, 3), hammer(11.5, 5.2, 3, 2)] },
  { rows: [
    '                   *          ',
    '                  ###         ',
    '             *    ###         ',
    '            ###   ###         ',
    '       *    ###   ###         ',
    '      ###   ### S ###     Z   ',
    '######### ######## ###########',
    '######### ######## ###########',
  ], things: [{ kind: 'scarabee', x: 23, y: 2, side: -1 }] },
]);

/** 2. The clock: lifts and wheels over nothing, and hammers that strike one after the other. */
const clock: LevelData = join('horloge', 18, [
  { rows: [
    '                  *     ',
    '                        ',
    '            *     ##    ',
    '                  ##    ',
    '  A         ##   ###  L ',
    '#################### ###',
    '#################### ###',
  ] },
  { rows: [
    '                   * * *      ',
    '                  ======      ',
    '                              ',
    '         *                    ',
    '                              ',
    '                              ',
    '                              ',
    '                *             ',
    '                              ',
    '###                        ###',
    '###                        ###',
  ], movers: [lift(4, 1.4, 0, 5, 6), ...wheel(12.5, 4, 3.4, 5, 10), lift(18.5, 1.6, 5, 0, 5)] },
  { rows: [
    '    ##################    ',
    '    ##################    ',
    '                          ',
    '                          ',
    '                          ',
    '                          ',
    '                          ',
    '         *         *      ',
    '                          ',
    'L     *     *   *         ',
    '##########################',
    '##########################',
  ], movers: [hammer(5.5, 5.2, 3, 0), hammer(9.5, 5.2, 3, 1), hammer(13.5, 5.2, 3, 2), hammer(17.5, 5.2, 3, 3)] },
  { rows: [
    '                          * *   ',
    '                         ====   ',
    '                                ',
    '               *                ',
    '                                ',
    '                                ',
    '         *         *            ',
    '                                ',
    '   KL                        *  ',
    '######     ##    ##   ##########',
    '######     ##    ##   ##########',
  ], movers: [jack(23.1, 2, 0), lift(6.5, 1.6, 0, 3, 4, 0, 2.4)] },
  { rows: [
    '                 *              ',
    '                                ',
    '                                ',
    '        *                *      ',
    '                                ',
    '                                ',
    '                                ',
    '  L                             ',
    '#####                      #####',
    '#####                      #####',
  ], movers: [...wheel(9, 3, -3.2, 4, 9), ...wheel(17, 4, 3.2, 4, 9), lift(22, 1.6, 3, 0, 4, 0, 2.6)] },
  { rows: [
    '            *             ',
    '           ===            ',
    '      *                   ',
    '     ===          *       ',
    ' L               ===   Z  ',
    '##########################',
    '##########################',
  ], things: [{ kind: 'scarabee', x: 8, y: 2 }, { kind: 'scarabee', x: 16, y: 2, side: -1 }] },
]);

/** 3. The night train: belts with the way and against it, wagons that one waits for, and the train that leaves the table for the shelf. */
const night: LevelData = join('train', 28, [
  // A belt that helps, met before: here it makes a jump longer. Nothing hurts.
  { raise: 1, rows: [
    '              * * *             ',
    '                                ',
    '  A    *                  *     ',
    '#####>>>>>>>>>>>>>###>>>>>>>####',
    '################################',
  ] },
  // One that holds back, alone: it only takes time, and the key is at its end.
  { raise: 1, rows: [
    '          *     *     *       ',
    '                              ',
    ' L                         K  ',
    '#####<<<<<<<<<<<<<<<<<<#######',
    '##############################',
  ] },
  // Two at once: the slow way below, the fast one above.
  { raise: 1, rows: [
    '          *   *   *   *           ',
    '                                  ',
    '       >>>>>>>>>>>>>>>>           ',
    '                                  ',
    '    ##                            ',
    '   L##                     *      ',
    '######<<<<<<<<<<<<<<<<<<##########',
    '##################################',
  ], things: [{ kind: 'scarabee', x: 28, y: 2, side: -1 }] },
  // A wagon alone, over a ditch that hurts nobody.
  { rows: [
    '          *    *    *         ',
    '                              ',
    ' L                            ',
    '#####                    #####',
    '#####                    #####',
    '##############################',
  ], movers: [shuttle(5, 3.02, 17, 7)] },
  // The same one over nothing.
  { raise: 1, rows: [
    '             *            ',
    '          *     *         ',
    '                          ',
    ' L                        ',
    '######              ######',
    '######              ######',
  ], movers: [shuttle(6, 2.02, 11, 6)] },
  // The first train. It comes out of the workbench, crosses the points and goes in again.
  { rows: [
    '              *  *  *               ',
    '                                    ',
    '           *           *            ',
    '     L                            L ',
    '#########                      #####',
    '#########                      #####',
    '#########^^^^^^^^^^^^^^^^^^^^^^#####',
  ], movers: train([[5, 2], [9, 3.02], [31.5, 3.02], [35, 1.8]]) },
  // Belts in the air, over the same points: with the way, then against it.
  { raise: 1, rows: [
    '      *         *         *      ',
    '                                 ',
    '   L                             ',
    '######>>>>>>   <<<<<<   >>>>>####',
    '######                       ####',
    '######                       ####',
    '######^^^^^^^^^^^^^^^^^^^^^^^####',
  ] },
  // Up and down between belts, with a wagon at the end.
  { raise: 1, rows: [
    '              * *                      ',
    '                                       ',
    '         *             *   *           ',
    '             >>>>>                     ',
    '                                       ',
    '      >>>>>       <<<<<                ',
    ' L                         L         L ',
    '#####                     ###      ####',
    '#####^^^^^^^^^^^^^^^^^^^^^###^^^^^^####',
  ], movers: [shuttle(26, 2.02, 6, 6)] },
  // To breathe: springs, gears, the town by night. No hole, nothing that strikes.
  { raise: 1, rows: [
    '                                                ',
    '                * * *              * * *        ',
    '              =========          =========      ',
    '                          * *                   ',
    '                         =====                  ',
    '          *                   *                 ',
    '                                                ',
    '     *                                    * *   ',
    '          S         L         S               L ',
    '################################################',
    '################################################',
  ] },
  // Hammers, on a belt that helps, then on one that holds back.
  { raise: 1, rows: [
    '      ###############        ###########      ',
    '      ###############        ###########      ',
    '                                              ',
    '                                              ',
    '                                              ',
    '                                              ',
    '                                              ',
    '          *     *                 *           ',
    '                                              ',
    '                         L                 K  ',
    '#####>>>>>>>>>>>>>>>>#######<<<<<<<<<<<#######',
    '##############################################',
  ], movers: [hammer(7, 5.2, 3, 0), hammer(12, 5.2, 3, 2), hammer(17, 5.2, 3, 0), hammer(30, 5.2, 3, 0), hammer(36, 5.2, 3, 2)] },
  // Walls across a belt that holds back: only a spring passes them.
  { raise: 1, rows: [
    '          * *         * *           ',
    '                                    ',
    '                                    ',
    '           ##          ##           ',
    '           ##          ##           ',
    '           ##          ##           ',
    ' L       S ##        S ##     L   * ',
    '#######<<<<<<<<<<<<<<<<<<<<<<<######',
    '####################################',
  ], things: [{ kind: 'scarabee', x: 17, y: 2, side: -1 }, { kind: 'scarabee', x: 28, y: 2, side: -1 }] },
  // The train that leaves the table: over two towers of books, higher and higher, then through the air to the shelf. It comes out of the first one,
  // passes just over the top of each of the next ones, and goes in once the whole wagon is over it: whoever stays on it is set down there, wherever one stands on it.
  { rows: [
    '                                                                                 * *                    ',
    '                                                                             *         *                ',
    '                                                                                                        ',
    '                                                                         *                              ',
    '                                              ###########                                   *    L      ',
    '                                              ###########                                    ###########',
    '                                                                                             ###########',
    '                                                                                             ###########',
    '                                                         *       L                           ###########',
    '                                                            ########                         ###########',
    '                    *                               *       ########                         ###########',
    '                 *     *             L                      ########                         ###########',
    '                                 ########   *               ########                         ###########',
    '              *                  ########                   ########                         ###########',
    '       L                         ########                   ########                         ###########',
    '###########                      ########                   ########                         ###########',
    '###########                      ########                   ########                         ###########',
    '###########                      ########                   ########                         ###########',
  ], movers: [
    ...train([[7, 2], [11, 3.02], [29, 6.02], [34.6, 6.02], [38.1, 5], [41, 6.02], [56, 9.02], [61.6, 9.02], [65.1, 8], [68, 9.02], [71, 9.3], [73, 10.6], [75.5, 12.5], [78, 13.9], [80.5, 14.6], [83, 14.5], [85.5, 13.8], [87, 13.02], [94, 13.02], [97.5, 11.9]], { speed: 4.4, flight: [72, 86] }),
    hammer(47.5, 11.3, 3, 0), hammer(53, 12.3, 3, 2),
  ] },
  // The shelf: all of it at once, higher than the town.
  { raise: 10, hangs: true, rows: [
    '                 *                        ',
    '                                          ',
    '           *                  *           ',
    '                                          ',
    '                                          ',
    '     *               *                    ',
    '                       L                  ',
    '###<<<<<<<##     ##    ##<<<<<<<<#########',
    '#############    ##    ###################',
  ], movers: [lift(13.2, 1.6, 1.4, 0, 3, 0, 2.4), lift(19.4, 1.6, 0, 1.6, 3, 0, 2.8)], things: [{ kind: 'scarabee', x: 11.5, y: 2, side: -1 }, { kind: 'scarabee', x: 35, y: 2, side: -1 }] },
  { raise: 10, hangs: true, rows: [
    '           * *                      ',
    '                                    ',
    '                        *           ',
    '       *                            ',
    '                                    ',
    '                                    ',
    ' L                               L  ',
    '####                            ####',
    '####                            ####',
  ], movers: [...wheel(9.5, 2.4, 3.2, 4, 9), shuttle(15, 3.02, 6, 6), ...wheel(27.5, 2.4, -3.2, 4, 9)] },
  { raise: 10, hangs: true, rows: [
    '            * * *             ',
    '           =======            ',
    '                              ',
    '      *                *      ',
    '                              ',
    '                         Z    ',
    '####>>>>>####  >>>>###########',
    '#############  ###############',
  ] },
]);

/** 4. The music box: a tower that goes up from floor to floor, on the beat. */
const box: LevelData = { ...tower('boite', 32, 48, [
  [0, 0, '#'.repeat(32)], [1, 0, '#'.repeat(32)], [2, 2, 'A'], [2, 14, '*'],
  [3, 24, '===='], [6, 25, '*'], [5, 18, '===='], [7, 12, '==S='], [11, 13, '*'], [11, 16, '======'], [12, 20, '*'], [13, 10, '===='],
  [15, 0, '########'], [14, 0, '########'], [16, 2, 'L'], [16, 5, 'K'], [19, 13, '*'], [17, 21, '===='],
  [19, 26, '######'], [18, 26, '######'], [20, 29, 'L'], [23, 20, '*'], [27, 20, '*'], [24, 11, 'S==='], [28, 13, '*'],
  [28, 3, '######'], [27, 3, '######'], [29, 5, 'L'], [33, 5, '*'], [36, 11, '*'], [33, 14, '===='], [35, 19, '===='], [38, 21, '*'], [37, 23, '===='],
  [39, 9, '############'], [38, 9, '############'], [40, 17, '*'], [40, 11, 'Z'],
]), things: [{ kind: 'scarabee', x: 20, y: 2 }, { kind: 'scarabee', x: 17, y: 12 }, { kind: 'scarabee', x: 16, y: 40 }], movers: [lift(8.5, 15.6, 7, 0, 6), ...wheel(20, 23, 3.2, 4, 9), lift(10, 28.6, 0, 5, 6), jack(1.1, 29, 0)] };

/** Those that are finished. */
export const LEVELS: readonly LevelData[] = [bench, clock, night];
/** To come. */
export const NEXT: readonly LevelData[] = [box];
