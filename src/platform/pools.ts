/** Water that stands in basins, and a tide. What leaves a basin arrives in another one: the water of a room is always the same. Volumes are in tiles of water. */
import { clamp, DT, ease, RATE } from './maths';

/** `x`, `w`: from one wall to the other; `y`: its floor; `h`: how deep it can be. `from`: how deep it is at first. */
export interface Pool { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly from: number }
/** A wheel sends the water of one basin into another one, `speed` tiles of water in a second, then back at its next turn. */
export interface Wheel { readonly from: number; readonly to: number; readonly speed: number }
export interface Waters { readonly pools: readonly Pool[]; readonly wheels: readonly Wheel[] }

/** The volume of each basin, then for each wheel 0, or 1 once it is turned. A list of numbers: it is copied with the rest of a run. */
export const createPools = ({ pools, wheels }: Waters): number[] => [...pools.map(({ w, from }) => w * from), ...wheels.map(() => 0)];
export const turnWheel = ({ pools }: Waters, water: number[], wheel: number): void => { water[pools.length + wheel] = 1 - water[pools.length + wheel]; };

/** One step. A basin takes only what it can hold, and gives only what it has. */
export function stepPools({ pools, wheels }: Waters, water: number[]): void {
  for (let i = 0; i < wheels.length; i++) {
    const { from, to, speed } = wheels[i];
    const [out, into] = water[pools.length + i] ? [from, to] : [to, from];
    // Turned back, a wheel returns only what came through it: the basin that was full at first is full again.
    const room = (water[pools.length + i] ? pools[into].h : pools[into].from) * pools[into].w - water[into];
    const goes = clamp(Math.min(speed * DT, water[out], room), 0, Infinity);
    water[out] -= goes;
    water[into] += goes;
  }
}

/** How high the water stands over this place, from the bottom of the level; -Infinity where there is none. */
export function surfaceAt({ pools }: Waters, water: readonly number[], x: number, y: number): number {
  for (let i = 0; i < pools.length; i++) {
    const pool = pools[i];
    if (x >= pool.x && x < pool.x + pool.w && y >= pool.y - 0.5 && y < pool.y + pool.h + 1 && water[i] > 0.01) return pool.y + water[i] / pool.w;
  }
  return -Infinity;
}

/** Seconds: the sea goes out, stays low, comes back; `round`: then again, for ever. */
export interface Tide { readonly ebb: number; readonly slack: number; readonly flood: number; readonly round?: true }
/** How high the sea is, from 1 to 0 and back to 1, after a number of steps. The time alone tells it. */
export function tideAt({ ebb, slack, flood }: Tide, steps: number): number {
  const time = steps / RATE;
  return time < ebb ? 1 - ease(time / ebb) : time < ebb + slack ? 0 : ease(Math.min(1, (time - ebb - slack) / flood));
}
