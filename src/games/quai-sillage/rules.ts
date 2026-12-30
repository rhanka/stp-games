import { clamp, curvature, HALF_ROAD, LENGTH, metresToBend, RADIUS } from "./track";

export const START = 2.5;
export const LAPS = 2;
export const FINISH = LENGTH * LAPS;
export const TOP_SPEED = 55.6;
export const BOOST_SPEED = 61.1;
export const BRAKE = 12;
const GRIP = 18;
const STEERING_FORCE = 25;
const HEADING_RESPONSE = 4.4;
const EDGE = HALF_ROAD - 1.02;
const LANES = [-3.55, 0, 3.55];
/** Centre distance at which two bodies of about 4.8 m by 1.9 m touch, and the wider zone where they already push. */
const CAR_LENGTH = 5.3;
const NOSE_CLEARANCE = CAR_LENGTH - 1e-6;
const CAR_WIDTH = 2.05;
const ZONE_WIDTH = 2.3;
const PUSH_SPEED = 4.2;
const TRAFFIC_BRAKE = 36;
const EMERGENCY_BRAKE = 70;
const CATCH_UP_BEHIND = 0.03;

export type Niveau = "facile" | "moyen" | "difficile";
/** Rival pace by level. Only this pace changes with the level; the
 *  player's grip, the bends and every rule stay the same. */
const PACES: Record<Niveau, readonly [number, number, number]> = {
  facile: [0.95, 0.855, 0.825],
  moyen: [1.01, 0.93, 0.88],
  difficile: [1.019, 0.993, 0.956],
};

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
  brakeHold: number;
  pace: number;
  mistake: number;
  lapse: number;
}

export interface Command { steer: number; brake: boolean; boost: boolean; assist?: boolean }

export interface Race {
  level: Niveau;
  player: Car & { heading: number; roadRatio: number };
  rivals: Rival[];
  time: number;
  nitrous: number;
  boosting: boolean;
  drafting: boolean;
  brakingCleanly: boolean;
  slide: number;
  impact: number;
  shift: number;
  wall: number;
  recentWall: number;
  steer: number;
  brake: number;
  lateralForce: number;
  tractionLoss: number;
  lapStarted: number;
}

const car = (s: number, lane: number): Car => ({ s, lane, lateral: 0, speed: 0, finish: null });

export function createRace(random = () => 0.5, niveau: Niveau = "moyen"): Race {
  const level = Object.hasOwn(PACES, niveau) ? niveau : "moyen";
  const [fast, middle, slow] = PACES[level];
  // Each rival draws a form for the race around its pace (within 7.5 %), so the
  // same driver meets a stronger or weaker field from one race to the next without any waiting.
  const form = (pace: number) => pace * (0.925 + random() * 0.15);
  return {
    level,
    player: { ...car(0, 1.75), heading: 0, roadRatio: 1 },
    rivals: [
      { ...car(11, -3.55), laneTarget: -3.55, home: -3.55, pace: form(fast), mistake: 8 + random() * 6, lapse: 0, braking: false, brakeHold: 0 },
      { ...car(5.5, 3.55), laneTarget: 3.55, home: 3.55, pace: form(middle), mistake: 15 + random() * 7, lapse: 0, braking: false, brakeHold: 0 },
      { ...car(-5.5, -3.55), laneTarget: -3.55, home: -3.55, pace: form(slow), mistake: 5 + random() * 8, lapse: 0, braking: false, brakeHold: 0 },
    ],
    time: -START, nitrous: 0.7, boosting: false, drafting: false, brakingCleanly: false,
    slide: 0, impact: 0, shift: 0, wall: 0, recentWall: 0, steer: 0, brake: 0, lateralForce: 0, tractionLoss: 0, lapStarted: -START,
  };
}

export function lap(race: Race): number {
  return clamp(Math.floor(race.player.s / LENGTH) + 1, 1, LAPS);
}

