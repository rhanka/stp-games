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
/** Centre distance at which two bodies of about 4.8 m by 1.9 m touch, and the wider zone where they already push. */
const CAR_LENGTH = 5.3;
const CAR_WIDTH = 2.05;
const ZONE_WIDTH = 2.3;
const PUSH_SPEED = 4.2;
const CATCH_UP_BEHIND = 0.03;
/** How far ahead a rival may be before it starts waiting, and how much pace the waiting can take. */
const WAIT_FROM = 8;
const CATCH_UP_AHEAD = 0.3;

interface Car {
  s: number;
  lane: number;
  lateral: number;
  speed: number;
  finish: number | null;
}

export interface Rival extends Car {
  laneTarget: number;
  home: number;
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
      { ...car(11, -3.55), laneTarget: -3.55, home: -3.55, pace: 1.052, mistake: 8 + random() * 6, lapse: 0, braking: false },
      { ...car(5.5, 3.55), laneTarget: 3.55, home: 3.55, pace: 1.036, mistake: 15 + random() * 7, lapse: 0, braking: false },
      { ...car(-5.5, -3.55), laneTarget: -3.55, home: -3.55, pace: 1.035, mistake: 5 + random() * 8, lapse: 0, braking: false },
    ],
    time: -START, nitrous: 0.7, boosting: false, drafting: false, brakingCleanly: false,
    slide: 0, impact: 0, shift: 0, cornerSlide: 0, lapStarted: -START,
  };
}

export function lap(race: Race): number {
  return clamp(Math.floor(race.player.s / LENGTH) + 1, 1, LAPS);
}

