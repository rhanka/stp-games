import { describe, expect, it } from "vitest";
import { createRandom } from "../../core/random";
import { BOOST_SPEED, createRace, FINISH, lap, nextGap, position, START, step, type Command } from "./rules";
import { chase } from "./scene";
import { ahead, clamp, HALF_ROAD, LENGTH, metresToBend, offsetAt, road } from "./track";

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

describe("the race", () => {
  it("holds behind the grid signal and charges from clean braking and slipstream", () => {
    const race = createRace();
    tick(race, 60, { ...handsOff, boost: true });
    expect(race.time).toBeCloseTo(1 - START);
    expect(race.player.s).toBe(0);
    expect(race.nitrous).toBe(0.7);
    tick(race, 110);
    const before = race.nitrous;
    tick(race, 12, { ...handsOff, boost: true });
    expect(race.boosting).toBe(true);
    expect(race.nitrous).toBeLessThan(before);

    const braking = createRace();
    braking.time = 1;
    Object.assign(braking.player, { s: 255, speed: 51 });
    tick(braking, 30, { ...handsOff, brake: true, boost: true });
    expect(braking.boosting).toBe(false);
    expect(braking.brakingCleanly).toBe(true);
    expect(braking.nitrous).toBeGreaterThan(0.79);

    const drafting = createRace();
    drafting.time = 1;
    Object.assign(drafting.player, { speed: 44, lane: -3.55 });
    Object.assign(drafting.rivals[0], { speed: 44, s: 16 });
    tick(drafting, 30);
    expect(drafting.drafting).toBe(true);
    expect(drafting.nitrous).toBeGreaterThan(0.76);
  });

  it("loses grip entering a bend above the limit", () => {
    const fast = createRace();
    fast.time = 1;
    Object.assign(fast.player, { s: 301, speed: 55, lane: 2.5 });
    const slower = structuredClone(fast);
    slower.player.speed = 32;
    tick(fast, 60);
    tick(slower, 60);
    expect(fast.slide).toBeGreaterThan(0.6);
    expect(fast.player.speed).toBeLessThan(slower.player.speed);
    expect(fast.player.lane).toBeLessThan(HALF_ROAD);
  });

  it("ranks all four cars by progress, then by their recorded finish", () => {
    const race = createRace();
    expect(position(race)).toBe(3);
    expect(nextGap(race)).toBe(4);
    race.player.s = 11;
    expect(position(race)).toBe(1);
    expect(nextGap(race)).toBe(-3);
    race.player.s = LENGTH;
    expect(lap(race)).toBe(2);
    race.time = 49;
    race.player.s = FINISH - 0.1;
    race.player.speed = 50;
    race.rivals[0].s = FINISH;
    race.rivals[0].finish = 48.9;
    tick(race, 1);
    expect(race.player.finish).toBeGreaterThan(49);
    expect(race.player.finish).toBeLessThan(49 + DT);
    expect(position(race)).toBe(2);
    const finish = race.player.finish;
    tick(race, 60, { ...handsOff, boost: true });
    expect(race.player.finish).toBe(finish);
    expect(position(race)).toBe(2);
  });

  it("separates bodywork when a rival catches the player beside the rail", () => {
    const race = createRace();
    race.time = 5;
    Object.assign(race.player, { s: 34, lane: HALF_ROAD - 1.02, speed: 30 });
    Object.assign(race.rivals[0], { s: 30, lane: 3.9, speed: 36 });
    tick(race, 1);
    expect(race.player.lane - race.rivals[0].lane).toBeGreaterThanOrEqual(2);
    expect(race.player.lane).toBeLessThan(HALF_ROAD);
  });
});

function drive(seed: number, brakes: boolean, inside = false) {
  const random = createRandom(seed);
  const race = createRace(random);
  const camera = chase();
  const margin = random() * 2.6 - 0.6;
  const line = (inside ? -3 : -0.5) + random() * 1.5;
  let seen = 0, frames = 0, changes = 0, rank = position(race), pending = rank, held = 0, top = 0;
  for (let frame = 0; frame < 60 * 75 && race.player.finish === null; frame++) {
    const { player } = race;
    const d = metresToBend(player.s);
    step(race, {
      steer: clamp((line - player.lane) * 0.85, -1, 1),
      brake: brakes && player.speed > Math.sqrt((33.7 + margin) ** 2 + 2 * (inside ? 11.8 : 11.3) * d),
      boost: d > 75 && player.speed > 37 && race.nitrous > 0.025,
    }, DT, random);
    camera.step(race, DT);
    if (race.time <= 0) continue;
    frames++;
    if (camera.rivalInSight(race, 360, 600)) seen++;
    const place = position(race);
    held = pending === place ? held + DT : 0;
    pending = place;
    if (held > 0.25 && place !== rank) {
      rank = place;
      changes++;
    }
    top = Math.max(top, player.speed);
  }
  return { time: race.player.finish ?? Infinity, rank: position(race), seen: seen / frames, changes, top };
}

it("keeps a race close over 100 seeded starts and makes corner braking pay", () => {
  const seeds = Array.from({ length: 100 }, (_, i) => i + 1);
  const results = seeds.map((seed) => drive(seed, true));
  const average = (values: number[]) => values.reduce((sum, n) => sum + n, 0) / values.length;
  const unbraked = seeds.map((seed) => drive(seed, false));
  expect(results.every(({ time, changes, top }) => time >= 45 && time <= 60 && changes >= 2 && top <= BOOST_SPEED)).toBe(true);
  expect(Math.min(...results.map(({ seen }) => seen))).toBeGreaterThanOrEqual(0.6);
  expect(average(unbraked.map(({ time }) => time))).toBeGreaterThan(average(results.map(({ time }) => time)) + 2);
  expect(seeds.slice(0, 16).some((seed) => drive(seed, true, true).rank === 1)).toBe(true);
});
