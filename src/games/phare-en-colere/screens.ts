/**
 * The four screens, as tables of characters: 16 columns, 20 rows, one metre each. One stands on the top of a row.
 *
 *   =  ledge                  \ /  a run of them goes down, or up, by one row from its first column to its last
 *   t  gangway that an arm can hold tilted
 *   H  ladder                 S  start, beside a lamp that is already lit      *  lamp of a storey, to be lit
 *   w  where a wave rises     ^ v  lift that goes up, or down, all the time    < - >  way of the lift that swings
 *   r  top of a rope that swings          M  mirror       L  the great lamp    o  flask of oil
 */
export interface Arm {
  /** `sweep` crosses a ledge, `wind` closes a ladder, `tilt` holds a gangway. */
  readonly kind: 'sweep' | 'wind' | 'tilt';
  /** Where it comes in. */
  readonly from: 'left' | 'right' | 'window';
  /** Row of its ledge, or of the ledge under its ladder. */
  readonly row: number;
  readonly columns: readonly [number, number];
}
export interface Screen {
  readonly id: 'scaffold' | 'stair' | 'crane' | 'lantern';
  readonly rows: readonly string[];
  readonly arms: readonly Arm[];
  /** Leaving by one side comes back by the other: the way goes behind the tower. */
  readonly round?: true;
  /** Push of a gust, in metres per second per second; 0 inside the tower. */
  readonly gust: number;
  /** Row that the crest of a wave reaches. */
  readonly crest: number;
}

export const COLUMNS = 16;
export const ROWS = 20;

export const SCREENS: readonly Screen[] = [
  {
    id: 'scaffold',
    gust: 2,
    crest: 11,
    rows: [
      '................',
      '................',
      '..o..........*..',
      '..====..======..',
      '...H.......H....',
      '...H.......H....',
      '...H.......H..*.',
      '======tttt======',
      '.H...........H..',
      '.H...........H..',
      '.H......*....H.o',
      '======..========',
      '....H.....H.....',
      '....H.....H.....',
      '....H..*..H.....',
      '.........*......',
      '...H........H...',
      '...H........H...',
      '...H...S....H...',
      '.........*......',
    ],
    arms: [
      { kind: 'sweep', from: 'left', row: 15, columns: [2, 6] },
      { kind: 'wind', from: 'right', row: 19, columns: [12, 12] },
      { kind: 'wind', from: 'left', row: 15, columns: [4, 4] },
      { kind: 'sweep', from: 'right', row: 11, columns: [10, 15] },
      { kind: 'wind', from: 'left', row: 11, columns: [1, 1] },
      { kind: 'wind', from: 'right', row: 11, columns: [13, 13] },
      { kind: 'tilt', from: 'window', row: 7, columns: [6, 9] },
      { kind: 'wind', from: 'right', row: 7, columns: [11, 11] },
    ],
  },
  {
    id: 'stair',
    round: true,
    gust: 0,
    crest: 12,
    rows: [
      '................',
      '................',
      '................',
      '.........*......',
      '////========....',
      '............////',
      '.o..*...////...H',
      '....////.......H',
      '////..H........H',
      '......H.....////',
      '......H.////....',
      '....////.....*..',
      '////............',
      '..H.........////',
      '..H..*..////....',
      '..H.////........',
      '////.........o..',
      '............////',
      '.S......////....',
      '========......ww',
    ],
    arms: [
      { kind: 'sweep', from: 'window', row: 17, columns: [10, 14] },
      { kind: 'wind', from: 'window', row: 16, columns: [2, 2] },
      { kind: 'sweep', from: 'window', row: 13, columns: [9, 13] },
      { kind: 'wind', from: 'window', row: 11, columns: [6, 6] },
      { kind: 'sweep', from: 'window', row: 7, columns: [2, 6] },
      { kind: 'wind', from: 'window', row: 9, columns: [15, 15] },
      { kind: 'sweep', from: 'window', row: 5, columns: [10, 14] },
    ],
  },
  {
    id: 'crane',
    gust: 4,
    crest: 14,
    rows: [
      '................',
      '................',
      '.*.........vv...',
      '=====.r.........',
      '.H............o.',
      '.H..............',
      '.H..<------>..*.',
      '===..........===',
      '...............H',
      '.o.....*.......H',
      '====...........H',
      '.......===.....H',
      '..............==',
      '................',
      '.......===......',
      '................',
      '................',
      '.S..............',
      '====..........==',
      '....^^.www......',
    ],
    arms: [
      { kind: 'sweep', from: 'left', row: 10, columns: [0, 3] },
      { kind: 'sweep', from: 'window', row: 11, columns: [7, 9] },
      { kind: 'wind', from: 'right', row: 12, columns: [15, 15] },
      { kind: 'sweep', from: 'right', row: 7, columns: [13, 15] },
      { kind: 'wind', from: 'left', row: 7, columns: [1, 1] },
    ],
  },
  {
    id: 'lantern',
    gust: 0,
    crest: 16,
    rows: [
      '.......LL.......',
      '................',
      '................',
      '.M............o.',
      '=====......=====',
      '..H..........H..',
      '..H..........H..',
      '..H.........MH..',
      '..====tttt====..',
      '....H......H....',
      '....H......H....',
      'M...H......H..o.',
      '=====......=====',
      '...H........H...',
      '...H........H...',
      '...H...o....HM..',
      '.........*......',
      '....H......H....',
      '....H.S....H....',
      '.........*......',
    ],
    arms: [
      { kind: 'sweep', from: 'left', row: 16, columns: [2, 7] },
      { kind: 'sweep', from: 'right', row: 16, columns: [8, 13] },
      { kind: 'wind', from: 'left', row: 16, columns: [3, 3] },
      { kind: 'wind', from: 'right', row: 16, columns: [12, 12] },
      { kind: 'sweep', from: 'left', row: 12, columns: [0, 4] },
      { kind: 'wind', from: 'right', row: 12, columns: [11, 11] },
      { kind: 'tilt', from: 'window', row: 8, columns: [6, 9] },
      { kind: 'wind', from: 'left', row: 8, columns: [2, 2] },
    ],
  },
];
