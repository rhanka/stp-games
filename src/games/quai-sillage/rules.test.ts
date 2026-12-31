import { describe, expect, it } from "vitest";
import { createRandom } from "../../core/random";
import { BOOST_SPEED, createRace, FINISH, finishGap, lap, nextGap, position, START, step, TOP_SPEED, type Command } from "./rules";
import { drive, DT, simulatedHands, type Hands } from "./drivers.test-helper";
import { ahead, clamp, curvature, HALF_ROAD, LENGTH, metresToBend, offsetAt, road } from "./track";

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
  it("eases a free rival off its pace on a straight without lighting its brakes, mistake included", () => {
    const race = createRace();
    race.time = 1;
    Object.assign(race.player, { s: 0, speed: 20 });
    Object.assign(race.rivals[0], { s: 100, speed: 58, lane: -3.55, laneTarget: -3.55, lapse: 0 });
    let previous = race.rivals[0].speed;
    for (let i = 0; i < 60; i++) {
      tick(race, 1);
      expect(race.rivals[0].braking).toBe(false);
      expect(previous - race.rivals[0].speed).toBeLessThanOrEqual(4 * DT + 1e-9);
      previous = race.rivals[0].speed;
    }
    expect(race.rivals[0].speed).toBeLessThan(58);

    const lapsing = createRace();
    lapsing.time = 1;
    Object.assign(lapsing.player, { s: 0, speed: 20 });
    Object.assign(lapsing.rivals[0], { s: 100, speed: 58, lane: -3.55, laneTarget: -3.55, lapse: 1.2 });
    tick(lapsing, 10);
    expect(lapsing.rivals[0].braking).toBe(false);
    expect(lapsing.rivals[0].speed).toBeLessThan(58);

    const bending = createRace();
    bending.time = 1;
    Object.assign(bending.player, { s: 0, speed: 20 });
    Object.assign(bending.rivals[0], { s: 250, speed: 50, lane: -3.55, laneTarget: -3.55, lapse: 0 });
    tick(bending, 1);
    expect(bending.rivals[0].braking).toBe(true);
  });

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

  it("never lets late braking alone stop the car: braking holds about 18 m/s", () => {
    const race = createRace();
    race.time = 1;
    Object.assign(race.player, { s: 10, speed: 40 });
    let lowest = Infinity;
    for (let i = 0; i < 60 * 6; i++) {
      tick(race, 1, { ...handsOff, brake: true });
      lowest = Math.min(lowest, race.player.speed);
    }
    expect(lowest).toBeGreaterThanOrEqual(18 - 1e-8);
    expect(race.player.speed).toBeCloseTo(18, 5);
  });

  it("holds a rival brake light for at least 0.15 s once lit", () => {
    const race = createRace();
    race.time = 1;
    Object.assign(race.player, { s: 0, speed: 20 });
    Object.assign(race.rivals[0], { s: 250, speed: 50, lane: -3.55, laneTarget: -3.55, lapse: 0 });
    tick(race, 1);
    expect(race.rivals[0].braking).toBe(true);
    let lit = 1;
    for (let i = 0; i < 30 && race.rivals[0].braking; i++) {
      Object.assign(race.rivals[0], { speed: 30 });
      tick(race, 1);
      if (race.rivals[0].braking) lit++;
    }
    expect(lit).toBeGreaterThanOrEqual(9);
    expect(race.rivals[0].braking).toBe(false);
  });

  it("ranks all four cars by progress, then by their recorded finish", () => {
    const race = createRace();
    expect(position(race)).toBe(3);
    expect(nextGap(race)).toBe(5.5);
    race.player.s = 14;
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

  it("reads the finish gap in seconds, to the winner or from second place", () => {
    const lost = createRace();
    expect(finishGap(lost)).toBeNull();
    lost.player.finish = 50;
    lost.rivals[0].finish = 48.7;
    lost.rivals[1].finish = 52;
    lost.rivals[2].finish = 54;
    expect(finishGap(lost)).toBeCloseTo(1.3);

    const won = createRace();
    won.player.finish = 49;
    won.rivals[0].finish = 50.2;
    won.rivals[1].finish = 51;
    won.rivals[2].finish = 52;
    expect(finishGap(won)).toBeCloseTo(1.2);

    const stillRacing = createRace();
    stillRacing.player.finish = 49;
    stillRacing.time = 51;
    Object.assign(stillRacing.rivals[0], { s: FINISH - 100, speed: 50 });
    Object.assign(stillRacing.rivals[1], { s: FINISH - 300, speed: 50 });
    Object.assign(stillRacing.rivals[2], { s: FINISH - 400, speed: 50 });
    expect(finishGap(stillRacing)).toBeCloseTo(4);
  });

  it("pushes bodywork apart over about a quarter of a second, beside the rail, without ever jumping", () => {
    const race = createRace();
    race.time = 5;
    Object.assign(race.player, { s: 34, lane: HALF_ROAD - 1.02, speed: 30 });
    Object.assign(race.rivals[0], { s: 30, lane: 3.9, speed: 36 });
    let jump = 0;
    let before = race.player.lane - race.rivals[0].lane;
    for (let i = 0; i < 45; i++) {
      tick(race, 1);
      const now = race.player.lane - race.rivals[0].lane;
      jump = Math.max(jump, Math.abs(now - before));
      before = now;
      expect(Math.abs(race.player.lane)).toBeLessThanOrEqual(HALF_ROAD - 1.02);
      expect(Math.abs(race.rivals[0].lane)).toBeLessThanOrEqual(HALF_ROAD - 1.02);
    }
    expect(jump).toBeLessThan(0.3);
    expect(race.player.lane - race.rivals[0].lane).toBeGreaterThanOrEqual(2);
  });

  it.each([
    ["straight", 30, "same lane", 17, 0],
    ["straight", 30, "half overlapped", 17, 1.2],
    ["straight", 30, "side by side", 0.05, 1.2],
    ["bend", 325, "same lane", 17, 0],
    ["bend", 325, "half overlapped", 17, 1.2],
    ["bend", 325, "side by side", 0.05, 1.2],
  ] as const)("tracks real travel on the %s at %s m, %s", (_section, s, alignment, gap, lane) => {
    for (const closing of [5, 10, 15, 20, 26]) {
      const race = createRace();
      race.time = 5;
      const speed = 35 + closing;
      const alongside = alignment === "side by side";
      Object.assign(race.player, { s, lane: 0, speed });
      const [rival] = race.rivals;
      race.rivals = [rival];
      Object.assign(rival, { s: s + gap, speed: 35, lane, home: lane, laneTarget: lane, pace: 35 / 54.6, mistake: Infinity });
      const solo = structuredClone(race);
      solo.rivals = [];
      let previousTravel = speed;
      let brakedEarly = false;
      const context = `${alignment} at ${s} m, closing at ${closing} m/s`;
      for (let frame = 0; frame < 90; frame++) {
        const command = ({ player }: typeof race) => ({
          ...handsOff,
          steer: clamp(-(player.speed ** 2) * curvature(player.s) / 25 - player.lane * 0.3 - player.lateral * 0.1, -1, 1),
          boost: speed > TOP_SPEED,
        });
        const previous = race.player.s;
        const rivalPrevious = rival.s;
        tick(race, 1, command(race));
        tick(solo, 1, command(solo));
        const travel = (race.player.s - previous) / DT;
        const clearance = rival.s - race.player.s;
        const sideGap = Math.abs(rival.lane - race.player.lane);
        expect(travel, context).toBeGreaterThan(0);
        expect(rival.s, context).toBeGreaterThanOrEqual(rivalPrevious);
        expect(Math.abs(travel - race.player.speed), context).toBeLessThanOrEqual(1);
        if (!alongside && sideGap < 2.05) expect(clearance, context).toBeGreaterThanOrEqual(5.3 - 1e-6);
        if (!alongside) {
          if (clearance > 6 && travel < solo.player.speed - 0.5) brakedEarly = true;
          expect(previousTravel - travel, context).toBeLessThan(1.4);
        }
        if (alongside && frame < 15) {
          expect(solo.player.speed - travel, context).toBeLessThan(1);
          if (Math.abs(clearance) < 5.3) expect(rival.lane - race.player.lane, context).toBeGreaterThanOrEqual(lane);
        }
        previousTravel = travel;
      }
      if (alongside) expect(race.player.s, context).toBeGreaterThan(rival.s);
      if (!alongside && closing >= 15) expect(brakedEarly, context).toBe(true);
    }
  });

  it("reports the actual travel when a late approach reaches the bumper", () => {
    const race = createRace();
    race.time = 5;
    Object.assign(race.player, { s: 30, lane: 0, speed: BOOST_SPEED });
    const [rival] = race.rivals;
    race.rivals = [rival];
    Object.assign(rival, { s: 35.3, speed: 35, lane: 0, home: 0, laneTarget: 0, pace: 35 / 54.6, mistake: Infinity });
    tick(race, 1);
    const travel = (race.player.s - 30) / DT;
    expect(travel).toBeCloseTo((rival.s - 35.3) / DT);
    expect(race.player.speed).toBeCloseTo(travel);
    expect(rival.s - race.player.s).toBeCloseTo(5.3);
  });

  it("keeps a queue in order when both trailing cars reach a bumper", () => {
    const race = createRace();
    race.time = 5;
    Object.assign(race.player, { s: 60, lane: 0, speed: 20 });
    for (const [index, rival] of race.rivals.entries()) {
      Object.assign(rival, { s: 60 - 5.3 * (index + 1), lane: 0, speed: 50, home: 0, laneTarget: 0 });
    }
    const cars = [race.player, ...race.rivals];
    const starts = cars.map(car => car.s);
    tick(race, 1);
    for (const [index, car] of cars.entries()) {
      expect(car.s).toBeGreaterThan(starts[index]);
      if (index > 0) expect(cars[index - 1].s - car.s).toBeCloseTo(5.3);
    }
  });
});

