import { clamp, curvature, HALF_ROAD, LENGTH, metresToBend, RADIUS } from "./track";

export const START = 2.5;
const GRIP = 8.8;
const EDGE = HALF_ROAD - 1.02;

interface Car {
  s: number;
  lane: number;
  lateral: number;
  speed: number;
  finish: number | null;
}

export interface Command { steer: number; brake: boolean; boost: boolean }

export interface Race {
  player: Car;
  rival: Car;
  time: number;
  nitrous: number;
  boosting: boolean;
  rivalBraking: boolean;
  slide: number;
  impact: number;
  shift: number;
}

export function createRace(): Race {
  const car = (s: number, lane: number): Car => ({ s, lane, lateral: 0, speed: 0, finish: null });
  return {
    player: car(0, 1.5), rival: car(7, -1.5), time: -START,
    nitrous: 1, boosting: false, rivalBraking: false, slide: 0, impact: 0, shift: 0,
  };
}

function advance(car: Car, dt: number, time: number): void {
  const previous = car.s;
  const turn = curvature(car.s);
  // The outside lane travels farther for the same progress through a bend.
  car.s += car.speed * dt / (1 + turn * car.lane);
  if (car.finish === null && car.s >= LENGTH) {
    car.finish = time - dt * (car.s - LENGTH) / (car.s - previous);
  }
}

export function position({ player, rival }: Race): 1 | 2 {
  if (player.finish !== null) return rival.finish === null || player.finish <= rival.finish ? 1 : 2;
  return rival.finish === null && player.s > rival.s ? 1 : 2;
}

export function step(race: Race, command: Command, dt: number): void {
  const { player, rival } = race;
  if (player.finish !== null) return;
  race.time += dt;
  if (race.time <= 0) return;
  dt = Math.min(dt, race.time);

  const turn = curvature(player.s);
  const speedRatio = Math.min(1, player.speed / 10);
  const load = player.speed ** 2 * turn / (1 + turn * player.lane);
  const braking = command.brake ? 7.5 : 0;
  const lateralGrip = Math.sqrt(GRIP ** 2 - braking ** 2);
  const understeer = Math.max(0, load - lateralGrip);
  race.slide = clamp(understeer / 10, 0, 1);
  race.boosting = command.boost && !command.brake && race.nitrous > 0;
  if (race.boosting) race.nitrous = Math.max(0, race.nitrous - dt / 2.4);

  // Steering trims the racing line. At high speed the outside tyres saturate first.
  const lateralGoal = command.steer * 4.9 * speedRatio + Math.min(5.4, understeer * 0.49);
  player.lateral += (lateralGoal - player.lateral) * Math.min(1, dt * 5.5);
  player.lane += player.lateral * dt;
  const acceleration = command.brake ? -braking : 5.7 - player.speed * 0.105 + (race.boosting ? 6 : 0);
  player.speed = clamp(player.speed + (acceleration - race.slide * 5.1) * dt, 0, race.boosting ? 47 : 39);
  race.impact = Math.max(0, race.impact - dt);
  if (Math.abs(player.lane) > EDGE) {
    if (race.impact === 0 && Math.abs(player.lateral) > 1) {
      player.speed *= 0.74;
      race.impact = 0.34;
    }
    player.speed = Math.max(0, player.speed - (12 + player.speed * 0.28) * dt);
    player.lane = clamp(player.lane, -EDGE, EDGE);
    player.lateral = 0;
  }

  // Brake for the bend as a function of distance, with the same wet grip limit.
  const cornerSpeed = Math.sqrt(GRIP * 0.91 * (RADIUS + rival.lane));
  const target = Math.min(33, Math.sqrt(cornerSpeed ** 2 + 2 * 5.8 * metresToBend(rival.s)));
  race.rivalBraking = target < rival.speed - 0.25;
  rival.speed += clamp((target - rival.speed) * 2.3, -6.5, 5.65) * dt;
  const line = -1.55 + 0.45 * Math.sin(rival.s * Math.PI / 100);
  rival.lane += (line - rival.lane) * dt * 1.7;
  const gap = rival.s - player.s;
  if (Math.abs(gap) < 4.2 && Math.abs(rival.lane - player.lane) < 1.86) {
    const side = player.lane >= rival.lane ? 1 : -1;
    player.lane = clamp(rival.lane + side * 1.86, -EDGE, EDGE);
    player.lateral = side * 0.8;
    if (gap > 0) player.speed = Math.min(player.speed, rival.speed);
    if (race.impact === 0) race.impact = 0.26;
  }
  advance(rival, dt, race.time);
  advance(player, dt, race.time);
  race.shift = clamp(Math.floor(player.speed / 8), 0, 5);
}
