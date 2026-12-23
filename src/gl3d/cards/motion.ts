/** How a card goes from one place to another. No renderer and no clock: time comes in, a pose comes out. */
import { type CardPose, type CardShape, createPose } from './card';

/** One part of a way. */
export interface Leg {
  to: Readonly<CardPose>;
  /** Seconds. */
  time: number;
  /** Seconds before it starts. */
  after?: number;
  /** Height added in the middle of the way, in metres. */
  arc?: number;
  /** `soft` starts and ends slowly. `land` comes down as a thing that falls. Default: `rise`, that starts at once and ends slowly. */
  ease?: 'rise' | 'soft' | 'land';
}

export interface CardMotion {
  /** As it is now. */
  readonly pose: Readonly<CardPose>;
  /** Something is left to show. */
  readonly busy: boolean;
  /** Leaves from where the card is now, in the air too, and forgets what was left of the way. */
  go(...legs: Leg[]): void;
  /** The same way continues with one more part. */
  then(leg: Leg): void;
  /** At its end at once. */
  settle(): void;
  /** True when a part of the way has ended in this step. */
  update(dt: number): boolean;
}

const EASES = {
  rise: (t: number) => 1 - (1 - t) ** 3,
  soft: (t: number) => t * t * (3 - 2 * t),
  land: (t: number) => t * t,
} as const;
const KEYS = Object.keys(createPose()) as (keyof CardPose)[];

/** Height of the middle of a card whose lowest corner touches the table. */
export const floorOf = ({ width, length, thickness }: CardShape, { tilt, turn, wide, long }: Readonly<CardPose>): number =>
  (length * long * Math.abs(Math.sin(tilt)) + Math.abs(Math.cos(tilt)) * (width * wide * Math.abs(Math.sin(turn)) + thickness * Math.abs(Math.cos(turn)))) / 2;

/** No corner ever goes through the table, which is at height 0. */
export function createMotion(shape: CardShape, first: Readonly<CardPose>): CardMotion {
  const pose = createPose(first);
  const from = createPose(first);
  let legs: Leg[] = [];
  let time = 0;
  const end = () => {
    const [leg] = legs;
    legs = legs.slice(1);
    Object.assign(pose, leg.to);
    Object.assign(from, leg.to);
  };
  return {
    pose,
    get busy() { return legs.length > 0; },
    go(...next) {
      legs = next;
      time = 0;
      Object.assign(from, pose);
    },
    then(leg) { legs = [...legs, leg]; },
    settle() {
      while (legs.length > 0) end();
      time = 0;
    },
    update(dt) {
      let ended = false;
      time += dt;
      while (legs.length > 0) {
        const { to, time: lasts, after = 0, arc = 0, ease = 'rise' } = legs[0];
        if (time >= after + lasts) {
          time -= after + lasts;
          end();
          ended = true;
          continue;
        }
        if (time <= after) break;
        const t = (time - after) / lasts;
        const way = EASES[ease](t);
        for (const key of KEYS) pose[key] = from[key] + (to[key] - from[key]) * way;
        pose.y = Math.max(pose.y + arc * 4 * t * (1 - t), floorOf(shape, pose));
        break;
      }
      if (legs.length === 0) time = 0;
      return ended;
    },
  };
}
