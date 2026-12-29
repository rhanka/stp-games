import { describe, expect, it } from "vitest";
import { createRandom } from "../../core/random";
import { BOOST_SPEED, createRace, FINISH, finishGap, lap, nextGap, position, START, step, type Command } from "./rules";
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
    expect(lowest).toBeGreaterThanOrEqual(18);
    expect(race.player.speed).toBeCloseTo(18, 5);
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

  it("never stops a car that misses a bend, nor drops its speed in one frame", () => {
    for (const kmh of [130, 140, 150, 160, 170, 180, 190, 200]) {
      const race = createRace();
      race.time = 1;
      Object.assign(race.player, { s: 298.9, lane: 0, speed: kmh / 3.6 });
      let lowest = race.player.speed, worstFall = 0, previous = race.player.speed;
      for (let i = 0; i < 60 * 12 && race.player.s < 499.9; i++) {
        tick(race, 1);
        worstFall = Math.max(worstFall, previous - race.player.speed);
        previous = race.player.speed;
        lowest = Math.min(lowest, race.player.speed);
      }
      expect(race.player.s).toBeGreaterThanOrEqual(499.9);
      expect(lowest * 3.6).toBeGreaterThanOrEqual(35);
      expect(worstFall * 3.6).toBeLessThanOrEqual(60);
    }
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
    expect(race.rivals[0].speed).toBeLessThanOrEqual(race.player.speed + 2.5);
  });

  it("makes a side contact cost speed to both cars and takes about a quarter of a second to clear", () => {
    const race = createRace();
    race.time = 5;
    Object.assign(race.player, { s: 40, lane: 0, speed: 40 });
    Object.assign(race.rivals[0], { s: 40, lane: 1.2, speed: 40, laneTarget: 3.55 });
    let jump = 0;
    let before = race.rivals[0].lane - race.player.lane;
    const speeds: number[] = [];
    for (let i = 0; i < 30; i++) {
      tick(race, 1, { ...handsOff, brake: true });
      const now = race.rivals[0].lane - race.player.lane;
      jump = Math.max(jump, Math.abs(now - before));
      before = now;
      speeds.push(race.player.speed);
    }
    expect(jump).toBeLessThan(0.3);
    expect(before).toBeGreaterThanOrEqual(2);
    expect(Math.min(...speeds)).toBeLessThan(38);
  });
});

type Profile = "good" | "average" | "weak" | "never" | "save" | "inside";