/** Running wide adds distance. Only rivals get the shorter inside path. */
function roadRatio(car: Car, player = false, heading = 0): number {
  const turn = curvature(car.s);
  const lane = player ? Math.max(0, car.lane) : car.lane;
  return Math.cos(heading) / (1 + turn * lane);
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
    rival.lapse = 1.3 + random() * 0.9;
    rival.mistake = time + 12 + random() * 14;
  }
  rival.lapse = Math.max(0, rival.lapse - dt);
  const gap = rival.s - player.s;
  // A car in the player's mirrors has more room to catch up. A rival ahead never waits for the
  // player: company for a slow driver comes from the level and the spread of rival paces.
  const pace = rival.pace - (gap < 0 ? clamp(gap * 0.0115, -CATCH_UP_BEHIND, 0) : 0);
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
  // A free rival far from a bend rolls off gently without ever lighting its brakes, mistake
  // included: nobody behind it sees brake lights for nothing on a straight.
  const calm = !following && metresToBend(rival.s) > 110;
  // A brake light stays on at least 0.15 s once lit, so one-frame flashes never show.
  rival.brakeHold = !calm && target < rival.speed - 0.8 ? 0.15 : Math.max(0, rival.brakeHold - dt);
  rival.braking = rival.brakeHold > 0;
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
  rival.s += rival.speed * roadRatio(rival) * dt;
}

/** Two bodies that touch push each other sideways. Room lost to a rail goes to the other car. */
function separate(cars: Car[], dt: number): void {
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
    }
  }
}

function moveCars(race: Race, dt: number, previousLane: number, heading: number, speed: number,
  groundFloor: number, random: () => number): void {
  const { player, rivals, time } = race;
  const cars = [player, ...rivals];
  const starts = cars.map(car => ({ car, s: car.s, lane: car === player ? previousLane : car.lane }));
  const contacts = starts.filter(a => starts.some(b => a !== b &&
    Math.abs(a.s - b.s) < NOSE_CLEARANCE && Math.abs(a.lane - b.lane) < CAR_WIDTH));
  const ratio = roadRatio(player, true, heading);
  const groundSpeed = Math.max(groundFloor, speed * ratio);
  const plannedSpeed = Math.max(0, groundSpeed - (contacts.includes(starts[0]) ? 2 * dt : 0));
  player.speed = plannedSpeed;
  for (const rival of rivals) moveRival(race, rival, dt, random);
  for (const { car, s } of contacts) {
    if (car !== player) {
      car.speed = Math.max(0, car.speed - 2 * dt);
      car.s = Math.max(s, car.s - 2 * dt * roadRatio(car) * dt);
    }
  }
  player.s += plannedSpeed * dt;
  separate(cars, dt);

  // Alongside cars resolve contact sideways. Cancel any inward motion that would
  // cross a body or deepen an existing side overlap, including pushes from a third car.
  starts.sort((a, b) => a.lane - b.lane);
  for (let pass = 0; pass < cars.length; pass++) {
    for (const [index, a] of starts.entries()) {
      for (let i = index + 1; i < starts.length; i++) {
        const b = starts[i];
        if (Math.abs(b.s - a.s) >= NOSE_CLEARANCE) continue;
        if (b.car.lane - a.car.lane >= Math.min(CAR_WIDTH, b.lane - a.lane)) continue;
        a.car.lane = Math.min(a.car.lane, a.lane);
        b.car.lane = Math.max(b.car.lane, b.lane);
      }
    }
  }

  // Resolve nose-to-tail contacts from front to back so a queue moves with its leader.
  starts.sort((a, b) => b.s - a.s);
  for (const [index, start] of starts.entries()) {
    const { car, s, lane } = start;
    const planned = car.s;
    for (let i = 0; i < index; i++) {
      const ahead = starts[i];
      if (ahead.s - s < NOSE_CLEARANCE) continue;
      const before = ahead.lane - lane;
      const after = ahead.car.lane - car.lane;
      if (Math.min(before, after) < CAR_WIDTH && Math.max(before, after) > -CAR_WIDTH) {
        car.s = Math.min(car.s, Math.max(s, ahead.car.s - CAR_LENGTH));
      }
    }
    if (car === player) {
      player.speed = (player.s - s) / dt;
      // Preserve the outside arc and the grip calculation in local car metres.
      player.roadRatio = speed > 0 && groundSpeed > 0 ? groundSpeed / speed : ratio;
    } else if (car.s < planned) {
      car.speed = (car.s - s) / (dt * roadRatio({ ...car, s }));
    }
    if (car.finish === null && s < FINISH && car.s >= FINISH) {
      car.finish = time - dt * (car.s - FINISH) / (car.s - s);
    }
  }
}