/** Progress along the loop. Rivals keep the shorter inside path; the player's labour is counted on the centreline, so hugging the inside gains no shortcut. */
function advance(car: Car, dt: number, time: number, centreline = false): void {
  const previous = car.s;
  const turn = curvature(car.s);
  car.s += car.speed * dt / (centreline ? 1 : 1 + turn * car.lane);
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

/** Seconds from the player's finish to the winner's, or to the second's when the player won. A rival still racing is read at its current speed. */
export function finishGap(race: Race): number | null {
  const { player, rivals, time } = race;
  if (player.finish === null) return null;
  const finished = rivals.flatMap((rival) => rival.finish === null ? [] : [rival.finish]);
  if (position(race) === 1) {
    if (finished.length) return Math.min(...finished) - player.finish;
    const second = rivals.reduce((best, rival) => rival.s > best.s ? rival : best, rivals[0]);
    return Math.max(0, time + (FINISH - second.s) / Math.max(second.speed, 5) - player.finish);
  }
  return finished.length ? player.finish - Math.min(...finished) : null;
}

function moveRival(race: Race, rival: Rival, dt: number, random: () => number) {
  const { player, time } = race;
  if (rival.mistake <= time) {
    rival.lapse = 1.65 + random() * 1.15;
    rival.mistake = time + 9 + random() * 11;
  }
  rival.lapse = Math.max(0, rival.lapse - dt);
  const gap = rival.s - player.s;
  // A car in the player's mirrors has more room to catch up than a leader has to pull away. A leader
  // far ahead eases off only once the player is far behind: steady slower pace, never a brake for nothing.
  const pace = rival.pace - (gap < 0
    ? clamp(gap * 0.0115, -CATCH_UP_BEHIND, 0)
    : clamp((gap - WAIT_FROM) * 0.009, 0, CATCH_UP_AHEAD));
  const gripLimit = Math.sqrt(GRIP * (RADIUS + rival.lane));
  const bendSpeed = Math.min(gripLimit * 1.027 * pace, gripLimit * 1.15);
  const straight = 54.6 * pace;
  let target = Math.min(straight, Math.sqrt(bendSpeed ** 2 + 2 * 10.5 * metresToBend(rival.s)));

  const traffic = [player, ...race.rivals];
  // Follow a slower car ahead instead of driving into it, until a lane opens.
  let following = false;
  let closeAhead = Infinity;
  for (const other of traffic) {
    if (other === rival) continue;
    const ahead = other.s - rival.s;
    if (ahead > 0 && ahead < 30 && Math.abs(other.lane - rival.lane) < ZONE_WIDTH) {
      const followTarget = other.speed + Math.max(0, ahead - CAR_LENGTH) * 0.35;
      if (followTarget < target) following = true;
      closeAhead = Math.min(closeAhead, ahead);
      target = Math.min(target, followTarget);
    }
  }
  const blocked = (lane: number) => traffic.some((other) => other !== rival &&
    other.s - rival.s > -10 && other.s - rival.s < 10 && Math.abs(other.lane - lane) < ZONE_WIDTH);
  const wantOut = traffic.some((other) => other !== rival && other.s - rival.s > 0 && other.s - rival.s < 16 &&
    Math.abs(other.lane - rival.laneTarget) < CAR_WIDTH && (other.speed < rival.speed + 0.6 || other.s - rival.s < 7));
  if (wantOut) {
    const free = LANES.filter((lane) => !blocked(lane) && Math.abs(lane - rival.laneTarget) <= 3.6)
      .sort((a, b) => Math.abs(a - rival.laneTarget) - Math.abs(b - rival.laneTarget));
    if (free[0] !== undefined && Math.abs(free[0] - rival.laneTarget) >= 2) rival.laneTarget = free[0];
  } else rival.laneTarget = rival.home;
  target = Math.min(target - (rival.lapse > 0 ? 6.8 : 0), BOOST_SPEED);
  // A free rival far from a bend eases toward its waiting pace without ever lighting its brakes:
  // the slowdown is a gentle roll-off, so nobody behind it sees brake lights for nothing.
  const calm = !following && metresToBend(rival.s) > 110 && rival.lapse === 0;
  rival.braking = !calm && target < rival.speed - 0.8;
  rival.speed += clamp((target - rival.speed) * 3.5, following ? (closeAhead < 8 ? -55 : -26) : calm ? -4 : -13.3, 8.0 - 0.078 * rival.speed) * dt;
  rival.speed = clamp(rival.speed, 0, BOOST_SPEED);
  const line = rival.laneTarget;
  rival.lateral = clamp((line - rival.lane) * 2.1, -4.6, 4.6);
  for (const other of traffic) {
    if (other === rival) continue;
    if (Math.abs(other.s - rival.s) < 5.5 && Math.abs(other.lane - rival.lane) < 2.6) {
      const toward = Math.sign(other.lane - rival.lane);
      if (rival.lateral * toward > 1.5) rival.lateral = toward * 1.5;
    }
  }
  rival.lane = clamp(rival.lane + rival.lateral * dt, -EDGE, EDGE);
  advance(rival, dt, time);
}

/** Two bodies that touch push each other apart over about a quarter of a second, and both pay speed for it. Room lost to a rail goes to the other car. */
function separate(race: Race, dt: number): void {
  const cars: Car[] = [race.player, ...race.rivals];
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const ds = b.s - a.s;
      const dl = b.lane - a.lane;
      if (Math.abs(ds) >= CAR_LENGTH + 0.2 || Math.abs(dl) >= ZONE_WIDTH) continue;
      const side = dl >= 0 ? 1 : -1;
      const need = ZONE_WIDTH - Math.abs(dl);
      const roomB = Math.max(0, EDGE - side * b.lane);
      const roomA = Math.max(0, EDGE + side * a.lane);
      const moveB = Math.min(need / 2, PUSH_SPEED * dt, roomB);
      const moveA = Math.min(need - moveB, PUSH_SPEED * dt, roomA);
      const extraB = Math.min(need - moveA - moveB, PUSH_SPEED * dt, roomB - moveB);
      a.lane = clamp(a.lane - side * moveA, -EDGE, EDGE);
      b.lane = clamp(b.lane + side * (moveB + extraB), -EDGE, EDGE);
      // Bodywork resists a lane drift into the other car: the push is not fighting full steering for long.
      if (a.lateral * side > 0) a.lateral *= Math.max(0, 1 - 8 * dt);
      if (b.lateral * side < 0) b.lateral *= Math.max(0, 1 - 8 * dt);
      if (Math.abs(ds) < CAR_LENGTH && Math.abs(dl) < CAR_WIDTH) {
        a.speed = Math.max(0, a.speed - 2 * dt);
        b.speed = Math.max(0, b.speed - 2 * dt);
        const behind = ds >= 0 ? a : b;
        const ahead = ds >= 0 ? b : a;
        if (behind.speed > ahead.speed) {
          behind.speed = Math.max(ahead.speed, behind.speed - (6 + (behind.speed - ahead.speed)) * dt);
        }
        const overlap = CAR_LENGTH - Math.abs(ds);
        const back = Math.min(overlap / 2, 3 * dt);
        behind.s -= back;
        ahead.s += Math.min(overlap - back, 3 * dt);
      }
    }
  }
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
    advance(player, dt, race.time, true);
    separate(race, dt);
    return;
  }

  const turn = curvature(player.s);
  const distance = metresToBend(player.s);
  const speedRatio = Math.min(1, player.speed / 11);
  const load = player.speed ** 2 * turn / (1 + turn * player.lane);
  const understeer = Math.max(0, load - GRIP);
  // Entering too fast breaks traction. The loss grows with the overspeed instead of a cliff, so a
  // bend entered a little too hot costs a little speed and a bend entered far too hot loses over
  // half of it. The tyres take time to settle again, longer for the bigger loss.
  if (understeer > 7 && race.cornerSlide === 0) {
    const loss = clamp(1 - (understeer - 7) * 0.14, 0.45, 0.96);
    player.speed *= loss;
    race.cornerSlide = 2.9 * (1 - loss) / 0.4;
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

  let lateralGoal = command.steer * 5.9 * speedRatio + Math.min(8, understeer * 0.65);
  // A nearby car caps the drift toward it long before the bodies meet.
  for (const rival of rivals) {
    if (Math.abs(rival.s - player.s) < 5.5 && Math.abs(rival.lane - player.lane) < 2.6) {
      const toward = Math.sign(rival.lane - player.lane);
      if (lateralGoal * toward > 1.5) lateralGoal = toward * 1.5;
      if (player.lateral * toward > 1.5) player.lateral = toward * 1.5;
    }
  }
  player.lateral += (lateralGoal - player.lateral) * Math.min(1, dt * 7);
  player.lane += player.lateral * dt;
  const acceleration = command.brake ? -BRAKE : 9.5 - player.speed * 0.12 + (race.boosting ? 8 : 0) + (race.drafting ? 0.7 : 0);
  const limit = race.boosting ? BOOST_SPEED : Math.max(TOP_SPEED, player.speed - 3.1 * dt);
  player.speed = clamp(player.speed + (acceleration - race.slide * 26) * dt, Math.min(player.speed, 18), limit);
  // Close on the car ahead only as fast as the gap allows: hitting it costs speed, passing beside it does not.
  for (const rival of rivals) {
    const gap = rival.s - player.s;
    if (gap > 0 && gap < CAR_LENGTH + 12 && Math.abs(rival.lane - player.lane) < ZONE_WIDTH) {
      const allowed = rival.speed + Math.max(0, gap - CAR_LENGTH) * 3.0;
      if (player.speed > allowed) player.speed = Math.max(allowed, player.speed - (gap < CAR_LENGTH + 0.3 ? 70 : 36) * dt);
    }
  }
  race.impact = Math.max(0, race.impact - dt);
  if (Math.abs(player.lane) > EDGE) {
    if (race.impact === 0 && Math.abs(player.lateral) > 1) {
      player.speed *= 0.83;
      race.impact = 0.35;
    }
    player.speed = Math.max(0, player.speed - (9 + race.slide * 5) * dt);
    player.lane = clamp(player.lane, -EDGE, EDGE);
    player.lateral = 0;
  }

  for (const rival of rivals) moveRival(race, rival, dt, random);
  const previousLap = lap(race);
  advance(player, dt, race.time, true);
  separate(race, dt);
  if (lap(race) !== previousLap) race.lapStarted = race.time;
  race.shift = clamp(Math.floor(player.speed / 11), 0, 5);
}
