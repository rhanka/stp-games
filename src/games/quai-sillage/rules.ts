import { clamp, curvature, HALF_ROAD, LENGTH, metresToBend, RADIUS } from "./track";

export const START = 2.5;
export const LAPS = 2;
export const FINISH = LENGTH * LAPS;
export const TOP_SPEED = 55.6;
export const BOOST_SPEED = 61.1;
export const BRAKE = 12;
const GRIP = 18;
const EDGE = HALF_ROAD - 1.02;
const LANES = [-3.55, 0, 3.55];

interface Car {
  s: number;
  lane: number;
  lateral: number;
  speed: number;
  finish: number | null;
}

export interface Rival extends Car {
  laneTarget: number;
  braking: boolean;
  pace: number;
  mistake: number;
  lapse: number;
}

export interface Command { steer: number; brake: boolean; boost: boolean }

export interface Race {
  player: Car;
  rivals: Rival[];
  time: number;
  nitrous: number;
  boosting: boolean;
  drafting: boolean;
  brakingCleanly: boolean;
  slide: number;
  impact: number;
  shift: number;
  cornerSlide: number;
  lapStarted: number;
}

const car = (s: number, lane: number): Car => ({ s, lane, lateral: 0, speed: 0, finish: null });

export function createRace(random = () => 0.5): Race {
  return {
    player: car(0, 1.75),
    rivals: [
      { ...car(8, -3.55), laneTarget: -3.55, pace: 1.043, mistake: 8 + random() * 6, lapse: 0, braking: false },
      { ...car(4, 0), laneTarget: 0, pace: 0.98, mistake: 15 + random() * 7, lapse: 0, braking: false },
      { ...car(-4.8, 3.55), laneTarget: 3.55, pace: 1.022, mistake: 5 + random() * 8, lapse: 0, braking: false },
    ],
    time: -START, nitrous: 0.7, boosting: false, drafting: false, brakingCleanly: false,
    slide: 0, impact: 0, shift: 0, cornerSlide: 0, lapStarted: -START,
  };
}

export function lap(race: Race): number {
  return clamp(Math.floor(race.player.s / LENGTH) + 1, 1, LAPS);
}

function advance(car: Car, dt: number, time: number): void {
  const previous = car.s;
  const turn = curvature(car.s);
  car.s += car.speed * dt / (1 + turn * car.lane);
  if (car.finish === null && car.s >= FINISH) car.finish = time - dt * (car.s - FINISH) / (car.s - previous);
}

export function position({ player, rivals }: Race): number {
  return 1 + rivals.filter((rival) => player.finish !== null
    ? rival.finish !== null && rival.finish < player.finish
    : rival.finish !== null || rival.s > player.s).length;
}

export function nextGap({ player, rivals }: Race): number {
  const gaps = rivals.map((rival) => rival.s - player.s);
  const ahead = Math.min(...gaps.filter((gap) => gap >= 0));
  return Number.isFinite(ahead) ? ahead : Math.max(...gaps);
}

function moveRival(race: Race, rival: Rival, dt: number, random: () => number) {
  const { player, time } = race;
  if (rival.mistake <= time) {
    rival.lapse = 1.3 + random() * 0.9;
    rival.mistake = time + 12 + random() * 14;
  }
  rival.lapse = Math.max(0, rival.lapse - dt);
  const gap = rival.s - player.s;
  // A car in the player's mirrors has more room to catch up than a leader has to pull away.
  const pace = rival.pace - clamp(gap * (gap < 0 ? 0.0115 : 0.0034), -0.17, 0.15);
  const cornerSpeed = Math.sqrt(GRIP * (RADIUS + rival.lane)) * 1.06;
  const straight = 54.8 * pace;
  const target = Math.min(straight, Math.sqrt((cornerSpeed * pace) ** 2 + 2 * 10.5 * metresToBend(rival.s)))
    - (rival.lapse > 0 ? 6.8 : 0);
  rival.braking = target < rival.speed - 0.8;
  rival.speed += clamp((target - rival.speed) * 3.5, -13.3, 8.0 - 0.078 * rival.speed) * dt;

  const traffic = [player, ...race.rivals];
  const blocked = (lane: number) => traffic.some((other) => other !== rival &&
    other.s - rival.s > -5.5 && other.s - rival.s < 11 && Math.abs(other.lane - lane) < 2.1);
  if (traffic.some((other) => other !== rival && other.s - rival.s > 0 && other.s - rival.s < 10 &&
      Math.abs(other.lane - rival.laneTarget) < 1.95 && other.speed < rival.speed + 0.6)) {
    rival.laneTarget = LANES.find((lane) => Math.abs(lane - rival.laneTarget) >= 2 && !blocked(lane)) ?? rival.laneTarget;
  }
  const line = rival.laneTarget + 0.22 * Math.sin(time * 0.8 + rival.pace * 20);
  rival.lateral = clamp((line - rival.lane) * 2.1, -4.6, 4.6);
  rival.lane += rival.lateral * dt;

  const lateralGap = player.lane - rival.lane;
  const closingGap = gap + (rival.speed - player.speed) * dt;
  if (Math.abs(closingGap) < 4.5 && Math.abs(lateralGap) < 2.04) {
    const side = lateralGap >= 0 ? 1 : -1;
    // Separate the bodywork at contact, giving any room lost to the rail to the other car.
    const overlap = 2.04 - Math.abs(lateralGap);
    const playerMove = Math.min(overlap * 0.47, EDGE - player.lane * side);
    const rivalMove = Math.min(overlap - playerMove, EDGE + rival.lane * side);
    player.lane = clamp(player.lane + side * (overlap - rivalMove), -EDGE, EDGE);
    rival.lane -= side * rivalMove;
    if (gap > 0 && player.speed > rival.speed) player.speed = Math.max(rival.speed, player.speed - 6 * dt);
    if (gap <= 0 && rival.speed > player.speed) rival.speed = Math.max(player.speed, rival.speed - 6 * dt);
  }
  advance(rival, dt, time);
}

