/** World 1 (Atelier) authored course data for Lot 1: course 1.1 `billet` (96 x 16, 4 spans, 16 gears, 3 lamps). */
import { type Chunk, join } from '../../chunks';
import { PILOT_ID } from '../../manifest';
import { runsOf, type ToyLevel } from '../../toy';

const BILLET_SPANS: readonly Chunk[] = [
  // Span 0 (cols 0..23): start A=(2,2), 1-tile step x=12..15 y=2, recharge K=(19,2), gears at (6,2),(10,2),(13,3),(21,2).
  {
    rows: [
      '             *          ',
      '  A   *   * ####   K *  ',
      '########################',
      '########################',
    ],
  },
  // Span 1 (cols 24..47): lamp L=(24,2), flush spring S=(29,1), ledge x=32..38 y=5, gears at (31,2),(33,6),(37,6),(42,2).
  {
    rows: [
      '         *   *          ',
      '        =======         ',
      '                        ',
      '                        ',
      'L      *          *     ',
      '#####S##################',
      '########################',
    ],
  },
  // Span 2 (cols 48..71): lamp L=(48,2), recharge K=(50,2), socket (54.5,2) w=3, powered lift (58,1.6) w=4 h=0.4 path [[0,4]] every 6, ledge x=62..68 y=5, gears at (52,2),(63,6),(67,6),(70,2).
  {
    rows: [
      '               *   *    ',
      '              =======   ',
      '                        ',
      '                        ',
      'L K *                 * ',
      '########################',
      '########################',
    ],
    winders: [{ x: 6.5, y: 2, w: 3, runs: runsOf(0) }],
    movers: [{ x: 10, y: 1.6, w: 4, h: 0.4, every: 6, path: [[0, 4]], runs: runsOf(0) }],
  },
  // Span 3 (cols 72..95): lamp L=(72,2), shallow fold cleared x=80..82 y=1, exit Z=(93,2), gears at (76,2),(81,2),(85,2),(89,2).
  {
    rows: [
      'L   *    *   *   *   Z  ',
      '########   #############',
      '########################',
    ],
  },
];

/** Builds course 1.1 (`billet`) deterministically from its four 24-column spans. */
export const createBillet = (): ToyLevel => join(PILOT_ID, 16, BILLET_SPANS);
