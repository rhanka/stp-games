import type { LevelData } from '../../platform';
import { join } from './chunks';

/** Seconds of four beats: what strikes, strikes on the first one. */
export const BAR = 2;

/** 1. The bench: to run, to jump by the length of the press, a belt, a spring, a gear, two hammers. */
export const etabli: LevelData = join('etabli', 15, [
  { rows: [
    '              * *       ',
    '             =====      ',
    '  A     *           *   ',
    '########################',
    '########################',
  ] },
  { rows: [
    '          * * *           ',
    '         #######          ',
    '         #######     *    ',
    '     ##  #######    ###   ',
    '  *  ##  #######    ###   ',
    '##  ##############  ######',
    '##  ##############  ######',
  ] },
  { rows: [
    '                            ',
    '           * * *            ',
    '           =====            ',
    '                       *    ',
    '  L     *         *        K',
    '####>>>>>>>>####<<<<<<<<####',
    '############################',
  ], things: [{ kind: 'scarabee', x: 14, y: 2 }] },
  { rows: [
    '             * * *      ',
    '             ======     ',
    '                        ',
    '                        ',
    '          *             ',
    '                        ',
    '         ###            ',
    '         ###       *    ',
    '     S   ###            ',
    '########################',
    '########################',
  ] },
  { rows: [
    '              *           ',
    '                          ',
    '                          ',
    '       *             *    ',
    '                          ',
    '  L                       ',
    '#####                 ####',
    '#####                 ####',
  ], movers: [...[0, 0.25, 0.5, 0.75].map((part) => ({ x: 9.5, y: 2.2, w: 2.4, h: 0.4, every: 8, ahead: part * 8, turn: -3 })), { x: 14.5, y: 1.6, w: 3, h: 0.4, every: 4, path: [[4, 0]] }] },
  { rows: [
    '      #########         ',
    '      #########         ',
    '                        ',
    '                        ',
    '                        ',
    '                        ',
    '         *              ',
    '                        ',
    '                        ',
    '    *       *      *    ',
    '########################',
    '########################',
  ], movers: [{ x: 6.5, y: 5.2, w: 2.2, h: 4.8, solid: true, every: BAR, path: [[0, -3]], strike: [0.5, 0.06, 0.14] }, { x: 11.5, y: 5.2, w: 2.2, h: 4.8, solid: true, every: BAR, ahead: BAR / 2, path: [[0, -3]], strike: [0.5, 0.06, 0.14] }] },
  { rows: [
    '                  *         ',
    '                 ###        ',
    '            *    ###        ',
    '           ###   ###        ',
    '      *    ###   ###        ',
    '     ###   ### S ###     Z  ',
    '######## ######## ##########',
    '######## ######## ##########',
  ], things: [{ kind: 'scarabee', x: 22, y: 2, side: -1 }] },
]);

export const LEVELS: readonly LevelData[] = [etabli];
