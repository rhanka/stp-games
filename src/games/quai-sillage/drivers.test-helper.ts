import { createRandom } from "../../core/random";
import * as rules from "./rules";
import { clamp, curvature, metresToBend } from "./track";

export const DT = 1 / 60;
export type Hands = "ordinary" | "poor" | "good" | "none" | "good-assisted" | "good-no-brake";

type DriverRace = Pick<rules.Race, "time" | "nitrous" | "rivals"> & {
  player: Omit<rules.Race["player"], "heading"> & { heading?: number };
};

export function simulatedHands(seed: number, hands: Hands) {
  const random = createRandom(seed);
  const good = hands === "good" || hands === "good-assisted" || hands === "good-no-brake";
  const assist = hands !== "good" && hands !== "good-no-brake";
  const delay = good ? 0 : hands === "poor" ? 24 : 9;
  const noise = good ? 0.015 : hands === "poor" ? 0.22 : 0.1;
  const pace = 34.2 + (random() - 0.5) * 0.7;
  let jitter = 0, nextJitter = 0;
  const history: number[] = [];
  return ({ player, time, rivals, nitrous }: DriverRace): rules.Command => {
    const { speed, s, lane, lateral } = player;
    const distance = metresToBend(s);
    let target = hands === "poor" ? 2.4 * Math.sin(time * 1.5 + seed) : 0.3;
    const passGap = good ? 22 : hands === "ordinary" ? 14 : 8;
    const ahead = rivals.find(rival => rival.s > s && rival.s - s < passGap && Math.abs(rival.lane - lane) < 2.2 && rival.speed < speed + 1);
    if (ahead) {
      const sides = lane >= ahead.lane ? [1, -1] : [-1, 1];
      const free = sides.map(side => clamp(ahead.lane + 3.05 * side, -3.85, 3.85)).find(line =>
        Math.abs(line - ahead.lane) > 2.4 &&
        rivals.every(rival => Math.abs(rival.s - s) > 10 || Math.abs(rival.lane - line) > 2.35));
      if (free !== undefined) target = free;
    }
    if (time >= nextJitter) {
      jitter = (random() * 2 - 1) * noise;
      nextJitter = time + 0.15;
    }
    const turn = curvature(s + speed * (good ? 0.075 : 0.04));
    const pull = -(speed ** 2) * turn * (hands === "poor" ? 0.76 : 1) / ((1 + turn * lane) * 25) + (target - lane) * 0.33 - lateral * 0.11;
    history.push(clamp(pull, -1, 1));
    const steering = history.length > delay ? history.shift()! : 0;
    return {
      steer: hands === "none" ? 0 : clamp(steering + jitter, -1, 1),
      brake: good && hands !== "good-no-brake" && speed > Math.sqrt(pace ** 2 + 2 * 11.6 * Math.max(0, distance - speed * DT)),
      boost: hands !== "none" && distance > (good ? 117 : 155) && speed > 34 && nitrous > (good ? 0.025 : 0.12),
      assist,
    };
  };
}

export function drive(seed: number, hands: Hands, level: rules.Niveau) {
  const random = createRandom(seed);
  const race = rules.createRace(random, level);
  const command = simulatedHands(seed, hands);
  let wallContacts = 0;
  for (let frame = 0; frame < 60 * 125 && race.player.finish === null; frame++) {
    const previousWall = race.recentWall;
    rules.step(race, command(race), DT, random);
    if (race.recentWall && !previousWall) wallContacts++;
  }
  return { time: race.player.finish, place: rules.position(race), wallContacts };
}