export function step(race: Race, command: Command, dt: number, random = () => 0.5): void {
  const { player, rivals } = race;
  race.time += dt;
  if (race.time <= 0) return;
  dt = Math.min(dt, race.time);
  if (dt <= 0) return;
  const previousLane = player.lane;
  const speed = player.speed / player.roadRatio;
  if (player.finish !== null) {
    race.boosting = race.drafting = race.brakingCleanly = false;
    race.slide = race.brake = race.steer = race.lateralForce = 0;
    player.heading *= Math.exp(-HEADING_RESPONSE * dt);
    const coast = Math.max(Math.min(speed, 13), speed - BRAKE * dt);
    moveCars(race, dt, previousLane, 0, coast, player.speed - BRAKE * dt, random);
    return;
  }

  const turn = curvature(player.s);
  const distance = metresToBend(player.s);
  const load = speed ** 2 * turn / (1 + turn * player.lane);
  const settlingSpeed = Math.max(11, speed);
  const aheadTurn = curvature(player.s + speed * 0.35);
  const projectedLane = player.lane + player.lateral * 0.30 + speed ** 2 * aheadTurn * 0.055;
  const railRisk = clamp((Math.abs(projectedLane) - 2.9) / 2.9, 0, 1);
  const help = command.assist ? -Math.sign(projectedLane) * railRisk * 0.34 : 0;
  const steer = clamp(command.steer, -1, 1);
  // Near a rail, nudge an idle wheel more than one turned deliberately.
  race.steer = steer + help * (1 - Math.abs(steer));
  const askedForce = -race.steer * STEERING_FORCE * Math.min(1, speed / 11) ** 2;
  // Once the tyres wash out, grip returns over the rest of the bend.
  const tractionLoss = clamp((load - GRIP - 1.5) / 9, 0, 1);
  const recovery = tractionLoss > race.tractionLoss ? 8 : 0.38;
  race.tractionLoss += (tractionLoss - race.tractionLoss) * (1 - Math.exp(-recovery * dt));
  const availableGrip = GRIP - race.tractionLoss * 6;
  const force = clamp(askedForce, -availableGrip, availableGrip);
  // The road tangent rotates beneath the car. Tyre alignment settles the resulting heading
  // error, but holding a lane in a bend still requires matching the road's lateral load.
  player.heading += ((force - load) / settlingSpeed - player.heading * HEADING_RESPONSE) * dt;
  player.lateral = -speed * Math.sin(player.heading);
  race.lateralForce = force / GRIP;

  for (const rival of rivals) {
    if (Math.abs(rival.s - player.s) < 5.5 && Math.abs(rival.lane - player.lane) < 2.6) {
      const toward = Math.sign(rival.lane - player.lane);
      if (player.lateral * toward > 1.5) player.lateral = toward * 1.5;
    }
  }

  const demand = Math.max(load, Math.abs(askedForce));
  const bendScrub = clamp((load - (GRIP - 1.4)) * 1.4, 0, 11) + race.tractionLoss * 13;
  const steeringScrub = clamp((Math.abs(askedForce) - GRIP) * 0.32, 0, 2.2);
  race.slide = clamp((demand - 11) / 15 + race.tractionLoss * 0.45, 0, 1);
  race.drafting = speed > 23 && rivals.some((rival) => {
    const gap = rival.s - player.s;
    return gap > 5 && gap < 32 && Math.abs(rival.lane - player.lane) < 1.6;
  });
  // Lift at the outer envelope, brake only when the slower inner envelope is crossed.
  const assistTarget = Math.sqrt(31.5 ** 2 + 2 * 7.4 * distance);
  const assistBrake = command.assist ? clamp((speed - assistTarget) * 2.65, 0, 8.8) : 0;
  const lift = command.assist ? clamp((speed - assistTarget + 3.1) / 3.1, 0, 1) : 0;
  const brake = command.brake ? BRAKE : assistBrake;
  race.brake = brake / BRAKE;
  race.brakingCleanly = command.brake && speed > 25 && load < GRIP + 3 &&
    distance < (speed ** 2 - 29 ** 2) / (2 * BRAKE) + 28;
  race.boosting = command.boost && brake === 0 && lift < 0.25 && race.nitrous > 0;
  const refill = (race.brakingCleanly ? 0.25 : 0) + (race.drafting ? 0.17 : 0);
  race.nitrous = clamp(race.nitrous + (race.boosting ? -1 / 2.6 : refill) * dt, 0, 1);

  player.lane += player.lateral * dt;
  race.impact = Math.max(0, race.impact - dt);
  const alongWall = player.lane * race.wall > EDGE - 0.025 && player.lateral * race.wall >= -0.12;
  const wall = alongWall || Math.abs(player.lane) > EDGE ? Math.sign(player.lane) : 0;
  if (Math.abs(player.lane) < EDGE - 0.30) race.recentWall = 0;
  const hit = wall && wall !== race.recentWall ? Math.min(1.5, Math.abs(player.lateral) * 0.22) : 0;
  if (hit > 0.08) race.impact = 0.25;
  race.wall = wall;
  if (wall) {
    race.recentWall = wall;
    player.lane = wall * EDGE;
    player.lateral = 0;
    player.heading *= Math.exp(-7 * dt);
    race.slide = Math.max(race.slide, 0.42);
  }

  const drive = 9.5 - speed * 0.12 + (race.boosting ? 8 : 0) + (race.drafting ? 0.7 : 0);
  const wallDrag = wall ? clamp((speed - 19) * 2, 0, 11) : 0;
  const throttle = wall ? 0 : drive * (1 - lift) - lift;
  const acceleration = (brake > 0 ? -brake : throttle) - bendScrub - steeringScrub - wallDrag;
  const limit = race.boosting ? BOOST_SPEED : Math.max(TOP_SPEED, speed - 3.1 * dt);
  const roadFloor = Math.max(Math.min(speed, 18), speed - BRAKE * dt);
  let nextSpeed = clamp(speed + acceleration * dt, roadFloor, limit) - hit;
  let groundFloor = player.speed - BRAKE * dt - hit;
  const heading = wall ? 0 : player.heading;
  const ratio = roadRatio(player, true, heading);
  for (const rival of rivals) {
    const gap = rival.s - player.s;
    const room = Math.max(0, gap - CAR_LENGTH);
    if (gap >= NOSE_CLEARANCE && Math.abs(rival.lane - player.lane) < ZONE_WIDTH) {
      const allowed = rival.speed * roadRatio(rival) + Math.min(room * 2.5, Math.sqrt(2 * 18 * room));
      const braking = room < 6 ? EMERGENCY_BRAKE : TRAFFIC_BRAKE;
      const followSpeed = Math.max(allowed, player.speed - braking * dt);
      if (followSpeed < Math.max(groundFloor, nextSpeed * ratio)) {
        groundFloor = Math.min(groundFloor, followSpeed);
        nextSpeed = Math.min(nextSpeed, followSpeed / ratio);
      }
    }
  }
  const previousLap = lap(race);
  moveCars(race, dt, previousLane, heading, nextSpeed, groundFloor, random);
  if (lap(race) !== previousLap) race.lapStarted = race.time;
  race.shift = clamp(Math.floor(player.speed / 11), 0, 5);
}
