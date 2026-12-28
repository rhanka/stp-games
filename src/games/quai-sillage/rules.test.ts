import { describe, expect, it } from "vitest";
import { createRace, position, START, step, type Command } from "./rules";
import { ahead, HALF_ROAD, LENGTH, metresToBend, offsetAt, road } from "./track";

const DT = 1 / 60;
const handsOff: Command = { steer: 0, brake: false, boost: false };
const tick = (race: ReturnType<typeof createRace>, count: number, command = handsOff) => {
  for (let i = 0; i < count; i++) step(race, command, DT);
};

describe("the dockside loop", () => {
  it("closes continuously with metres and lane offsets preserved", () => {
    expect(road(LENGTH, 2)).toEqual(road(0, 2));
    expect(ahead(LENGTH - 3, 7)).toBe(10);
    for (let s = 0; s < LENGTH; s += 2.5) {
      const a = road(s, -4), b = road(s + 0.01, -4);
      expect(offsetAt(a.x, a.z)).toBeCloseTo(-4, 8);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.011);
    }
  });
});

describe("the duel", () => {
  it("holds the grid before timing and consumes nitrous only while accelerating", () => {
    const race = createRace();
    tick(race, 60, { ...handsOff, boost: true });
    expect(race.time).toBeCloseTo(1 - START);
    expect(race.player.s).toBe(0);
    expect(race.nitrous).toBe(1);
    tick(race, 110);
    tick(race, 30, { ...handsOff, brake: true, boost: true });
    expect(race.boosting).toBe(false);
    expect(race.nitrous).toBe(1);
    const normal = structuredClone(race);
    tick(race, 60, { ...handsOff, boost: true });
    tick(normal, 60);
    expect(race.player.speed).toBeGreaterThan(normal.player.speed + 4);
    expect(race.nitrous).toBeCloseTo(1 - 1 / 2.4);
    tick(race, 180, { ...handsOff, boost: true });
    expect(race.nitrous).toBe(0);
    expect(race.boosting).toBe(false);
  });

  it("scrubs speed at the barrier when a bend is entered too fast", () => {
    const fast = createRace();
    fast.time = 1;
    Object.assign(fast.player, { s: 110, speed: 33, lane: 2.5 });
    const slower = structuredClone(fast);
    slower.player.speed = 16;
    let hit = false;
    for (let i = 0; i < 60; i++) {
      tick(fast, 1);
      hit ||= fast.impact > 0;
    }
    tick(slower, 60);
    expect(hit).toBe(true);
    expect(fast.player.speed).toBeLessThan(28);
    expect(fast.player.lane).toBeLessThan(HALF_ROAD);
    expect(slower.impact).toBe(0);
  });

  it("allows a clean line with well-timed boost to beat the rival", () => {
    const race = createRace();
    for (let i = 0; i < 60 * 40 && race.player.finish === null; i++) {
      const d = metresToBend(race.player.s);
      const target = -3.85;
      step(race, {
        steer: Math.max(-1, Math.min(1, (target - race.player.lane) * 0.7)),
        brake: race.player.speed > Math.sqrt(16 ** 2 + 13 * d),
        boost: race.player.s > 13 && race.player.s < 57,
      }, DT);
    }
    expect(race.player.finish).not.toBeNull();
    expect(position(race)).toBe(1);
    const finished = structuredClone(race);
    tick(race, 20, { ...handsOff, boost: true });
    expect(race).toEqual(finished);
  });

  it("gives second place to an unsteered run", () => {
    const race = createRace();
    tick(race, 60 * 40);
    expect(race.player.finish).not.toBeNull();
    expect(race.rival.finish).toBeLessThan(race.player.finish!);
    expect(position(race)).toBe(2);
  });
});
