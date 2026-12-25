/**
 * The four screens, as tables of characters: 16 columns, 20 rows, one metre each. One stands on the top of a row.
 *
 *   =  ledge                  /  goes up by one row, to the right
 *   t  gangway that an arm can hold tilted
 *   H  ladder, whose first row is in the ledge that it leads to
 *   S  start                    F  lamp that burns already       *  lamp of a storey, to be lit      M  the same, a mirror
 *   w  where a wave rises     ^ v  lift that goes up, or down, all the time   < - >  way of the lift that swings
 *   r  top of a rope that swings            L  the great lamp                 o  flask of oil
 */
export interface Arm {
  /** `sweep` crosses a ledge, `wind` closes a ladder, `tilt` holds a gangway. */
  readonly kind: 'sweep' | 'wind' | 'tilt';
  /** Where it comes in. */
  readonly from: 'left' | 'right' | 'window';
  /** Row of its ledge, or of the ledge under its ladder. */
  readonly row: number;
  readonly columns: readonly [number, number];
  /** Of the lamp that sends it away once lit, from the lowest. */
  readonly lamp: number;
}
export interface Screen {
  readonly id: 'scaffold' | 'stair' | 'crane' | 'lantern';
  readonly rows: readonly string[];
  /** Eight of them, always. */
  readonly arms: readonly Arm[];
  /** Leaving by one side comes back by the other: the way goes behind the tower. */
  readonly round?: true;
  /** Push of a gust on who is in the air, in metres per second; 0 inside the tower. */
  readonly gust: number;
  /** Row that the crest of a wave reaches. */
  readonly crest: number;
}
export interface Spot { readonly column: number; readonly row: number }

export const COLUMNS = 16;
export const ROWS = 20;

const arm = (kind: Arm['kind'], from: Arm['from'], row: number, first: number, last: number, lamp: number): Arm => ({ kind, from, row, columns: [first, last], lamp });

export const SCREENS: readonly Screen[] = [
  {
    // It teaches: a jump and a ladder, then the flame, then the first arm.
    id: 'scaffold',
    gust: 1.6,
    crest: 11,
    rows: [
      '................',
      '................',
      '..o..........*..',
      '..=H==..===H==..',
      '...H.......H....',
      '...H.......H....',
      '...H.......H..*.',
      '=H====tttt===H==',
      '.H...........H..',
      '.H...........H..',
      '.H......*....H.o',
      '====H=..==H=====',
      '....H.....H.....',
      '....H.....H.....',
      '....H..F..H.....',
      '..==========H=..',
      '............H...',
      '............H...',
      '.S..........H...',
      '======..======ww',
    ],
    arms: [
      arm('sweep', 'right', 11, 10, 15, 0),
      arm('wind', 'left', 15, 4, 4, 0),
      arm('wind', 'left', 11, 1, 1, 1),
      arm('wind', 'right', 11, 13, 13, 1),
      arm('sweep', 'left', 7, 0, 5, 1),
      arm('tilt', 'window', 7, 6, 9, 1),
      arm('wind', 'right', 7, 11, 11, 2),
      arm('sweep', 'right', 3, 8, 13, 2),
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
      '.o./========....',
      '===............/',
      '.........../=H=.',
      '....*../===..H..',
      '.../=H=......H..',
      '===..H.......H./',
      '.....H...../===.',
      '.....H./===.....',
      '..*/===.......o.',
      '=H=............/',
      '.H........./===.',
      '.H..*../===.....',
      '.H./===.........',
      '===......o...../',
      '.SF......../===.',
      '===========..www',
    ],
    arms: [
      arm('sweep', 'window', 18, 12, 14, 0),
      arm('wind', 'window', 17, 1, 1, 1),
      arm('sweep', 'window', 15, 8, 10, 1),
      arm('wind', 'window', 12, 5, 5, 2),
      arm('sweep', 'window', 11, 8, 10, 2),
      arm('wind', 'window', 10, 13, 13, 3),
      arm('sweep', 'window', 6, 12, 14, 3),
      arm('sweep', 'window', 5, 0, 2, 3),
    ],
  },
  {
    id: 'crane',
    gust: 2.2,
    crest: 14,
    rows: [
      '................',
      '................',
      '.*.........vv...',
      '=H===.r.........',
      '.H............o.',
      '.H..............',
      '.H..<------>..*.',
      '===..........==H',
      '...............H',
      '.o.............H',
      '====...*.......H',
      '.......===.....H',
      '..............==',
      '................',
      '.......===......',
      '................',
      '................',
      '.SF.............',
      '====..........==',
      '....^^.www......',
    ],
    arms: [
      arm('sweep', 'left', 10, 0, 3, 0),
      arm('sweep', 'window', 14, 7, 9, 0),
      arm('sweep', 'window', 11, 7, 9, 0),
      arm('sweep', 'right', 12, 14, 15, 1),
      arm('sweep', 'right', 7, 13, 15, 1),
      arm('sweep', 'left', 7, 0, 2, 2),
      arm('wind', 'left', 7, 1, 1, 2),
      arm('sweep', 'left', 3, 0, 4, 2),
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
      '==H==......==H==',
      '..H..........H..',
      '..H..........H..',
      '..H.........MH..',
      '..==H=tttt=H==..',
      '....H......H....',
      '....H......H....',
      'M...H......H..o.',
      '===H=......=H===',
      '...H........H...',
      '...H........H...',
      '...H...o....HM..',
      '..==H======H==..',
      '....H......H....',
      '....H.SF...H....',
      'ww============ww',
    ],
    arms: [
      arm('sweep', 'left', 16, 2, 7, 0),
      arm('sweep', 'right', 16, 8, 13, 0),
      arm('wind', 'left', 16, 3, 3, 1),
      arm('wind', 'right', 16, 12, 12, 1),
      arm('sweep', 'left', 12, 0, 4, 1),
      arm('wind', 'right', 12, 11, 11, 2),
      arm('tilt', 'window', 8, 6, 9, 2),
      arm('wind', 'left', 8, 2, 2, 3),
    ],
  },
];

/** Every place of one of these signs, from the lowest row, from the left. */
export function spots({ rows }: Screen, signs: string): Spot[] {
  const found: Spot[] = [];
  for (let row = ROWS - 1; row >= 0; row--) for (let column = 0; column < COLUMNS; column++) if (signs.includes(rows[row][column])) found.push({ column, row });
  return found;
}
