/**
 * The live story of Theseus and the Minotaur, read by both views: how far Theseus has walked in the terraces of the maze, the red thread behind
 * him and on the floor, the sleep of the Minotaur, the oars and the sail. Every motion is a sum of eased shares, so that two quick goals never make it jump.
 */
import { arch, left, smooth } from '../motion';
import { curve } from '../physics';
import table from '../tables/theseus';
import type { Place, Point } from '../tables/types';
import type { TableView } from './types';

export type Maze = Pick<TableView, 'time' | 'step' | 'since' | 'told' | 'age' | 'left'> & Partial<Pick<TableView, 'reached'>>;

const middle = ([a, b]: readonly (readonly number[])[]): Place => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
export const COLUMNS = (['a', 'b', 'c'] as const).map((id) => ({ id, at: table.parts[id].at as Place }));
export const INWARD = (['s1', 's2', 's3'] as const).map((id) => ({ id, at: middle(table.parts[id].p) }));
export const OUTWARD = (['t1', 't2', 't3'] as const).map((id) => ({ id, at: middle(table.parts[id].p) }));
export const OARS = (['oar1', 'oar2', 'oar3'] as const).map((id) => {
  const p = table.parts[id].p as readonly Place[];
  return { id, at: middle(p), turn: Math.atan2(p[0][1] - p[1][1], p[1][0] - p[0][0]), a: p[0], b: p[1] };
});
/** The island of stone on the floor, its corners once. */
export const HEART = table.walls[3].p.slice(0, -1) as readonly Place[];
export const SPOOL: Place = [-4.7, 12];
export const DOLPHIN: Place = [3.74, 11.82];

/** The thread on the floor: from the spool between the slings through the three marks, then to the foot of the heart; the way out goes past it to the gangway. */
const START: Place = [-0.42, 15.1];
export const THREAD_IN: readonly Place[] = [START, INWARD[0].at, INWARD[1].at, INWARD[2].at];
export const THREAD_OUT: readonly Place[] = [START, OUTWARD[0].at, OUTWARD[1].at, OUTWARD[2].at];

/** Terraces of the maze behind the arch: front edge, top, left and right ends. */
export const TIERS = [
  { z: -1, y: 0.45, x0: -6.2, x1: 1.9 },
  { z: -1.85, y: 1.05, x0: -5.3, x1: 1 },
  { z: -2.7, y: 1.65, x0: -4.4, x1: 0.1 },
] as const;
export const BACK = -4.3;
/** Short walls across both corridors, by turns from the front and from the back. */
export const STUBS = [0, 1].flatMap((tier) => [0, 1, 2, 3, 4].map((i) => {
  const front = i % 2 === tier;
  return { tier, x: TIERS[tier].x1 - 1.15 - i * (tier ? 1.06 : 1.4), z: TIERS[tier].z - (front ? 0.13 : 0.72), front };
}));
export const STUB = [0.22, 0.48, 0.26] as const;
/** The two flights of steps, from the foot `x0` to the edge `x1` of the terrace above. */
export const FLIGHTS = [{ x0: -5.7, x1: -5.3, y0: 0.45, y1: 1.05, z: -2.25 }, { x0: 0.5, x1: 0.1, y0: 1.05, y1: 1.65, z: -3.28 }] as const;
export const STAIRS = 6;
export const STAIR_WIDE = 0.55;
/** Bowls of fire on the ends of the terraces. */
export const TORCHES: readonly Point[] = [[-6, 0.62, -1.15], [1.75, 0.62, -1.15], [-4.25, 1.82, -2.85], [-0.05, 1.82, -2.85]];
/** The walk of Theseus: along the first terrace to the left, up, along the second one to the right, up, and to the Minotaur. */
const weave = (tier: number): Point[] => STUBS.filter((stub) => stub.tier === tier).map(({ x, front }) => [x, TIERS[tier].y, TIERS[tier].z - (front ? 0.555 : 0.31)]);
/** Up the steps along their edges, from one step before the first: his feet are never in the stone. */
const climb = ({ x0, x1, y0, y1, z }: typeof FLIGHTS[number]) => [0, 1, 2, 3].map((i): Point => [x0 + (x1 - x0) * (i / 3 - 1 / STAIRS), y0 + ((y1 - y0) * i) / 3, z]);
const [UP1, UP2] = FLIGHTS.map(climb);
export const WALK = [
  ...curve([[2.35, 0.45, -1.5], ...weave(0), [-5.7, 0.45, -1.6], [-5.9, 0.45, -1.95], [-5.88, 0.45, -2.2], UP1[0]], 0.34), ...UP1.slice(1, 3),
  ...curve([UP1[3], ...weave(1).reverse(), [0.72, 1.05, -2.45], [0.78, 1.05, -3], [0.74, 1.05, -3.23], UP2[0]], 0.34), ...UP2.slice(1, 3),
  ...curve([UP2[3], [-0.4, 1.65, -3.25], [-0.95, 1.65, -3]], 0.34),
];
/** Share of the walk at the end of each mark. */
const SHARES = [0.45, 0.43, 0.12] as const;
const REACH = 0.9;
/** The eased shares of the marks that are behind him. */
const shares = (view: Maze, marks: readonly { readonly id: string }[], at: number, each: readonly number[]) => {
  let sum = 0;
  for (let i = 0; i < 3; i++) if (view.told >= 0 || view.step > at || (view.step === at && view.left(marks[i].id) === 0)) sum += each[i] * smooth((view.reached?.(marks[i].id) ?? 1e9) / REACH);
  return sum;
};
const OUT_SHARES = [0.12, 0.43, 0.45] as const;
/** From 0 at the harbour to 1 at the Minotaur, and back. */
export const walked = (view: Maze) => shares(view, INWARD, 1, SHARES) - shares(view, OUTWARD, 2, OUT_SHARES);