function drive(seed: number, profile: Profile, niveau: Parameters<typeof createRace>[1] = "moyen") {
  const random = createRandom(seed);
  const race = createRace(random, niveau);
  const camera = chase();
  const margin = random() * 2.6 - 0.6;
  const lineDraw = random();
  const clean = profile !== "never";
  const corner = profile === "average" ? 34.0 + margin * 1.1 : profile === "weak" ? 37.0 + margin * 0.7 : 35.0 + margin * 0.7;
  const decel = profile === "inside" ? 11.8 : profile === "average" ? 11.8 : profile === "weak" ? 16.5 : 11.3;
  const line = profile === "inside" ? -3.2 : profile === "average" ? -0.2 + lineDraw * 1.2 : profile === "weak" ? (lineDraw - 0.5) * 3 : -0.5 + lineDraw * 1.5;
  let seen = 0, frames = 0, changes = 0, rank = position(race), pending = rank, held = 0, top = 0;
  let overlaps = 0, jump = 0, rivalTop = 0, minRivalSpeed = Infinity, maxLane = 0;
  let near = 0, near2 = 0, frames2 = 0, walls = 0, prevImpact = 0;
  let before = [race.player.lane, ...race.rivals.map((rival) => rival.lane)];
  for (let frame = 0; frame < 60 * 75 && race.player.finish === null; frame++) {
    const { player } = race;
    const d = metresToBend(player.s);
    const boost = profile === "average"
      ? d > 70 && player.speed > 40 && race.nitrous > 0.6
      : profile === "weak"
        ? d > 150 && player.speed > 45 && race.nitrous > 0.6
        : d > 125 && player.speed > 37 && race.nitrous > 0.025 && (profile !== "save" || player.s >= LENGTH);
    let steerLine = line;
    if (profile === "weak") {
      steerLine = clamp(Math.sin(race.time * 0.5 + seed * 1.7) * 5.2, -5.2, 5.2);
      if (race.rivals.some((rival) => Math.abs(rival.s - player.s) < 14)) steerLine = player.lane;
    }
    const overtakeGap = profile === "average" ? 7 : profile === "weak" ? 14 : 13;
    for (const rival of race.rivals) {
      const gap = rival.s - player.s;
      if (gap > 0 && gap < overtakeGap && Math.abs(rival.lane - player.lane) < 2.1) {
        const sides = player.lane >= rival.lane ? [2.9, -2.9] : [-2.9, 2.9];
        for (const side of sides) {
          const target = clamp(rival.lane + side, -4.2, 4.2);
          const clear = Math.abs(target - rival.lane) >= 2.5 && race.rivals.every((other) => other === rival ||
            Math.abs(other.s - player.s) > 11 || Math.abs(other.lane - target) > 2.5);
          if (clear) {
            steerLine = target;
            break;
          }
        }
      }
    }
    step(race, {
      steer: clamp((steerLine - player.lane) * (profile === "average" ? 0.8 : profile === "weak" ? 0.45 : 0.85), -1, 1),
      brake: clean && player.speed > Math.sqrt(corner ** 2 + 2 * decel * d),
      boost,
    }, DT, random);
    if (race.impact > prevImpact) walls++;
    prevImpact = race.impact;
    camera.step(race, DT);
    const lanes = [player.lane, ...race.rivals.map((rival) => rival.lane)];
    jump = Math.max(jump, ...lanes.map((lane, i) => Math.abs(lane - before[i])));
    before = lanes;
    const bodies = [player, ...race.rivals];
    for (let i = 0; i < bodies.length; i++) {
      maxLane = Math.max(maxLane, Math.abs(bodies[i].lane));
      for (let j = i + 1; j < bodies.length; j++) {
        if (Math.abs(bodies[j].s - bodies[i].s) < 5.0 && Math.abs(bodies[j].lane - bodies[i].lane) < 2.0) overlaps++;
      }
    }
    if (race.time <= 0) continue;
    frames++;
    const nearest = Math.min(...race.rivals.map((rival) => Math.abs(rival.s - player.s)));
    if (nearest < 80) near++;
    if (player.s >= LENGTH) {
      frames2++;
      if (nearest < 80) near2++;
    }
    if (camera.rivalInSight(race, 360, 600)) seen++;
    const place = position(race);
    held = pending === place ? held + DT : 0;
    pending = place;
    if (held > 0.25 && place !== rank) {
      rank = place;
      changes++;
    }
    top = Math.max(top, player.speed);
    rivalTop = Math.max(rivalTop, ...race.rivals.map((rival) => rival.speed));
    if (race.time > 8) minRivalSpeed = Math.min(minRivalSpeed, ...race.rivals.map((rival) => rival.speed));
  }
  return {
    time: race.player.finish ?? Infinity, rank: position(race), seen: seen / frames, changes, top,
    overlaps, jump, rivalTop, minRivalSpeed, maxLane,
    near: near / frames, near2: frames2 ? near2 / frames2 : 0, walls,
  };
}

const seeds300 = Array.from({ length: 300 }, (_, i) => i + 1);
const average = (values: number[]) => values.reduce((sum, n) => sum + n, 0) / values.length;
const share = (values: boolean[]) => values.filter(Boolean).length / values.length;

function summary(profile: Profile, niveau: Parameters<typeof createRace>[1] = "moyen") {
  const results = seeds300.map((seed) => drive(seed, profile, niveau));
  const wins = share(results.map(({ rank }) => rank === 1));
  const podium = share(results.map(({ rank }) => rank <= 3));
  console.log(profile, JSON.stringify({
    wins, podium, seen: average(results.map(({ seen }) => seen)),
    near: average(results.map(({ near }) => near)), near2: average(results.map(({ near2 }) => near2)),
    walls: average(results.map(({ walls }) => walls)),
    time: average(results.map(({ time }) => time)), changes: average(results.map(({ changes }) => changes)),
    overlaps: results.reduce((sum, { overlaps }) => sum + overlaps, 0),
    jump: Math.max(...results.map(({ jump }) => jump)), rivalTop: Math.max(...results.map(({ rivalTop }) => rivalTop)),
    minRivalSpeed: Math.min(...results.map(({ minRivalSpeed }) => minRivalSpeed)),
    maxLane: Math.max(...results.map(({ maxLane }) => maxLane)),
    maxTime: Math.max(...results.map(({ time }) => time)), minTime: Math.min(...results.map(({ time }) => time)),
    minChanges: Math.min(...results.map(({ changes }) => changes)), minSeen: Math.min(...results.map(({ seen }) => seen)),
  }));
  return results;
}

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
  // over many races never spread wider than that band allows.
  for (const index of [0, 1, 2]) {
    const paces = Array.from({ length: 400 }, (_, seed) => createRace(createRandom(seed + 1), "moyen").rivals[index].pace);
    expect(Math.max(...paces) / Math.min(...paces)).toBeLessThanOrEqual(1.075 / 0.925 + 1e-9);
  }
  // At facile the form is wide instead: within 40 % around each rival's pace.
  for (const index of [0, 1, 2]) {
    const paces = Array.from({ length: 400 }, (_, seed) => createRace(createRandom(seed + 1), "facile").rivals[index].pace);
    expect(Math.max(...paces) / Math.min(...paces)).toBeLessThanOrEqual(1.4 / 0.6 + 1e-9);
  }
});

