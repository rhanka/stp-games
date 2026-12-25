/** The path of the chess school: five lessons, on positions of our own. lessons.test.ts checks each one with the rules, and lists every answer. */
import type { Goal } from './facts';
import { lessonNames } from './sentences';

export type LessonId = keyof typeof lessonNames;
export const LESSON_IDS = Object.keys(lessonNames) as LessonId[];

interface Position {
  readonly fen: string;
  /** Of its sentence in stories/school.ts. */
  readonly say: string;
  /**
   * Squares that are lit from the start: `reach d4`, all those of the piece in d4; `guard`, those around the black king that it cannot enter;
   * `forks`, what the piece that has just moved attacks; or a list of squares.
   */
  readonly lit?: string;
}
export type Step =
  /** Something to look at. `move` is played before the eyes of the pupil. */
  | (Position & { readonly part: 'watch'; readonly move?: string })
  /** `together`: the piece to move is lit, and the idea is written. `alone`: help comes only when it is asked for. */
  | (Position & { readonly part: 'together' | 'alone'; readonly goal: Goal });

const watch = (fen: string, say: string, lit?: string, move?: string): Step => ({ part: 'watch', fen, say, lit, move });
const together = (fen: string, say: string, goal: Goal): Step => ({ part: 'together', fen, say, goal });
const alone = (fen: string, say: string, goal: Goal): Step => ({ part: 'alone', fen, say, goal });

const TAKE: Goal = { do: 'take' };
const CHECKED = '4k3/8/8/8/8/3B3P/5PP1/R3r1K1 w - - 0 1';
const LOCKED = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1';
const LADDER = '6k1/R7/8/8/8/8/8/1R4K1 w - - 0 1';
const mate = (moves: number): Goal => ({ do: 'mate', moves });
const fork = (gain: number): Goal => ({ do: 'fork', gain });

export const LESSONS: Readonly<Record<LessonId, readonly Step[]>> = {
  tour: [
    watch('4k3/8/8/8/3R4/8/8/4K3 w - - 0 1', 'line', 'reach d4'),
    watch('4k3/8/3b4/8/1P1R2n1/8/8/4K3 w - - 0 1', 'stops', 'reach d4'),
    together('4k3/2p5/3b4/8/3R2n1/8/8/4K3 w - - 0 1', 'free', TAKE),
    alone('r5k1/1p4pp/2n5/8/2R1b3/7P/5PP1/6K1 w - - 0 1', 'freeAgain', TAKE),
    alone('4k3/3p4/2b5/8/8/8/5PPP/R5K1 w - - 0 1', 'far', { do: 'check' }),
    alone('r4rk1/ppp2ppp/2nb4/8/R5b1/5N2/PPP2PPP/3R2K1 w - - 0 1', 'freeGame', TAKE),
  ],
  parer: [
    watch(CHECKED, 'threeWays', 'e1 g1'),
    watch(CHECKED, 'take', 'e1', 'a1e1'),
    watch(CHECKED, 'block', 'f1', 'd3f1'),
    watch(CHECKED, 'flee', 'h2', 'g1h2'),
    together('4k3/8/8/8/1b6/P7/5PPP/4K2R w - - 0 1', 'doTake', { do: 'parry', way: 'take' }),
    alone('4r1k1/5ppp/8/8/8/8/3N1PPP/4KB2 w - - 0 1', 'doBlock', { do: 'parry', way: 'block' }),
    alone('6k1/5ppp/8/2b5/8/2N5/4Q1PP/5RK1 w - - 0 1', 'doAny', { do: 'parry' }),
    alone('r3r1k1/ppp2ppp/8/8/4P3/2N2n2/PPP1BPPP/R2Q1RK1 w - - 0 1', 'doKnight', { do: 'parry', way: 'take' }),
  ],
  couloir: [
    watch(LOCKED, 'locked', 'g8 f7 g7 h7'),
    watch(LOCKED, 'corridor', 'guard', 'd1d8'),
    together('6k1/1p3ppp/p7/8/8/8/1P3PPP/R3R1K1 w - - 0 1', 'mateOne', mate(1)),
    alone('6k1/5pp1/7p/8/8/3B4/5PPP/4R1K1 w - - 0 1', 'air', mate(1)),
    alone('2rr2k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1', 'guards', mate(2)),
    alone('4r1k1/pp3ppp/2p5/8/8/2P2Q2/PP3PPP/4R1K1 w - - 0 1', 'mateGame', mate(1)),
  ],
  echelle: [
    watch(LADDER, 'wall', 'reach a7'),
    watch(LADDER, 'second', 'guard', 'b1b8'),
    together('8/5k2/R7/1R6/8/8/8/6K1 w - - 0 1', 'ladderTwo', mate(2)),
    alone('8/8/5k2/R7/1R6/8/8/6K1 w - - 0 1', 'ladder', mate(5)),
    alone('8/1k6/R7/7R/8/8/8/6K1 w - - 0 1', 'attacked', mate(6)),
    alone('8/8/8/4k3/8/8/6K1/RR6 w - - 0 1', 'middle', mate(12)),
  ],
  fourchette: [
    watch('6k1/5p1p/8/3q4/4N3/8/6PP/6K1 w - - 0 1', 'twoAtOnce', 'forks', 'e4f6'),
    watch('8/5pkp/5N2/3q4/8/8/6PP/6K1 w - - 0 1', 'harvest', 'd5', 'f6d5'),
    together('r3k3/ppp2ppp/8/3N4/8/8/PPP2PPP/6K1 w q - 0 1', 'knightFork', fork(5)),
    alone('6k1/5ppp/8/2n1b3/8/2P5/3P1PPP/6K1 w - - 0 1', 'pawnFork', fork(2)),
    alone('r5k1/p4ppp/8/7n/8/7P/3Q1PP1/6K1 w - - 0 1', 'queenFork', fork(3)),
    alone('2r3k1/1q3ppp/p7/8/4N3/1P6/P4PPP/3RR1K1 w - - 0 1', 'gameFork', fork(2)),
  ],
};