it("paces the rivals by level, with a seeded form of each race around its pace", () => {
  const medianPace = (niveau: "facile" | "moyen" | "difficile", index: number) => {
    const paces = Array.from({ length: 200 }, (_, seed) => createRace(createRandom(seed + 1), niveau).rivals[index].pace)
      .sort((a, b) => a - b);
    return paces[100];
  };
  for (const index of [0, 1, 2]) {
    expect(medianPace("facile", index)).toBeLessThan(medianPace("moyen", index));
    expect(medianPace("moyen", index)).toBeLessThan(medianPace("difficile", index));
  }
  expect(createRace(createRandom(3), "facile").level).toBe("facile");
  expect(createRace(createRandom(3), "nope" as never).level).toBe("moyen");
  // The form stays within 7.5 % around each rival's pace: the fastest and slowest draws of one rival
  // over many races never spread wider than that band allows, at every level.
  for (const niveau of ["facile", "moyen", "difficile"] as const) for (const index of [0, 1, 2]) {
    const paces = Array.from({ length: 400 }, (_, seed) => createRace(createRandom(seed + 1), niveau).rivals[index].pace);
    expect(Math.max(...paces) / Math.min(...paces)).toBeLessThanOrEqual(1.075 / 0.925 + 1e-9);
  }
});