/** How much of a piece of the floor thread lies there: drawn behind the ball on the way in, wound up piece by piece on the way out. */
export const laid = (view: Maze, i: number) => (view.step !== 1 || view.told >= 0 || view.left(INWARD[i].id) > 0 ? 0 : smooth((view.reached?.(INWARD[i].id) ?? 1e9) / 0.5));
export const rest = (view: Maze, i: number) => (view.step !== 2 || view.told >= 0 ? 0
  : smooth((view.since - 0.15 * i) / 0.5) * (view.left(OUTWARD[i].id) > 0 ? 1 : 1 - smooth((view.reached?.(OUTWARD[i].id) ?? 1e9) / 0.5)));

/** 0 awake, 1 asleep: his head comes down in 0.6 s when Theseus reaches him, and he wakes up with the next story. */
export const asleep = (view: Maze) => (view.told >= 0 || view.step > 1 ? smooth((view.reached?.('s3') ?? 1e9) / 0.6) : view.step === 0 ? 1 - smooth(view.since / 0.6) : 0);
const wasTold = (view: Maze, seconds: number) => (view.step === 0 && view.told < 0 ? 1 - smooth(view.since / seconds) : 0);
/** The square sail falls open in 0.7 s, then the ship leaves the harbour. */
export const sailOpen = (view: Maze) => (view.told >= 0 ? smooth(view.told / 0.7) : wasTold(view, 0.7));
export const atSea = (view: Maze) => (view.told >= 0 ? smooth((view.told - 0.5) / 6) : wasTold(view, 2));
/** The ball of thread turns on its pin when it is hit, and gets smaller while the thread is out. */
export const spun = (view: Maze) => 2.6 * left(view.age('spool'), 0.5);
export const wound = (view: Maze) => 1 - 0.3 * walked(view);
export const leap = (view: Maze) => arch(view.age('wave') / 0.6);

/** The thread behind the ball itself, while it is in the maze: the last places where the first ball rolled, nearest first. Made once for a view; it makes nothing in a frame. */
const KEPT = 22;
export function createTail() {
  const places = Array.from({ length: KEPT }, () => ({ x: 0, z: 0 }));
  let count = 0;
  return {
    places,
    /** How many places are worth a line, once the ball of this moment is read. */
    see(view: Pick<TableView, 'step' | 'told' | 'ball'>): number {
      const q = view.ball();
      if (!q?.live || q.rail || q.hole || view.told >= 0 || view.step < 1 || view.step > 2 || q.x > 4.1) return (count = 0);
      const far = count ? Math.hypot(q.x - places[0].x, q.z - places[0].z) : 9;
      if (far > 2.5) count = 0;
      if (far > 0.32) {
        const last = places[KEPT - 1];
        for (let i = KEPT - 1; i > 0; i--) places[i] = places[i - 1];
        places[0] = last;
        last.x = q.x;
        last.z = q.z;
        count = Math.min(KEPT, count + 1);
      }
      return count;
    },
  };
}

/** The next thing to shoot at: one beacon shows it. */
export const CUES = {
  spool: [-4.05, 1.95, 12], west: [-4.5, 2.25, 6.4], ship: [1.62, 1.35, 8.8],
  oar1: [OARS[0].at[0], 1.3, OARS[0].at[1]], oar2: [OARS[1].at[0], 1.3, OARS[1].at[1]], oar3: [OARS[2].at[0], 1.3, OARS[2].at[1]],
  ...Object.fromEntries([...INWARD, ...OUTWARD].map(({ id, at }) => [id, [at[0], 0.6, at[1]]])),
} as Readonly<Record<string, Point>>;
export function wanted(view: Maze): string | null {
  if (view.told >= 0) return null;
  for (const { id } of table.story[view.step].goals) if (view.left(id) > 0) return id;
  return null;
}

/** Top, middle and foot of the sky: morning, afternoon, dusk in the maze, rose dawn, then the clear day of the departure. */
export const SKIES = [
  ['2f7fae', '86bccb', 'f3d9a6'],
  ['2c6c9c', '90aebb', 'f6c98c'],
  ['33467c', '8c6a8e', 'f0a070'],
  ['4a78a4', 'c9a3a8', 'ffd09a'],
  ['2a86bc', '8fcbd8', 'fbe6b4'],
] as const;
