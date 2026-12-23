import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { STEP } from '../../core/testing';
import { COLUMNS, createWorld, cueOf, CUE_TIME, cycleOf, ensureRows, headingOf, itemX, type Lane } from './rules';
import { worldOf } from './worlds';
import type { WorldId } from './worlds/ids';

const lanesOf = (id: WorldId, pace: 'calme' | 'vif' = 'calme'): Lane[] => {
  const lanes: Lane[] = [];
  for (let seed = 1; seed <= 6; seed++) {
    const world = createWorld(createRandom(seed), pace, worldOf(id).course);
    ensureRows(world, 200);
    for (const row of world.rows) if (row.kind === 'path' && row.beat) lanes.push(row);
  }
  return lanes;
};

/** What one cart of a lane does during a whole cycle, step by step. The wrap at the end of the loop is taken out. */
function follow(lane: Lane) {
  const [item] = lane.items;
  const speeds: number[] = [];
  const cues: number[] = [];
  const headings: number[] = [];
  let before = itemX(lane, item, 0);
  for (let time = STEP; time <= cycleOf(lane); time += STEP) {
    const now = itemX(lane, item, time);
    let moved = now - before;
    if (Math.abs(moved) > lane.loop / 2) moved -= Math.sign(moved) * lane.loop;
    speeds.push(moved / STEP);
    cues.push(cueOf(lane, time));
    headings.push(headingOf(lane, time));
    before = now;
  }
  return { speeds, cues, headings };
}

describe('carts that turn back', () => {
  it.each(['calme', 'vif'] as const)('come back to the same place, start and stop gently, and light the ground on the side they will go: %s', (pace) => {
    const lanes = lanesOf('marche', pace);
    expect(lanes.length).toBeGreaterThan(30);
    for (const lane of lanes) {
      const { speeds, cues, headings } = follow(lane);
      const fastest = Math.max(...speeds.map(Math.abs));
      expect(fastest).toBeLessThan(4);
      expect(Math.abs(speeds.reduce((sum, speed) => sum + speed, 0) * STEP)).toBeLessThan(0.1);
      expect(speeds.some((speed) => speed > 0.5) && speeds.some((speed) => speed < -0.5)).toBe(true);
      let lit = 0;
      speeds.forEach((speed, i) => {
        if (i > 0) expect(Math.abs(speed - speeds[i - 1])).toBeLessThan(0.4);
        if (Math.abs(speed) > 0.3) expect(Math.sign(speed)).toBe(headings[i]);
        lit = cues[i] !== 0 ? lit + STEP : 0;
        // It sets off: the light has been there for a while, on that side.
        if (Math.abs(speed) < 0.02 || Math.abs(speeds[i - 1] ?? 1) >= 0.02) return;
        const seen = cues.slice(Math.max(0, i - 30), i).filter((cue) => cue !== 0);
        if (i > 60) expect(seen.length * STEP).toBeGreaterThan(CUE_TIME / 2);
        if (i > 60) expect(Math.sign(seen.at(-1)!)).toBe(Math.sign(speed));
      });
    }
  });

  it('are only on paths, in the market, and leave room to cross', () => {
    for (const id of ['jardin', 'village', 'port', 'vallee'] as const) expect(lanesOf(id)).toHaveLength(0);
    for (const lane of lanesOf('marche')) {
      for (let time = 0; time < cycleOf(lane); time += 0.5) {
        const free = Array.from({ length: COLUMNS }, (_, x) => x).filter((x) => lane.items.every((item) => Math.abs(itemX(lane, item, time) - x) > item.size / 2 + 0.5));
        expect(free.length).toBeGreaterThan(0);
      }
    }
  });
});