it("runs wide with a neutral wheel and holds a line with a measured pull", () => {
  const neutral = createRace();
  neutral.time = 1;
  neutral.rivals = [];
  Object.assign(neutral.player, { s: 335, speed: 32, lane: 0 });
  const steered = structuredClone(neutral);
  tick(neutral, 34, { ...handsOff, assist: true });
  tick(steered, 34, { steer: -0.64, brake: false, boost: false });
  expect(neutral.player.lane).toBeGreaterThan(0.8);
  expect(neutral.player.heading).toBeLessThan(0);
  expect(Math.abs(steered.player.lane)).toBeLessThan(0.2);
  expect(steered.slide).toBeGreaterThan(0.15);
});

it("loses at most 6 m/s in any half second without rail contact", () => {
  for (const speed of [30, 38, 47, 55.6, BOOST_SPEED]) {
    for (const brake of [false, true]) {
      for (const assist of [false, true]) {
        const race = createRace();
        race.time = 1;
        Object.assign(race.player, { s: 240, lane: 0, speed });
        const history: number[] = [];
        let windows = 0;
        for (let i = 0; i < 650 && race.player.s < 500; i++) {
          const previous = race.player.speed;
          tick(race, 1, { steer: race.player.s < 299 ? 0 : -0.92, brake, boost: false, assist });
          if (race.wall) history.length = 0;
          else history.push(previous);
          if (history.length === 30) {
            expect(history.shift()! - race.player.speed).toBeLessThanOrEqual(6 + 1e-8);
            windows++;
          }
        }
        expect(windows).toBeGreaterThan(20);
      }
    }
  }
});

it("charges once on rail entry and continues to slide along the rail", () => {
  const race = createRace();
  race.time = 1;
  race.rivals = [];
  Object.assign(race.player, { s: 325, lane: 4.56, speed: 46, heading: -0.13 });
  const start = race.player.speed;
  tick(race, 1);
  expect(race.wall).toBe(1);
  expect(race.impact).toBeGreaterThan(0);
  expect(start - race.player.speed).toBeLessThan(1.8);
  for (let i = 0; i < 48; i++) {
    const speed = race.player.speed, impact = race.impact;
    tick(race, 1);
    expect(race.wall).toBe(1);
    expect(race.player.lane).toBe(HALF_ROAD - 1.02);
    expect(race.impact).toBeLessThanOrEqual(impact);
    expect(speed - race.player.speed).toBeLessThanOrEqual(0.2 + 1e-8);
  }
  expect(race.player.s).toBeGreaterThan(350);
});