it("lets a clean driver win most of 300 seeded races, with solid cars throughout", () => {
  const results = summary("good");
  expect(share(results.map(({ rank }) => rank === 1))).toBeGreaterThanOrEqual(0.55);
  expect(share(results.map(({ rank }) => rank === 1))).toBeLessThanOrEqual(0.75);
  expect(results.every(({ time, changes, top, overlaps, jump, rivalTop, maxLane }) =>
    time >= 45 && time <= 60 && changes >= 2 && top <= BOOST_SPEED && overlaps === 0 && jump < 0.35 &&
    rivalTop <= BOOST_SPEED && maxLane <= HALF_ROAD - 1.02 + 1e-9)).toBe(true);
  expect(average(results.map(({ seen }) => seen))).toBeGreaterThanOrEqual(0.14);
  expect(average(results.map(({ near }) => near))).toBeGreaterThanOrEqual(0.85);
  expect(Math.min(...results.map(({ minRivalSpeed }) => minRivalSpeed))).toBeGreaterThan(8);
});

it("puts an average driver ahead often at moyen, on the podium most of the time", () => {
  const results = summary("average");
  expect(share(results.map(({ rank }) => rank <= 3))).toBeGreaterThanOrEqual(0.4);
  // With no rival waiting any more, the average lane driver reaches the podium almost always;
  // the wins share carries the anti-triviality check the podium cap used to carry.
  expect(share(results.map(({ rank }) => rank === 1))).toBeGreaterThanOrEqual(0.42);
  expect(share(results.map(({ rank }) => rank === 1))).toBeLessThanOrEqual(0.6);
  expect(average(results.map(({ near }) => near))).toBeGreaterThanOrEqual(0.85);
  expect(results.every(({ overlaps }) => overlaps === 0)).toBe(true);
});

it("keeps a weak driver company in lap 2 without letting that driver win", () => {
  const results = summary("weak");
  expect(share(results.map(({ rank }) => rank === 1))).toBeLessThanOrEqual(0.05);
  expect(share(results.map(({ rank }) => rank < 4))).toBeGreaterThanOrEqual(0.33);
  expect(average(results.map(({ near }) => near))).toBeGreaterThanOrEqual(0.7);
  expect(average(results.map(({ near2 }) => near2))).toBeGreaterThanOrEqual(0.5);
  expect(average(results.map(({ walls }) => walls))).toBeGreaterThanOrEqual(1);
  expect(results.every(({ time, overlaps }) => time < 75 && overlaps === 0)).toBe(true);
});

it("never lets a driver who never brakes win, while still showing rivals", () => {
  const results = summary("never");
  expect(share(results.map(({ rank }) => rank === 1))).toBe(0);
  expect(share(results.map(({ rank }) => rank <= 3))).toBeLessThan(0.4);
  expect(average(results.map(({ seen }) => seen))).toBeGreaterThanOrEqual(0.55);
  expect(results.every(({ overlaps }) => overlaps === 0)).toBe(true);
  // Facile's wide form lets this driver win sometimes (a weak driver must too), so cap the share.
  const facileResults = summary("never", "facile");
  expect(share(facileResults.map(({ rank }) => rank === 1))).toBeLessThanOrEqual(0.35);
  expect(facileResults.every(({ overlaps }) => overlaps === 0)).toBe(true);
  const difficileResults = summary("never", "difficile");
  expect(share(difficileResults.map(({ rank }) => rank === 1))).toBe(0);
  expect(difficileResults.every(({ overlaps }) => overlaps === 0)).toBe(true);
});

it("gives no winning trick to saving the boost or hugging the inside", () => {
  for (const profile of ["save", "inside"] as const) {
    const results = summary(profile);
    expect(share(results.map(({ rank }) => rank === 1))).toBeLessThanOrEqual(0.7);
    expect(results.every(({ overlaps }) => overlaps === 0)).toBe(true);
  }
});