export function step(race: Race, command: Command, dt: number, random = () => 0.5): void {
  const { player, rivals } = race;
  race.time += dt;
  if (race.time <= 0) return;
  dt = Math.min(dt, race.time);
  if (player.finish !== null) {
    race.boosting = race.drafting = race.brakingCleanly = false;
    race.slide = 0;
    player.speed = Math.max(13, player.speed - 19 * dt);
    for (const rival of rivals) moveRival(race, rival, dt, random);
    advance(player, dt, race.time);
    return;
  }

  const turn = curvature(player.s);
  const distance = metresToBend(player.s);
  const speedRatio = Math.min(1, player.speed / 11);
  const load = player.speed ** 2 * turn / (1 + turn * player.lane);
  const understeer = Math.max(0, load - GRIP);
  // Entering too fast breaks traction. The tyres take time to settle again.
  if (understeer > 7 && race.cornerSlide === 0) {
    player.speed *= 0.60;
    race.cornerSlide = 2.9;
  }
  else race.cornerSlide = Math.max(0, race.cornerSlide - dt);
  race.slide = clamp(understeer / 9 + race.cornerSlide * 0.34, 0, 1);
  race.drafting = player.speed > 23 && rivals.some((rival) => {
    const gap = rival.s - player.s;
    return gap > 5 && gap < 32 && Math.abs(rival.lane - player.lane) < 1.6;
  });
  race.brakingCleanly = command.brake && player.speed > 25 && understeer < 3 &&
    distance < (player.speed ** 2 - 29 ** 2) / (2 * BRAKE) + 28;
  race.boosting = command.boost && !command.brake && race.nitrous > 0;
  const refill = (race.brakingCleanly ? 0.25 : 0) + (race.drafting ? 0.17 : 0);
  race.nitrous = clamp(race.nitrous + (race.boosting ? -1 / 2.6 : refill) * dt, 0, 1);

  const lateralGoal = command.steer * 5.9 * speedRatio + Math.min(8, understeer * 0.65);
  player.lateral += (lateralGoal - player.lateral) * Math.min(1, dt * 7);
  player.lane += player.lateral * dt;
  const acceleration = command.brake ? -BRAKE : 9.5 - player.speed * 0.12 + (race.boosting ? 8 : 0) + (race.drafting ? 0.7 : 0);
  const limit = race.boosting ? BOOST_SPEED : Math.max(TOP_SPEED, player.speed - 3.1 * dt);
  player.speed = clamp(player.speed + (acceleration - race.slide * 26) * dt, 0, limit);
  race.impact = Math.max(0, race.impact - dt);
  if (Math.abs(player.lane) > EDGE) {
    if (race.impact === 0 && Math.abs(player.lateral) > 1) {
      player.speed *= 0.79;
      race.impact = 0.35;
    }
    player.speed = Math.max(0, player.speed - (9 + race.slide * 5) * dt);
    player.lane = clamp(player.lane, -EDGE, EDGE);
    player.lateral = 0;
  }

  for (const rival of rivals) moveRival(race, rival, dt, random);
  const previousLap = lap(race);
  advance(player, dt, race.time);
  if (lap(race) !== previousLap) race.lapStarted = race.time;
  race.shift = clamp(Math.floor(player.speed / 11), 0, 5);
}