it("lifts before braking and keeps steering help near the rails", () => {
  const race = createRace();
  race.time = 5;
  race.rivals = [];
  Object.assign(race.player, { s: 130, speed: 55, lane: 0 });
  const command = { ...handsOff, assist: true };
  let lifted = false;
  while (race.brake === 0 && race.player.s < 290) {
    const speed = race.player.speed;
    tick(race, 1, command);
    if (race.brake === 0 && race.player.speed < speed) lifted = true;
    expect(race.steer).toBe(0);
  }
  expect(lifted).toBe(true);
  expect(race.brake).toBeGreaterThan(0);
  expect(race.player.s).toBeLessThan(290);
  Object.assign(race.player, { s: 340, lane: 3.5, speed: 31 });
  tick(race, 1, command);
  expect(race.steer).toBeLessThan(0);
  expect(race.steer).toBeGreaterThanOrEqual(-0.34);
});

const seeds = Array.from({ length: 40 }, (_, index) => index + 1);
const levels = ["facile", "moyen", "difficile"] as const;

it("finishes with the same time, rank and contacts for the same seed and hands", () => {
  const first = seeds.map(seed => drive(seed, "ordinary", "moyen"));
  expect(seeds.map(seed => drive(seed, "ordinary", "moyen"))).toEqual(first);
  expect(new Set(first.map(result => result.time)).size).toBeGreaterThan(10);
});

it("rewards good manual braking over both help and full throttle", () => {
  let totalAdvantage = 0;
  for (const seed of seeds) {
    const manual = drive(seed, "good", "moyen");
    const assisted = drive(seed, "good-assisted", "moyen");
    expect(manual.time).not.toBeNull();
    expect(assisted.time).not.toBeNull();
    expect(manual.time!).toBeLessThan(assisted.time! - 2);
    const fullThrottle = drive(seed, "good-no-brake", "moyen");
    expect(fullThrottle.time).not.toBeNull();
    totalAdvantage += fullThrottle.time! - manual.time!;
  }
  expect(totalAdvantage / seeds.length).toBeGreaterThanOrEqual(3);
  expect(totalAdvantage / seeds.length).toBeLessThanOrEqual(5);
});

it("makes a wide line pay its outside arc in a bend", () => {
  const distance = (lane: number) => {
    const race = createRace();
    race.time = 1;
    race.rivals = [];
    const roadRatio = 64 / (64 + Math.max(0, lane));
    Object.assign(race.player, { s: 360, lane, speed: 30 * roadRatio, roadRatio });
    const steer = -(30 ** 2) / (25 * (64 + lane));
    tick(race, 1, { ...handsOff, steer });
    return race.player.s - 360;
  };
  expect(distance(4.2) / distance(-4.2)).toBeCloseTo(64 / 68.2, 8);
});

it("beats a solo no-brake driver aiming wide and using boost close to bends", () => {
  const solo = (wide: boolean) => {
    const race = createRace(createRandom(7));
    race.rivals = [];
    const manual = simulatedHands(7, "good");
    for (let frame = 0; frame < 60 * 90 && race.player.finish === null; frame++) {
      const { s, lane, speed, lateral } = race.player;
      const turn = curvature(s + speed * 0.075);
      const steer = clamp(-(speed ** 2) * turn / ((1 + turn * lane) * 25) + (4.2 - lane) * 0.33 - lateral * 0.11, -1, 1);
      tick(race, 1, wide ? { ...handsOff, steer, boost: metresToBend(s) > 40 && speed > 34 } : manual(race));
    }
    expect(race.player.finish).not.toBeNull();
    return race.player.finish!;
  };
  const manual = solo(false), outside = solo(true);
  expect(outside).toBeGreaterThan(manual + 1);
});

for (const level of levels) {
  it("balances three kinds of hands across 40 races at " + level, () => {
    const results = (hands: Hands) => seeds.map(seed => drive(seed, hands, level));
    const ordinary = results("ordinary");
    const poor = results("poor");
    const good = results("good");
    expect([...ordinary, ...poor, ...good].every(race => race.time !== null && race.time < 90)).toBe(true);
    expect(good.filter(race => race.place === 1).length).toBeGreaterThan(
      ordinary.filter(race => race.place === 1).length,
    );
    expect(poor.filter((race, index) => race.time! > ordinary[index].time!).length).toBeGreaterThanOrEqual(26);
    if (level === "facile") expect(ordinary.every(race => race.place <= 2)).toBe(true);
    if (level === "moyen") expect(ordinary.filter(race => race.place === 2 || race.place === 3).length).toBeGreaterThanOrEqual(32);
    if (level === "difficile") {
      const wins = good.filter(race => race.place === 1).length;
      expect(wins).toBeGreaterThanOrEqual(16);
      expect(wins).toBeLessThanOrEqual(24);
    }
  });
}

it("gets a thumb that never steers to the line in last place on Facile", () => {
  for (const seed of seeds) {
    const result = drive(seed, "none", "facile");
    expect(result.time).not.toBeNull();
    expect(result.place).toBe(4);
  }
});
